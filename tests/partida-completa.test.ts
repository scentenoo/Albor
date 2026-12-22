// Partidas enteras con acciones al azar CON SEMILLA (aleatorio.ts), sin IA. Cierre de la etapa 3:
// "una partida de 1 jugador en pequeño se juega 40 turnos y termina". En cada paso se revisa:
// - accionesValidas ⇔ aplicarAccion: lo listado se acepta; muestras no listadas se rechazan; orden fijo.
// - el estado de entrada no se muta (va congelado a fondo: escribir en él lanzaría TypeError);
// - JSON ida y vuelta (se sigue jugando desde la copia JSON);
// - niebla recalculada como dice el contrato; invariantes del estado;
// - en cada ataque, previsto = ocurrido.
// Al final: determinismo (mismas acciones desde la misma semilla = mismo estado).
import { describe, expect, it } from 'vitest';
import { aleatorio, rngDesdeSemilla } from '../src/engine/aleatorio.ts';
import type { Accion, EstadoJuego, SoloLectura, TipoAccion } from '../src/engine/types.ts';
import { clave, configPartida, congelar, copia, hexCF, motor, ponerCiudad, ponerUnidad, tableroLimpio } from './utiles/partidas.ts';
import { indiceDeHex } from '../src/engine/hex.ts';
import { alcanceEsperado, muestrasCandidatas, problemasInvariantes, problemasNiebla, problemasOrden, revisarAtaque } from './utiles/revisar.ts';

/** Pesos para elegir entre las acciones válidas (terminar-turno aparte). */
type Pesos = Partial<Record<TipoAccion, number>>;
const PESOS_NORMALES: Pesos = {
  'mover-unidad': 1, atacar: 4, 'fundar-ciudad': 6, 'comprar-unidad': 2, 'comprar-edificio': 2, 'comprar-mejora': 0.3,
  'construir-camino': 0.05, investigar: 2, especializar: 4, 'expandir-frontera': 3,
};
const PESOS_PELEA: Pesos = { ...PESOS_NORMALES, atacar: 40, 'mover-unidad': 2 };

interface Resumen {
  final: EstadoJuego;
  acciones: Accion[];
  ataques: Record<'unidad' | 'ciudad', number>;
  /** Asentamientos tomados al entrar (formato 5) y caminos construidos. */
  tomados: number;
  caminos: number;
  problemas: string[];
}

/**
 * Juega desde `inicio` con acciones al azar hasta que la partida termine o se cumplan `maxRondas`
 * cambios de turno. `semilla` es del azar de las pruebas (no toca estado.rng).
 */
