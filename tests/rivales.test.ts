// Rivales del formato 6 (docs/contratos.md → "Rivales y dificultad", "Diplomacia", "accionesValidas"):
// - sorteo de la personalidad con un generador APARTE (no toca estado.rng ni el mapa);
// - accionesValidas ⇔ aplicarAccion en partidas al azar CON SEMILLA de 2 a 5 jugadores, con guerras
//   (avisos de la IA, declaraciones, paz y tregua), más invariantes de diplomacia, JSON y determinismo.
import { describe, expect, it } from 'vitest';
import { enteroAleatorio, rngDesdeSemilla } from '../src/engine/aleatorio.ts';
import type { Accion, ConfigPartida, EstadoJuego, Personalidad, SoloLectura, TamanoMapa, TipoAccion } from '../src/engine/types.ts';
import { azarCon, clave, congelar, copia, hexCF, motor, ponerCiudad, ponerUnidad } from './utiles/partidas.ts';
import { muestrasCandidatas, problemasDiplomacia, problemasInvariantes, problemasOrden } from './utiles/revisar.ts';
import { ponerRelacion, rel, tableroRivales } from './utiles/rivales.ts';

const PERSONALIDADES: Personalidad[] = ['guerrera', 'constructora', 'exploradora'];

function config(semilla: number, tamano: TamanoMapa, n: number, humanos: number[], personalidades: (Personalidad | null)[] = []): ConfigPartida {
  return {
    semilla,
    tamano,
    jugadores: Array.from({ length: n }, (_, k) => ({
      pueblo: 'plantilla',
      esHumano: humanos.includes(k),
      personalidad: humanos.includes(k) ? null : (personalidades[k] ?? null),
    })),
    dificultad: 'normal',
    victoriasActivas: ['dominio', 'ciencia', 'puntuacion'],
    seguirTrasVictoria: true,
  };
}

/** Oráculo del contrato: g = rngDesdeSemilla((semilla ^ 0x5bd1e995) >>> 0), un enteroAleatorio(g, 0, 2) por rival con null. */
function sorteoEsperado(cfg: ConfigPartida): (Personalidad | null)[] {
  let g = rngDesdeSemilla((cfg.semilla ^ 0x5bd1e995) >>> 0);
  return cfg.jugadores.map((j) => {
    if (j.esHumano) return null;
    if (j.personalidad !== null) return j.personalidad;
    const s = enteroAleatorio(g, 0, 2);
    g = s.rng;
    return PERSONALIDADES[s.valor]!;
  });
}

describe('sorteo de la personalidad (generador aparte)', () => {
  it('200 semillas: lo sorteado es lo del contrato, en orden de config.jugadores; las elegidas no gastan sorteo', () => {
    const problemas: string[] = [];
    const vistas = new Set<string>();
    for (let s = 0; s < 200; s++) {
      // Mediano: j0 humano, j2 elegida a mano, los demás null.
      const cfg = config(s * 7919 + 3, 'mediano', 5, [0], [null, null, 'constructora', null, null]);
      const e = motor.crearPartida(cfg);
      const reales = e.ordenJugadores.map((id) => e.jugadores[id]!.personalidad);
      if (JSON.stringify(reales) !== JSON.stringify(sorteoEsperado(cfg))) problemas.push(`semilla ${cfg.semilla}: ${reales.join(',')}`);
      for (const p of reales) if (p !== null) vistas.add(p);
    }
    expect(problemas).toEqual([]);
    expect([...vistas].sort()).toEqual([...PERSONALIDADES].sort());
  });

  it('no toca estado.rng ni el mapa: con personalidades sorteadas o elegidas, el resto del estado es igual', () => {
    for (const s of [0, 1, 17, 4294967295]) {
      for (const [tam, n] of [['pequeno', 3], ['mediano', 5]] as const) {
        const sorteada = motor.crearPartida(config(s, tam, n, [0]));
        const elegida = motor.crearPartida(config(s, tam, n, [0], Array.from({ length: n }, () => 'guerrera')));
        expect(elegida.rng).toEqual(sorteada.rng);
        expect(elegida.mundos).toEqual(sorteada.mundos);
        expect(elegida.unidades).toEqual(sorteada.unidades);
        // Solo cambian la personalidad del jugador y la config que la pidió.
        const sinPersonalidad = (e: EstadoJuego) => {
          const c = copia(e);
          for (const j of Object.values(c.jugadores)) j.personalidad = null;
          for (const j of c.config.jugadores) j.personalidad = null;
          return c;
        };
        expect(sinPersonalidad(elegida)).toEqual(sinPersonalidad(sorteada));
      }
    }
  });

  it('el humano siempre null; el rival nunca null; la misma semilla sortea lo mismo', () => {
    const a = motor.crearPartida(config(42, 'mediano', 5, [0]));
    const b = motor.crearPartida(config(42, 'mediano', 5, [0]));
    expect(a.jugadores['j0']!.personalidad).toBeNull();
    for (const id of a.ordenJugadores.slice(1)) expect(PERSONALIDADES).toContain(a.jugadores[id]!.personalidad);
    expect(b).toEqual(a);
  });
});

