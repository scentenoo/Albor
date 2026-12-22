// Pruebas oficiales de la etapa 6 (pruebas-balance; docs/contratos.md → "Pulir y crónica"), con
// partidas REALES de IA (no tableros armados a mano, salvo los finales por Dominio):
// - P1 guardado: ida y vuelta en pequeño y mediano; cargar a mitad (también a media ronda) y seguir
//   jugando da exactamente lo mismo que sin guardar; cada rechazo de cargarPartida con texto dañado,
//   recortado o de otra versión, sobre estados reales.
// - P4 tamaño: un mediano de 5 IA jugado hasta el límite (turno 60) cabe holgado (< 1 000 000
//   caracteres), medido en el estado MÁS GRANDE de toda la partida. Para no depender del balance
//   (quién gana y cuándo) esa partida va con seguirTrasVictoria: true: tras la victoria se sigue
//   hasta el límite, así que siempre llega al turno 60.
// - P2 crónica: en 20+ partidas de distintos finales, fotos sin turno repetido y con foto final,
//   momentosClave ≤ 12 (y bien filtrados) y turnoDecisivo coherente con el ganador.
// Las pruebas unitarias del motor (casos armados) están en tests/motor-etapa6.test.ts.
//
// Viniendo de Python: `beforeAll` ≈ un fixture de pytest con scope="module" (se corre una vez y lo
// comparten los `it` del bloque). El tercer argumento de `it`/`beforeAll` es el tiempo máximo en ms.
import { beforeAll, describe, expect, it } from 'vitest';
import { momentosClave, turnoDecisivo } from '../src/engine/cronica.ts';
import { cargarPartida, serializar } from '../src/engine/guardado.ts';
import { jugarTurno } from '../src/engine/ai/index.ts';
import { eventoVisiblePara } from '../src/engine/eventos.ts';
import { hexesEnRadio, indiceDeHex } from '../src/engine/hex.ts';
import { VERSION_FORMATO } from '../src/engine/motor.ts';
import type { Accion, EstadoJuego, Evento, IdJugador, SoloLectura, TamanoMapa } from '../src/engine/types.ts';
import { aplicar, azarCon, copia, datos, hexCF, motor, ponerUnidad } from './utiles/partidas.ts';
import { configIA, topeTurnos } from './utiles/ia.ts';
import { hastaTurnoDe, ponerCapitales, ponerRelacion, tableroRivales } from './utiles/rivales.ts';

type Estado = SoloLectura<EstadoJuego>;

const DANADA = 'La partida guardada está dañada y no se puede abrir.';
const otraVersion = (n: number | string): string =>
  `Esta partida es de otra versión del juego (formato ${n}; ahora es ${VERSION_FORMATO}) y no se puede abrir. Empieza una nueva.`;
const RE_CONTENIDO = /^La partida guardada usa contenido que este juego ya no tiene \(.*\) y no se puede abrir\.$/s;
const RE_OTRA_VERSION = /^Esta partida es de otra versión del juego \(formato .*; ahora es \d+\) y no se puede abrir\. Empieza una nueva\.$/s;

/** Tipos de evento que pueden estar en cronica.hitos (contrato, "Hitos"). */
const TIPOS_HITO = new Set<string>([
  'ciudad-fundada', 'ciudad-capturada', 'asentamiento-sumado', 'ciudad-especializada', 'tecnologia-completada',
  'jugador-eliminado', 'victoria', 'partida-terminada', 'guerra-declarada', 'paz-firmada', 'cerca-de-ganar', 'compra',
]);
/** Tipos que momentosClave nunca devuelve (contrato, punto 3). */
const DESCARTADOS = new Set<string>(['ciudad-especializada', 'asentamiento-sumado', 'partida-terminada']);

// -----------------------------------------------------------------------------
// Ayudantes
// -----------------------------------------------------------------------------

/**
 * Juega con la IA desde `e` hasta el final. `alPaso(k, estado)` se llama con el estado ANTES de cada
 * turno de jugador k (k = 0, 1, 2…) y una vez más con el estado final. Devuelve el estado final.
 */