function jugarAlAzar(inicio: EstadoJuego, semilla: number, pesos: Pesos, maxCambiosTurno = Infinity): Resumen {
  let rng = rngDesdeSemilla(semilla);
  const azar = (): number => {
    const s = aleatorio(rng);
    rng = s.rng;
    return s.valor;
  };
  const problemas: string[] = [];
  const acciones: Accion[] = [];
  const ataques = { unidad: 0, ciudad: 0 };
  let tomados = 0;
  let caminos = 0;
  let estado: SoloLectura<EstadoJuego> = congelar(copia(inicio));
  let enEsteTurno = 0;
  let cambios = 0;
  let pasos = 0;
  const problema = (t: string) => problemas.length < 30 && problemas.push(`semilla ${semilla}, turno ${estado.turno}, paso ${pasos}: ${t}`);

  while (estado.final.estado !== 'terminada' && cambios < maxCambiosTurno) {
    if (++pasos > 20000) {
      problema('demasiados pasos (¿la partida no termina?)');
      break;
    }
    // Cada 10 pasos, además del congelado, se compara el texto JSON antes y después.
    const antesTexto = pasos % 10 === 0 ? JSON.stringify(estado) : null;
    const validas = motor.accionesValidas(estado, estado.jugadorActivo);
    for (const p of problemasOrden(estado, validas)) problema(p);
    // El otro jugador (si hay) no tiene acciones: no es su turno.
    for (const otro of estado.ordenJugadores) if (otro !== estado.jugadorActivo && motor.accionesValidas(estado, otro).length > 0) problema(`${otro} tiene acciones sin ser su turno`);

    // Lo listado se acepta: una al azar más la elegida (todas cada 150 pasos). Revisarlas todas en
    // cada paso multiplica el tiempo por ~10 (motor ya lo hizo aparte con 50 partidas).
    const listadas = new Set(validas.map(clave));
    const revisar = pasos % 150 === 0 ? validas : Array.from({ length: Math.min(1, validas.length) }, () => validas[Math.floor(azar() * validas.length)]!);
    for (const a of revisar) {
      const r = motor.aplicarAccion(estado, a);
      if (!r.ok) problema(`listada y rechazada: ${JSON.stringify(a)} → ${r.motivo}`);
    }
    // Lo no listado se rechaza (y lo listado de las muestras se acepta).
    for (const a of muestrasCandidatas(estado, azar, 6)) {
      const r = motor.aplicarAccion(estado, a);
      if (r.ok !== listadas.has(clave(a))) problema(`${JSON.stringify(a)}: listada=${listadas.has(clave(a))}, ok=${r.ok}${r.ok ? '' : ` (${r.motivo})`}`);
    }

    // Elegir: terminar con prob. 0.2 o tras 15 acciones en el turno; si no, ponderado por tipo.
    const otras = validas.filter((a) => a.tipo !== 'terminar-turno');
    let accion: Accion = validas[validas.length - 1]!;
    if (otras.length > 0 && enEsteTurno < 15 && azar() >= 0.2) {
      const total = otras.reduce((s, a) => s + (pesos[a.tipo] ?? 1), 0);
      let x = azar() * total;
      accion = otras[otras.length - 1]!;
      for (const a of otras) {
        x -= pesos[a.tipo] ?? 1;
        if (x < 0) {
          accion = a;
          break;
        }
      }
    }
    // Formato 5: entrar a un asentamiento libre es un destino entre decenas; con prob. 0,3 se elige si está
    // listado (si no, en 40 turnos casi nunca pasa y la toma quedaría sin probar al azar).
    const tomar = otras.find((x) => x.tipo === 'mover-unidad' && estado.mundos['origen']!.casillas[indiceDeHex(estado.mundos['origen']!, x.destino)!]!.asentamiento !== null);
    if (tomar !== undefined && accion.tipo !== 'terminar-turno' && azar() < 0.3) accion = tomar;

    let nuevo: SoloLectura<EstadoJuego>;
    if (accion.tipo === 'atacar') {
      const prev = motor.preverCombate(estado, accion.unidad, accion.objetivo);
      if (prev.posible) ataques[prev.objetivo.clase]++;
      const r = revisarAtaque(estado, accion);
      for (const p of r.problemas) problema(`ataque ${JSON.stringify(accion)}: ${p}`);
      if (r.estado === null) break;
      nuevo = r.estado;
    } else {
      const r = motor.aplicarAccion(estado, accion);
      if (!r.ok) {
        problema(`elegida y rechazada: ${JSON.stringify(accion)} → ${r.motivo}`);
        break;
      }
      nuevo = r.estado;
      // Formato 5: el movimiento sigue la búsqueda del contrato en medios puntos (oráculo aparte).
      if (accion.tipo === 'mover-unidad') {
        const u = estado.unidades[accion.unidad]!;
        const esp = alcanceEsperado(estado, u);
        const i = indiceDeHex(estado.mundos[u.mundo]!, accion.destino)!;
        const ev = r.eventos.find((x) => x.tipo === 'unidad-movida');
        if (ev?.tipo === 'unidad-movida' && clave(ev.camino) !== clave(esp.camino(i))) problema(`camino de ${u.id} ≠ oráculo`);
        const quedo = nuevo.unidades[u.id]?.movimientosRestantes;
        if (quedo !== undefined && quedo !== esp.movimientoFinal[i]) problema(`${u.id} quedó con ${quedo}, el oráculo da ${String(esp.movimientoFinal[i])}`);
      }
      tomados += r.eventos.filter((x) => x.tipo === 'asentamiento-sumado').length;
      caminos += r.eventos.filter((x) => x.tipo === 'camino-construido').length;
    }
    if (antesTexto !== null && JSON.stringify(estado) !== antesTexto) problema('el estado de entrada cambió');
    for (const p of problemasNiebla(estado, nuevo)) problema(p);
    for (const p of problemasInvariantes(nuevo)) problema(p);
    acciones.push(accion);
    if (accion.tipo === 'terminar-turno') {
      enEsteTurno = 0;
      cambios++;
    } else enEsteTurno++;
    // Seguir desde la copia JSON: si algo no sobrevive a JSON, la partida se desviaría.
    const texto = JSON.stringify(nuevo);
    const vuelta = JSON.parse(texto) as EstadoJuego;
    if (JSON.stringify(vuelta) !== texto) problema('JSON ida y vuelta distinto');
    estado = congelar(vuelta);
  }
  return { final: copia(estado), acciones, ataques, tomados, caminos, problemas };
}