// -----------------------------------------------------------------------------
// accionesValidas ⇔ aplicarAccion con 2 a 5 jugadores y guerras
// -----------------------------------------------------------------------------

/** Pesos de esta prueba: diplomacia más alta que en azar.ts, para que de verdad haya avisos, guerras y paces. */
const PESOS: Partial<Record<TipoAccion, number>> = {
  'mover-unidad': 1, atacar: 6, 'fundar-ciudad': 6, 'comprar-unidad': 2, 'comprar-edificio': 1, 'comprar-mejora': 0.2,
  'construir-camino': 0.03, investigar: 2, especializar: 4, 'expandir-frontera': 2,
  'avisar-guerra': 1.5, 'declarar-guerra': 4, 'proponer-paz': 3, 'responder-paz': 1, 'comprar-etapa-horizonte': 2,
};

interface Cuenta {
  avisos: number;
  guerras: number;
  pazes: number;
  rechazosAuto: number;
  ataques: number;
  treguasTerminadas: number;
}

/** Juega al azar desde `inicio` hasta `maxCambios` cambios de turno (o el final) y revisa cada paso. */
function jugarRevisando(inicio: EstadoJuego, semilla: number, maxCambios: number) {
  const azar = azarCon(semilla);
  const problemas: string[] = [];
  const acciones: Accion[] = [];
  const cuenta: Cuenta = { avisos: 0, guerras: 0, pazes: 0, rechazosAuto: 0, ataques: 0, treguasTerminadas: 0 };
  let estado: SoloLectura<EstadoJuego> = congelar(copia(inicio));
  let cambios = 0;
  let enEsteTurno = 0;
  let pasos = 0;
  const problema = (t: string) => problemas.length < 30 && problemas.push(`semilla ${semilla}, turno ${estado.turno}, paso ${pasos}: ${t}`);

  while (estado.final.estado !== 'terminada' && cambios < maxCambios) {
    if (++pasos > 20000) {
      problema('demasiados pasos');
      break;
    }
    const activo = estado.jugadorActivo;
    const validas = motor.accionesValidas(estado, activo);
    for (const p of problemasOrden(estado, validas)) problema(p);
    for (const otro of estado.ordenJugadores) if (otro !== activo && motor.accionesValidas(estado, otro).length > 0) problema(`${otro} tiene acciones sin ser su turno`);
    // Oráculos del contrato sobre lo listado.
    const yo = estado.jugadores[activo]!;
    for (const a of validas) {
      if (a.tipo === 'atacar') {
        const p = motor.preverCombate(estado, a.unidad, a.objetivo);
        const dueno = !p.posible ? null : p.objetivo.clase === 'unidad' ? estado.unidades[p.objetivo.unidad]!.dueno : estado.ciudades[p.objetivo.ciudad]!.dueno;
        if (dueno === null || rel(estado, activo, dueno).estado !== 'guerra') problema(`atacar listado sin guerra: ${JSON.stringify(a)}`);
      }
      if (a.tipo === 'avisar-guerra' || a.tipo === 'declarar-guerra' || a.tipo === 'proponer-paz' || a.tipo === 'responder-paz') {
        const otro = a.tipo === 'proponer-paz' ? a.a : a.tipo === 'responder-paz' ? a.de : a.contra;
        if (!yo.conocidos.includes(otro)) problema(`${a.tipo} listado con desconocido ${otro}`);
      }
      if (a.tipo === 'declarar-guerra' && !yo.esHumano) {
        const r = rel(estado, activo, a.contra);
        if (r.avisoGuerraPor !== activo || r.avisoDesdeTurno === null || estado.turno < r.avisoDesdeTurno + 1) problema(`la IA declara sin aviso listo: ${JSON.stringify(r)}`);
      }
    }
    // Lo listado se acepta (una al azar) y las muestras cumplen ⇔.
    const listadas = new Set(validas.map(clave));
    const una = validas[Math.floor(azar() * validas.length)]!;
    const r1 = motor.aplicarAccion(estado, una);
    if (!r1.ok) problema(`listada y rechazada: ${JSON.stringify(una)} → ${r1.motivo}`);
    for (const a of muestrasCandidatas(estado, azar, 8)) {
      const r = motor.aplicarAccion(estado, a);
      if (r.ok !== listadas.has(clave(a))) problema(`${JSON.stringify(a)}: listada=${listadas.has(clave(a))}, ok=${r.ok}${r.ok ? '' : ` (${r.motivo})`}`);
    }
    // Elegir: terminar con prob. 0,2 o tras 12 acciones; si no, ponderado.
    const otras = validas.filter((a) => a.tipo !== 'terminar-turno');
    let accion: Accion = validas[validas.length - 1]!;
    if (otras.length > 0 && enEsteTurno < 12 && azar() >= 0.2) {
      const total = otras.reduce((s, a) => s + (PESOS[a.tipo] ?? 1), 0);
      let x = azar() * total;
      accion = otras[otras.length - 1]!;
      for (const a of otras) {
        x -= PESOS[a.tipo] ?? 1;
        if (x < 0) {
          accion = a;
          break;
        }
      }
    }
    // Responder la paz solo se puede en el turno de quien la recibe: entre decenas de acciones casi nunca
    // sale. Si está listada, se responde con prob. 0,6 (acepta o no al azar), para probar la tregua.
    const respuestas = validas.filter((a) => a.tipo === 'responder-paz');
    if (respuestas.length > 0 && azar() < 0.6) accion = respuestas[Math.floor(azar() * respuestas.length)]!;
    const r = motor.aplicarAccion(estado, accion);
    if (!r.ok) {
      problema(`elegida y rechazada: ${JSON.stringify(accion)} → ${r.motivo}`);
      break;
    }
    for (const ev of r.eventos) {
      if (ev.tipo === 'guerra-avisada') cuenta.avisos++;
      if (ev.tipo === 'guerra-declarada') cuenta.guerras++;
      if (ev.tipo === 'paz-firmada') cuenta.pazes++;
      if (ev.tipo === 'paz-rechazada' && ev.automatica) cuenta.rechazosAuto++;
      if (ev.tipo === 'combate') cuenta.ataques++;
      if (ev.tipo === 'tregua-terminada') cuenta.treguasTerminadas++;
    }
    for (const p of problemasInvariantes(r.estado)) problema(p);
    for (const p of problemasDiplomacia(r.estado)) problema(p);
    acciones.push(accion);
    if (accion.tipo === 'terminar-turno') {
      cambios++;
      enEsteTurno = 0;
    } else enEsteTurno++;
    const texto = JSON.stringify(r.estado);
    const vuelta = JSON.parse(texto) as EstadoJuego;
    if (JSON.stringify(vuelta) !== texto) problema('JSON ida y vuelta distinto');
    estado = congelar(vuelta);
  }
  return { final: copia(estado), acciones, problemas, cuenta };
}