function jugarHastaFin(e: Estado, alPaso?: (k: number, s: Estado) => void): Estado {
  const tope = topeTurnos(e);
  let k = 0;
  for (; k < tope && e.final.estado !== 'terminada'; k++) {
    alPaso?.(k, e);
    e = jugarTurno(motor, e, e.jugadorActivo).estado;
  }
  alPaso?.(k, e);
  return e;
}

/** Partida de IA completa desde la semilla, guardando los estados de los turnos de jugador pedidos. */
// `opciones.seguir` → seguirTrasVictoria: true (la partida sigue hasta el límite tras ganar).
// `opciones.medir` → guarda el largo de serializar() más grande visto en toda la partida.
function partidaConCortes(
  semilla: number, tamano: TamanoMapa, n: number, cortes: readonly number[],
  opciones: { seguir?: boolean; medir?: boolean } = {},
) {
  const guardados = new Map<number, Estado>();
  let pasos = 0;
  let mayor = { largo: 0, k: -1, turno: 0 };
  // `{ ...a, b }` copia el objeto a y pisa b (como dict(a, b=...) en Python).
  const config = { ...configIA(semilla, tamano, n), seguirTrasVictoria: opciones.seguir ?? false };
  const final = jugarHastaFin(motor.crearPartida(config), (k, s) => {
    pasos = k;
    if (cortes.includes(k)) guardados.set(k, s);
    if (opciones.medir) {
      const largo = serializar(s).length;
      if (largo > mayor.largo) mayor = { largo, k, turno: s.turno };
    }
  });
  return { final, guardados, pasos, mayor };
}

/** cargarPartida que tiene que salir bien: devuelve el estado (falla la prueba si no). */
function cargarBien(texto: string): Estado {
  const r = cargarPartida(datos, texto);
  if (!r.ok) throw new Error(`cargarPartida rechazó un guardado bueno: ${r.motivo}`);
  expect(r.aviso).toBeNull();
  return r.estado;
}

/** Turnos de las fotos de la crónica. */
const turnosFotos = (e: Estado): number[] => e.cronica.turnos.map((f) => f.turno);

/** ¿G tiene puntos estrictamente mayores que cada otro jugador en esa foto? */
function soloArriba(e: Estado, i: number, g: IdJugador): boolean {
  const pj = e.cronica.turnos[i]!.porJugador;
  return e.ordenJugadores.every((id) => id === g || pj[g]!.puntos > pj[id]!.puntos);
}

/**
 * Todo lo que P2 pide de la crónica de una partida TERMINADA. Devuelve la lista de problemas (vacía
 * si está bien), para que el mensaje de la prueba diga qué partida y qué falló.
 */