/** Repite las acciones desde `inicio` y devuelve el estado final (para el determinismo). */
function repetir(inicio: EstadoJuego, acciones: readonly Accion[]): SoloLectura<EstadoJuego> {
  let e: SoloLectura<EstadoJuego> = copia(inicio);
  for (const a of acciones) {
    const r = motor.aplicarAccion(e, a);
    if (!r.ok) throw new Error(`al repetir, rechazada: ${JSON.stringify(a)} → ${r.motivo}`);
    e = r.estado;
  }
  return e;
}

describe('partida de 1 jugador en pequeño: 40 turnos con acciones al azar', () => {
  const SEMILLAS = [1, 2, 3];
  // Las pruebas de un archivo corren en orden: la última usa lo que juntaron las de arriba.
  let tomados = 0;

  it.each(SEMILLAS)('semilla %i: se juega hasta el límite, termina y todo calza en cada paso', (semilla) => {
    const inicio = motor.crearPartida(configPartida(semilla, 'pequeno', 1));
    const r = jugarAlAzar(inicio, semilla * 7919 + 13, PESOS_NORMALES);
    tomados += r.tomados;
    expect(r.problemas).toEqual([]);
    const e = r.final;
    expect(e.final).toEqual({ estado: 'terminada', ganador: 'j0', via: 'puntuacion', turno: 40 });
    expect(e.turno).toBe(40);
    expect(e.cronica.turnos.map((t) => t.turno)).toEqual(Array.from({ length: 40 }, (_, k) => k + 1));
    expect(e.victorias).toEqual([{ jugador: 'j0', via: 'puntuacion', turno: 40 }]);
    expect(e.cronica.hitos.filter((h) => h.tipo === 'partida-terminada')).toHaveLength(1);
    expect(motor.accionesValidas(e, 'j0')).toEqual([]);
    expect(motor.aplicarAccion(e, { tipo: 'terminar-turno', jugador: 'j0' })).toEqual({ ok: false, motivo: 'La partida terminó.' });
    // Hubo partida de verdad: al menos una ciudad fundada.
    expect(Object.keys(e.ciudades).length).toBeGreaterThan(0);
    // Determinismo: las mismas acciones desde la misma semilla dan el mismo estado.
    expect(repetir(motor.crearPartida(configPartida(semilla, 'pequeno', 1)), r.acciones)).toEqual(e);
  }, 60_000); // tercer argumento = tiempo máximo en ms (por defecto 5 s; con todo el suite en paralelo no alcanza)

  it('misma semilla y mismo azar = misma partida; otra semilla = otra partida', () => {
    const a = jugarAlAzar(motor.crearPartida(configPartida(1, 'pequeno', 1)), 99, PESOS_NORMALES, 10);
    const b = jugarAlAzar(motor.crearPartida(configPartida(1, 'pequeno', 1)), 99, PESOS_NORMALES, 10);
    const c = jugarAlAzar(motor.crearPartida(configPartida(2, 'pequeno', 1)), 99, PESOS_NORMALES, 10);
    expect(b.acciones).toEqual(a.acciones);
    expect(b.final).toEqual(a.final);
    expect(c.final).not.toEqual(a.final);
  });

  it('al azar se llega a tomar asentamientos entrando (formato 5; el oráculo de movimiento los revisó)', () => {
    expect(tomados).toBeGreaterThan(0);
  });
});