function repetir(inicio: EstadoJuego, acciones: readonly Accion[]): SoloLectura<EstadoJuego> {
  let e: SoloLectura<EstadoJuego> = copia(inicio);
  for (const a of acciones) {
    const r = motor.aplicarAccion(e, a);
    if (!r.ok) throw new Error(`al repetir, rechazada: ${JSON.stringify(a)} → ${r.motivo}`);
    e = r.estado;
  }
  return e;
}

/** Escaramuza: N jugadores que se conocen, ciudades y tropas cerca, oro para comprar. */
function escaramuza(n: number, humanos: number[]): EstadoJuego {
  const e = tableroRivales({ jugadores: n, humanos });
  const centros: [number, number][] = [[4, 4], [11, 4], [7, 11], [14, 11], [18, 6]];
  e.ordenJugadores.forEach((id, k) => {
    const [c, f] = centros[k]!;
    ponerCiudad(e, `c${k + 1}`, id, hexCF(e, c, f), { poblacion: 3 });
    ['guerrero', 'arquero', 'explorador'].forEach((t, i) => ponerUnidad(e, `u${k * 10 + i + 1}`, t, id, hexCF(e, c + 1 + i, f + 1)));
    e.jugadores[id]!.oro = 200;
  });
  // Una guerra ya empezada para que haya paz que proponer desde el comienzo.
  ponerRelacion(e, 'j0', 'j1', 'guerra');
  return e;
}