function problemasCronica(e: Estado): string[] {
  const p: string[] = [];
  const f = e.final;
  if (f.estado !== 'terminada') return [`no terminó (${f.estado})`];
  const T = f.turno;

  // Fotos: una por turno, de 1 a T, en orden, sin repetidos y con todos los jugadores (también eliminados).
  const t = turnosFotos(e);
  const esperado = Array.from({ length: T }, (_, k) => k + 1);
  if (JSON.stringify(t) !== JSON.stringify(esperado)) p.push(`fotos ${JSON.stringify(t)} (se esperaba 1..${T})`);
  if (new Set(t).size !== t.length) p.push('turno repetido en las fotos');
  if (t.at(-1) !== T) p.push(`la última foto es del turno ${t.at(-1)}, la partida terminó en el ${T}`);
  if (e.cronica.turnos.some((x) => e.ordenJugadores.some((id) => x.porJugador[id] === undefined))) p.push('foto sin algún jugador');

  // Hitos: solo los tipos del contrato, en orden de turno; compra solo de etapa del Horizonte.
  const hitos = e.cronica.hitos;
  hitos.forEach((h, i) => {
    if (!TIPOS_HITO.has(h.tipo)) p.push(`hito de tipo ${h.tipo}`);
    if (h.tipo === 'compra' && h.que !== 'etapa-horizonte') p.push(`hito compra de ${h.que}`);
    if (i > 0 && h.turno < hitos[i - 1]!.turno) p.push(`hito ${i} fuera de orden`);
  });
  const terminadas = hitos.filter((h) => h.tipo === 'partida-terminada');
  // Ojo: no se exige que sea el ÚLTIMO hito: el contrato no lo dice y hoy un `cerca-de-ganar` del mismo
  // turno puede salir después (anotado en la bitácora, etapa 6).
  if (terminadas.length !== 1) p.push('partida-terminada no es único');
  else if (JSON.stringify(terminadas[0]!.final) !== JSON.stringify(f)) p.push('partida-terminada con otro final');
  if (!hitos.some((h) => h.tipo === 'victoria' && h.victoria.jugador === f.ganador && h.victoria.via === f.via)) {
    p.push('no hay hito de victoria del ganador por su vía');
  }

  // momentosClave (partida terminada: ve todo) para cada jugador.
  for (const id of e.ordenJugadores) {
    const m = momentosClave(datos, e, id);
    if (m.length > 12) p.push(`${id}: ${m.length} momentos clave`);
    const indices = m.map((h) => hitos.indexOf(h as Evento));
    if (indices.some((x) => x < 0)) p.push(`${id}: momento que no es un objeto de hitos`);
    if (indices.some((x, i) => i > 0 && x <= indices[i - 1]!)) p.push(`${id}: momentos fuera del orden de hitos`);
    if (m.some((h) => DESCARTADOS.has(h.tipo))) p.push(`${id}: momento de un tipo descartado`);
    if (m.some((h) => h.tipo === 'tecnologia-completada' && datos.tecnologias[h.tecnologia]?.esCumbre !== true)) {
      p.push(`${id}: tecnología no cumbre en momentos`);
    }
    if (m.some((h) => h.tipo === 'compra' && h.que !== 'etapa-horizonte')) p.push(`${id}: compra normal en momentos`);
    // La victoria (prioridad 1) siempre entra.
    if (!m.some((h) => h.tipo === 'victoria')) p.push(`${id}: falta la victoria en momentos clave`);
    // Igual para todos: terminada → no depende de quién mira.
    if (JSON.stringify(m) !== JSON.stringify(momentosClave(datos, e, e.ordenJugadores[0]!))) p.push(`${id}: momentos distintos`);
  }

  // turnoDecisivo coherente con el ganador y su vía.
  const d = turnoDecisivo(e);
  const G = f.ganador;
  if (d === null) return [...p, 'turnoDecisivo null en una partida terminada'];
  if (d.turno < 1 || d.turno > T) p.push(`turnoDecisivo ${d.turno} fuera de 1..${T}`);
  if (f.via === 'puntuacion') {
    // El ganador por Puntuación tiene al menos tantos puntos como cada otro (al final).
    const mios = motor.puntos(e, G);
    if (e.ordenJugadores.some((id) => motor.puntos(e, id) > mios)) p.push('el ganador por Puntuación no es el de más puntos');
    const fotos = e.cronica.turnos;
    if (d.razon === 'lider-desde') {
      const i = fotos.findIndex((x) => x.turno === d.turno);
      if (i < 0) p.push('lider-desde sin foto de ese turno');
      for (let j = Math.max(i, 0); j < fotos.length; j++) if (!soloArriba(e, j, G)) p.push(`lider-desde ${d.turno} pero en la foto ${fotos[j]!.turno} no va solo arriba`);
      if (i > 0 && soloArriba(e, i - 1, G)) p.push(`lider-desde ${d.turno} no es el menor (ya iba solo arriba en ${fotos[i - 1]!.turno})`);
    } else if (d.razon === 'victoria') {
      if (d.turno !== T) p.push('razon victoria con otro turno');
      if (fotos.length > 0 && soloArriba(e, fotos.length - 1, G)) p.push('razon victoria aunque va solo arriba en la última foto');
    } else p.push(`razon ${d.razon} en Puntuación`);
  } else {
    const cerca = hitos.find((h) => h.tipo === 'cerca-de-ganar' && h.quien === G && h.via === f.via);
    if (d.razon === 'cerca-de-ganar') {
      if (cerca === undefined || cerca.turno !== d.turno) p.push(`cerca-de-ganar ${d.turno} sin el hito del ganador por ${f.via}`);
    } else if (d.razon === 'victoria') {
      if (cerca !== undefined) p.push('razon victoria habiendo un cerca-de-ganar del ganador');
      if (d.turno !== T) p.push('razon victoria con otro turno');
    } else p.push(`razon ${d.razon} en ${f.via}`);
  }
  return p;
}