describe('2 jugadores en guerra con acciones al azar', () => {
  it.each([11])('semilla %i: pequeño, guerra puesta a mano, 40 turnos; todo calza y termina', (semilla) => {
    // La guerra no se puede declarar hasta la etapa 5: se edita la copia del estado inicial.
    const inicio = copia(motor.crearPartida(configPartida(semilla, 'pequeno', 2)));
    inicio.diplomacia['j0|j1']!.estado = 'guerra';
    const r = jugarAlAzar(inicio, semilla, PESOS_PELEA);
    expect(r.problemas).toEqual([]);
    expect(r.final.final.estado).toBe('terminada');
    expect(r.final.cronica.turnos).toHaveLength(40);
    expect(repetir(inicio, r.acciones)).toEqual(r.final);
  }, 60_000);

  it.each([21, 22, 23])('semilla %i: escaramuza armada (ciudades y tropas cerca), 12 cambios de turno', (semilla) => {
    // Tablero limpio con dos ciudades a distancia 6 y tropas de todas las clases entre medio.
    const e = tableroLimpio({ jugadores: 2 });
    ponerCiudad(e, 'c1', 'j0', hexCF(e, 4, 8), { poblacion: 3 });
    ponerCiudad(e, 'c2', 'j1', hexCF(e, 10, 8), { poblacion: 3 });
    const tipos = ['guerrero', 'arquero', 'explorador', 'colono'];
    tipos.forEach((t, k) => {
      ponerUnidad(e, `u${k + 1}`, t, 'j0', hexCF(e, 6, 6 + k));
      ponerUnidad(e, `u${k + 11}`, t, 'j1', hexCF(e, 8, 6 + k));
    });
    e.jugadores['j0']!.oro = 300;
    e.jugadores['j1']!.oro = 300;
    const r = jugarAlAzar(e, semilla, PESOS_PELEA, 12);
    expect(r.problemas).toEqual([]);
    expect(r.ataques.unidad).toBeGreaterThan(0);
    expect(repetir(e, r.acciones)).toEqual(r.final);
  });

  it('en las escaramuzas hubo ataques contra ciudades', () => {
    let ciudad = 0;
    for (const semilla of [21, 22, 23, 24, 25]) {
      const e = tableroLimpio({ jugadores: 2 });
      ponerCiudad(e, 'c1', 'j0', hexCF(e, 6, 8), { poblacion: 2, vida: 40 });
      ponerCiudad(e, 'c2', 'j1', hexCF(e, 8, 8), { poblacion: 2, vida: 40 });
      ponerUnidad(e, 'u1', 'guerrero', 'j0', hexCF(e, 7, 7));
      ponerUnidad(e, 'u2', 'arquero', 'j0', hexCF(e, 6, 7));
      ponerUnidad(e, 'u11', 'guerrero', 'j1', hexCF(e, 7, 9));
      ponerUnidad(e, 'u12', 'arquero', 'j1', hexCF(e, 8, 9));
      const r = jugarAlAzar(e, semilla, PESOS_PELEA, 6);
      expect(r.problemas).toEqual([]);
      ciudad += r.ataques.ciudad;
    }
    expect(ciudad).toBeGreaterThan(0);
  });
});