describe('accionesValidas ⇔ aplicarAccion con 2 a 5 jugadores y diplomacia', () => {
  const total: Cuenta = { avisos: 0, guerras: 0, pazes: 0, rechazosAuto: 0, ataques: 0, treguasTerminadas: 0 };
  const sumar = (c: Cuenta) => (Object.keys(total) as (keyof Cuenta)[]).forEach((k) => (total[k] += c[k]));

  const partidas: [string, () => EstadoJuego, number][] = [
    ['pequeño, 2 jugadores (1 humano)', () => motor.crearPartida(config(31, 'pequeno', 2, [0])), 30],
    ['pequeño, 3 jugadores (todos IA)', () => motor.crearPartida(config(32, 'pequeno', 3, [])), 30],
    ['mediano, 4 jugadores (1 humano)', () => motor.crearPartida(config(33, 'mediano', 4, [0])), 24],
    ['mediano, 5 jugadores (todos IA)', () => motor.crearPartida(config(34, 'mediano', 5, [])), 24],
    ['escaramuza pequeña, 3 jugadores (1 humano)', () => escaramuza(3, [0]), 36],
    ['escaramuza mediana, 5 jugadores (todos IA)', () => escaramuza(5, []), 36],
    ['escaramuza mediana, 4 jugadores (2 humanos)', () => escaramuza(4, [0, 2]), 30],
  ];

  it.each(partidas)('%s: todo calza en cada paso y se repite igual', (_nombre, crear, cambios) => {
    const inicio = crear();
    const r = jugarRevisando(inicio, inicio.semilla * 31 + cambios, cambios);
    sumar(r.cuenta);
    expect(r.problemas).toEqual([]);
    expect(repetir(inicio, r.acciones)).toEqual(r.final);
  }, 120_000);

  it('al azar hubo avisos, guerras declaradas, ataques, paces firmadas y rechazos automáticos', () => {
    // Lista de lo que no pasó nunca (vacía = pasó todo al menos una vez).
    expect(Object.entries(total).filter(([, v]) => v === 0).map(([k]) => k)).toEqual([]);
  });
});