// -----------------------------------------------------------------------------
// P1: ida y vuelta en partidas reales (pequeño)
// -----------------------------------------------------------------------------

describe('P1 guardado: partida pequeña real de 3 IA', () => {
  // Semilla 10: termina por Ciencia a media ronda (turno 38). Cortes: al empezar, a media ronda
  // (50 % 3 ≠ 0: le toca j2 en el turno 17) y en el último turno de jugador.
  let ref: ReturnType<typeof partidaConCortes>;
  beforeAll(() => {
    ref = partidaConCortes(10, 'pequeno', 3, [0, 50]);
  }, 120_000);

  it('en cada estado entre turnos: cargar(serializar(e)) da ok, sin aviso, igual a e y el mismo texto', () => {
    let revisados = 0;
    jugarHastaFin(motor.crearPartida(configIA(10, 'pequeno', 3)), (_k, s) => {
      const texto = serializar(s);
      const r = cargarPartida(datos, texto);
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.aviso).toBeNull();
      expect(r.estado).toEqual(s);
      expect(serializar(r.estado)).toBe(texto);
      revisados++;
    });
    expect(revisados).toBeGreaterThan(100);
  }, 120_000);

  it('cargar a mitad y seguir jugando da exactamente el mismo final (al empezar, a media ronda, al final)', () => {
    const textoFinal = serializar(ref.final);
    const ultimo = ref.pasos - 1;
    for (const k of [0, 50, ultimo]) {
      const s = ref.guardados.get(k) ?? partidaConCortes(10, 'pequeno', 3, [k]).guardados.get(k)!;
      const desdeGuardado = jugarHastaFin(cargarBien(serializar(s)));
      expect(serializar(desdeGuardado), `corte en el turno de jugador ${k}`).toBe(textoFinal);
    }
    // El corte 50 es a media ronda (no le toca al primero).
    expect(ref.guardados.get(50)!.jugadorActivo).not.toBe(ref.guardados.get(50)!.ordenJugadores[0]);
  }, 120_000);

  it('cargar el final (terminada) da el mismo estado y la misma crónica', () => {
    const e = cargarBien(serializar(ref.final));
    expect(e).toEqual(ref.final);
    expect(turnoDecisivo(e)).toEqual(turnoDecisivo(ref.final));
    expect(momentosClave(datos, e, 'j0')).toEqual(momentosClave(datos, ref.final, 'j0'));
  });

  it('JSON con espacios (pretty-print) también es JSON válido: carga igual', () => {
    const s = ref.guardados.get(50)!;
    expect(cargarBien(JSON.stringify(s, null, 2))).toEqual(s);
  });

  it('guardar dos veces el mismo estado (o una copia profunda) da el mismo texto', () => {
    const s = ref.guardados.get(50)!;
    expect(serializar(structuredClone(s))).toBe(serializar(s));
  });
});

// -----------------------------------------------------------------------------
// P1 + P4: partida mediana real de 5 IA (ida y vuelta, rechazos y tamaño)
// -----------------------------------------------------------------------------

describe('P1/P4 guardado: partida mediana real de 5 IA', () => {
  // Semilla 1 con seguirTrasVictoria: true → llega siempre al límite (turno 60), gane quien gane y
  // cuando sea. Cortes a mitad: 150 = inicio de la ronda 31; 152 = media ronda (le toca j2).
  let ref: ReturnType<typeof partidaConCortes>;
  beforeAll(() => {
    ref = partidaConCortes(1, 'mediano', 5, [150, 152], { seguir: true, medir: true });
  }, 300_000);

  it('cargar a mitad (inicio de ronda y media ronda) y seguir jugando da exactamente el mismo final', () => {
    const textoFinal = serializar(ref.final);
    for (const k of [150, 152]) {
      const s = ref.guardados.get(k)!;
      const cargado = cargarBien(serializar(s));
      expect(cargado).toEqual(s);
      expect(serializar(jugarHastaFin(cargado)), `corte ${k}`).toBe(textoFinal);
    }
  }, 300_000);

  it('P4: el JSON del mediano (al límite y en su estado más grande) pesa < 1 000 000 caracteres', () => {
    const e = ref.final;
    const largo = serializar(e).length;
    const fotos = JSON.stringify(e.cronica.turnos).length;
    const hitos = JSON.stringify(e.cronica.hitos).length;
    // Sale en la consola de `npm test` para el informe.
    console.log(`[P4] mediano semilla 1 (seguir tras victoria), turno ${e.turno}, ganador ${e.final.estado === 'en-curso' ? 'ninguno' : `${e.final.ganador} por ${e.final.via} (t${e.final.turno})`}: final ${largo} caracteres (fotos ${fotos}, hitos ${hitos}, ${e.cronica.hitos.length} hitos); el más grande ${ref.mayor.largo} (turno ${ref.mayor.turno}, paso ${ref.mayor.k})`);
    expect(e.final.estado).toBe('terminada');
    expect(e.turno).toBe(e.limiteTurnos); // con seguirTrasVictoria siempre llega al turno 60
    expect(ref.mayor.largo).toBeGreaterThanOrEqual(largo); // el final también se midió
    expect(ref.mayor.largo).toBeLessThan(1_000_000);
    expect(cargarBien(serializar(e))).toEqual(e);
  });

  it('recortado en cualquier punto → dañada (200 cortes, y sin el último carácter)', () => {
    const texto = serializar(ref.guardados.get(152)!);
    const cortes = [0, 1, texto.length - 1, ...Array.from({ length: 200 }, (_, k) => Math.floor(((k + 0.5) * texto.length) / 200))];
    for (const c of cortes) expect(cargarPartida(datos, texto.slice(0, c)), `corte ${c}`).toEqual({ ok: false, motivo: DANADA });
  });

  it('dañado: basura al final, BOM, comillas cambiadas o un texto que no es JSON → dañada', () => {
    const texto = serializar(ref.guardados.get(150)!);
    const malos = [texto + '}', texto + 'x', '\uFEFF' + texto, texto.replace(/"/g, "'"), 'Esto no es una partida', 'undefined', 'NaN'];
    for (const t of malos) expect(cargarPartida(datos, t), t.slice(0, 30)).toEqual({ ok: false, motivo: DANADA });
  });

  it('dañado al azar (300 caracteres cambiados): nunca lanza y el motivo es uno de los del contrato', () => {
    const texto = serializar(ref.guardados.get(150)!);
    const azar = azarCon(77);
    const vistos = new Set<string>();
    for (let k = 0; k < 300; k++) {
      const i = Math.floor(azar() * texto.length);
      const ch = String.fromCharCode(32 + Math.floor(azar() * 95));
      const t = texto.slice(0, i) + ch + texto.slice(i + 1);
      let r: ReturnType<typeof cargarPartida> | undefined;
      expect(() => (r = cargarPartida(datos, t))).not.toThrow();
      if (r!.ok) {
        vistos.add('ok');
        continue;
      }
      const motivo = r!.motivo;
      const valido = motivo === DANADA || RE_CONTENIDO.test(motivo) || RE_OTRA_VERSION.test(motivo);
      expect(valido, motivo).toBe(true);
      vistos.add(motivo === DANADA ? 'dañada' : RE_CONTENIDO.test(motivo) ? 'contenido' : 'versión');
    }
    // Con 300 cambios sale al menos "dañada" (casi todo cambio rompe el JSON).
    expect(vistos.has('dañada')).toBe(true);
  });

  it('otra versión del formato (0, 5, 7, 99, −6) → mensaje con los dos números', () => {
    const texto = serializar(ref.final);
    expect(texto.startsWith(`{"versionFormato":${VERSION_FORMATO},`)).toBe(true);
    for (const n of [0, 5, 7, 99, -6]) {
      const t = texto.replace(`"versionFormato":${VERSION_FORMATO}`, `"versionFormato":${n}`);
      expect(cargarPartida(datos, t), `formato ${n}`).toEqual({ ok: false, motivo: otraVersion(n) });
    }
  });

  it('versión que no es un entero (6.5, "6", null, true, [6], 1e400, sin la clave) → dañada', () => {
    const texto = serializar(ref.final);
    const clave = `"versionFormato":${VERSION_FORMATO}`;
    for (const v of ['6.5', '"6"', 'null', 'true', '[6]', '1e400', '{}']) {
      expect(cargarPartida(datos, texto.replace(clave, `"versionFormato":${v}`)), v).toEqual({ ok: false, motivo: DANADA });
    }
    expect(cargarPartida(datos, texto.replace(`${clave},`, ''))).toEqual({ ok: false, motivo: DANADA });
  });

  it('orden de los pasos: otra versión gana a la forma; la forma gana a los ids', () => {
    const e = copia(ref.final) as EstadoJuego & Record<string, unknown>;
    e['extra'] = true;
    e.versionFormato = 5;
    expect(cargarPartida(datos, JSON.stringify(e))).toEqual({ ok: false, motivo: otraVersion(5) });
    e.versionFormato = VERSION_FORMATO;
    e.jugadores['j0']!.pueblo = 'pueblo-que-no-existe';
    expect(cargarPartida(datos, JSON.stringify(e))).toEqual({ ok: false, motivo: DANADA });
    delete e['extra'];
    expect(cargarPartida(datos, JSON.stringify(e))).toEqual({
      ok: false,
      motivo: 'La partida guardada usa contenido que este juego ya no tiene (pueblo-que-no-existe) y no se puede abrir.',
    });
  });

  it('forma mínima sobre el estado real: sin cualquiera de sus claves → dañada', () => {
    const base = copia(ref.guardados.get(152)!);
    for (const k of Object.keys(base)) {
      const e = copia(base) as unknown as Record<string, unknown>;
      delete e[k];
      expect(cargarPartida(datos, JSON.stringify(e)), `sin ${k}`).toEqual({ ok: false, motivo: DANADA });
    }
  });

  it('forma mínima sobre el estado real: niebla de un eliminado o de otro largo, casillas de otro largo → dañada', () => {
    const base = ref.guardados.get(152)!;
    const casos: ((e: EstadoJuego) => void)[] = [
      (e) => { e.mundos['origen']!.niebla['j4'] = e.mundos['origen']!.niebla['j4']!.slice(1); },
      (e) => { delete e.mundos['origen']!.niebla['j3']; },
      (e) => { e.mundos['origen']!.casillas.push(e.mundos['origen']!.casillas[0]!); },
      (e) => { e.mundos['origen']!.ancho += 1; },
      (e) => { e.jugadorActivo = 'j5'; },
      (e) => { e.ordenJugadores = ['j0', 'j1', 'j2', 'j3', 'j4', 'j5']; },
      (e) => { (e.cronica as unknown as Record<string, unknown>)['turnos'] = null; },
    ];
    casos.forEach((cambiar, k) => {
      const e = copia(base);
      cambiar(e);
      expect(cargarPartida(datos, JSON.stringify(e)), `caso ${k}`).toEqual({ ok: false, motivo: DANADA });
    });
  });

  it('ids que faltan en el estado real (edificio, tecnología, unidad) → el mensaje con ese id', () => {
    const contenido = (id: string): string => `La partida guardada usa contenido que este juego ya no tiene (${id}) y no se puede abrir.`;
    const base = ref.guardados.get(152)!;
    const cid = Object.keys(base.ciudades)[0]!;
    const uid = Object.keys(base.unidades)[0]!;
    const casos: [string, (e: EstadoJuego) => void][] = [
      ['edificio-perdido', (e) => { e.ciudades[cid]!.edificios.push('edificio-perdido'); }],
      ['tec-perdida', (e) => { e.jugadores['j3']!.tecnologiasConocidas.push('tec-perdida'); }],
      ['unidad-perdida', (e) => { e.unidades[uid]!.tipo = 'unidad-perdida'; }],
    ];
    for (const [id, cambiar] of casos) {
      const e = copia(base);
      cambiar(e);
      expect(cargarPartida(datos, JSON.stringify(e))).toEqual({ ok: false, motivo: contenido(id) });
    }
  });

  it('con otra versión de datos: carga con aviso y el estado igual', () => {
    const e = copia(ref.guardados.get(150)!);
    e.versionDatos = 'datos-de-antes';
    const r = cargarPartida(datos, JSON.stringify(e));
    expect(r).toEqual({
      ok: true,
      estado: e,
      aviso: 'Esta partida se guardó con otros datos del juego (datos-de-antes); algunos números pueden haber cambiado.',
    });
  });
});

// -----------------------------------------------------------------------------
// P2: crónica en 20+ partidas reales de distintos finales
// -----------------------------------------------------------------------------

describe('P2 crónica: 26 partidas reales de IA', () => {
  // Pequeño: 3 IA, semillas 1–20 (Puntuación al límite y Ciencia a media ronda: semillas 10, 14) y
  // 2 IA, semillas 1–6 (con Ciencia en la 5). Los finales por Dominio, que la IA casi no logra, van
  // armados en el bloque siguiente.
  const partidas: { nombre: string; e: Estado }[] = [];
  beforeAll(() => {
    for (let s = 1; s <= 20; s++) partidas.push({ nombre: `pequeño 3 IA semilla ${s}`, e: jugarHastaFin(motor.crearPartida(configIA(s, 'pequeno', 3))) });
    for (let s = 1; s <= 6; s++) partidas.push({ nombre: `pequeño 2 IA semilla ${s}`, e: jugarHastaFin(motor.crearPartida(configIA(s, 'pequeno', 2))) });
  }, 300_000);

  it('todas terminan, con fotos 1..T sin repetidos y foto final; hitos en orden; ≤ 12 momentos; turno decisivo coherente', () => {
    expect(partidas.length).toBeGreaterThanOrEqual(20);
    const resumen: Record<string, number> = {};
    for (const { nombre, e } of partidas) {
      expect(problemasCronica(e), nombre).toEqual([]);
      if (e.final.estado === 'terminada') {
        const clave = `${e.final.via}/${turnoDecisivo(e)!.razon}/${e.final.turno === e.limiteTurnos ? 'límite' : 'antes'}`;
        resumen[clave] = (resumen[clave] ?? 0) + 1;
      }
    }
    console.log('[P2] finales (vía/razón/cuándo):', JSON.stringify(resumen));
    // Cuántas tienen hitos DESPUÉS de partida-terminada (observación para la bitácora, no es falla).
    const despues = partidas.filter(({ e }) => e.cronica.hitos.at(-1)?.tipo !== 'partida-terminada').length;
    console.log(`[P2] partidas con hitos después de partida-terminada: ${despues} de ${partidas.length}`);
    // Hay más de un final distinto (Puntuación y Ciencia, al menos).
    const vias = new Set(partidas.map(({ e }) => (e.final.estado === 'en-curso' ? '' : e.final.via)));
    expect(vias.has('puntuacion')).toBe(true);
    expect(vias.has('ciencia')).toBe(true);
  });

  it('una victoria antes del límite (Ciencia a media ronda) deja la foto de su turno', () => {
    const antes = partidas.filter(({ e }) => e.final.estado === 'terminada' && e.final.turno < e.limiteTurnos);
    expect(antes.length).toBeGreaterThan(0);
    for (const { nombre, e } of antes) expect(turnosFotos(e).at(-1), nombre).toBe(e.turno);
  });

  it('mirar la crónica no cambia el estado', () => {
    const { e } = partidas[9]!;
    const antes = serializar(e);
    for (const id of e.ordenJugadores) momentosClave(datos, e, id);
    turnoDecisivo(e);
    expect(serializar(e)).toBe(antes);
  });

  it('en curso (pequeño 3 IA, semilla 10): turnoDecisivo null y momentosClave solo con lo visible, ≤ 12', () => {
    let revisados = 0;
    jugarHastaFin(motor.crearPartida(configIA(10, 'pequeno', 3)), (k, s) => {
      if (k % 9 !== 0 || s.final.estado === 'terminada') return;
      expect(turnoDecisivo(s)).toBeNull();
      for (const id of s.ordenJugadores) {
        const m = momentosClave(datos, s, id);
        expect(m.length).toBeLessThanOrEqual(12);
        for (const h of m) expect(eventoVisiblePara(datos, s, h, id)).toBe(true);
        expect(m.some((h) => DESCARTADOS.has(h.tipo))).toBe(false);
      }
      revisados++;
    });
    expect(revisados).toBeGreaterThan(5);
  }, 120_000);
});

// -----------------------------------------------------------------------------
// P2: finales por Dominio (armados; la IA casi nunca llega)
// -----------------------------------------------------------------------------

/** Como en victorias.test.ts: guerrero de `atacante` al lado de la capital, ciudad con vida 2, guerra. */
function prepararCaptura(e: EstadoJuego, atacante: IdJugador, ciudad: string, unidad: string): Accion {
  const c = e.ciudades[ciudad]!;
  c.vida = 2;
  const pos = { q: c.posicion.q - 1, r: c.posicion.r };
  ponerUnidad(e, unidad, 'guerrero', atacante, pos);
  const m = e.mundos['origen']!;
  for (const x of hexesEnRadio(pos, datos.unidades['guerrero']!.vision)) {
    const i = indiceDeHex(m, x);
    if (i !== null) m.niebla[atacante]![i] = 2;
  }
  ponerRelacion(e, atacante, c.dueno, 'guerra');
  return { tipo: 'atacar', jugador: atacante, unidad, objetivo: c.posicion };
}

/** Una unidad de cada jugador lejos de todo, para que nadie quede eliminado al perder la capital. */
function resguardos(e: EstadoJuego): void {
  e.ordenJugadores.forEach((id, k) => ponerUnidad(e, `u${50 + k}`, 'explorador', id, hexCF(e, 1 + 2 * k, 8)));
}

describe('P2 crónica: finales por Dominio con seguirTrasVictoria false', () => {
  it('2 jugadores, captura en el turno 1: terminada, una foto [1], crónica coherente', () => {
    const e = tableroRivales({ jugadores: 2, seguirTrasVictoria: false });
    ponerCapitales(e);
    resguardos(e);
    const r = aplicar(e, prepararCaptura(e, 'j0', 'c2', 'u1'));
    expect(r.estado.final).toEqual({ estado: 'terminada', ganador: 'j0', via: 'dominio', turno: 1 });
    expect(turnosFotos(r.estado)).toEqual([1]);
    expect(problemasCronica(r.estado)).toEqual([]);
    expect(turnoDecisivo(r.estado)!.turno).toBe(1);
  });

  it('4 jugadores: cerca de ganar en el turno 1, gana en el 3 a media ronda → "se decidió en el 1", fotos [1, 2, 3]', () => {
    const e = tableroRivales({ jugadores: 4, seguirTrasVictoria: false });
    ponerCapitales(e);
    resguardos(e);
    let s = aplicar(e, prepararCaptura(e, 'j0', 'c2', 'u1')).estado;
    s = structuredClone(s);
    s = aplicar(s, prepararCaptura(s, 'j0', 'c3', 'u2')).estado; // 3 de 4: cerca de ganar
    expect(s.cronica.hitos.some((h) => h.tipo === 'cerca-de-ganar' && h.quien === 'j0')).toBe(true);
    s = hastaTurnoDe(s, 'j0', true); // turno 2
    s = hastaTurnoDe(s, 'j0', true); // turno 3
    expect(s.turno).toBe(3);
    // j1 ya no tiene la capital; para ganar a media ronda, la toma j0 en su turno (el primero) mientras
    // los demás aún no juegan el turno 3.
    const r = aplicar(s, prepararCaptura(s, 'j0', 'c4', 'u3'));
    expect(r.estado.final).toEqual({ estado: 'terminada', ganador: 'j0', via: 'dominio', turno: 3 });
    expect(turnosFotos(r.estado)).toEqual([1, 2, 3]);
    expect(turnoDecisivo(r.estado)).toEqual({ turno: 1, razon: 'cerca-de-ganar' });
    expect(problemasCronica(r.estado)).toEqual([]);
    // Momentos: 3 capturas, el cerca-de-ganar, la guerra declarada no (se puso a mano) y la victoria.
    const m = momentosClave(datos, r.estado, 'j1');
    expect(m.filter((h) => h.tipo === 'ciudad-capturada')).toHaveLength(3);
    // Y el guardado de este final también va y vuelve.
    expect(cargarBien(serializar(r.estado))).toEqual(r.estado);
  });
});
