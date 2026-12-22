// Simulador sin pantalla (contrato formato 6, "Simulador"): la IA contra sí misma, N partidas.
// Uso (PowerShell):
//   npm run sim -- --partidas 500 --mapa mediano
//   npm run sim -- --partidas 20 --mapa pequeno --desde 100 --dificultad dificil --hilos 3
// Guarda docs/balance/sim-{mapa}-{N}.csv (una fila por partida) y sim-{mapa}-{N}-resumen.md
// (victorias por pueblo, asiento y personalidad con IC de Wilson 95 %). Con otra dificultad que no
// sea 'dificil' se agrega "-{dificultad}" al nombre para no pisar la corrida de referencia.
//
// Node 26 corre este .ts directo (quita los tipos al cargar). Reproducible: la partida k usa la
// semilla S + k; todo sale igual en cada corrida salvo ms_ia_* (tiempos medidos con el reloj).
// --hilos reparte las partidas entre varios hilos de Node (worker_threads, viene con Node): cada
// partida se juega entera en un hilo, así el resultado no depende de cuántos hilos haya.
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { datos } from '../src/data/index.ts';
import { crearMotor } from '../src/engine/motor.ts';
import { enteroAleatorio, rngDesdeSemilla } from '../src/engine/aleatorio.ts';
import { jugarTurno } from '../src/engine/ai/index.ts';
import type { ConfigPartida, Dificultad, EstadoJuego, IdPueblo, SoloLectura, TamanoMapa } from '../src/engine/types.ts';

const MAX_ASIENTOS = 5;

interface Opciones {
  partidas: number;
  mapa: TamanoMapa;
  desde: number;
  dificultad: Dificultad;
  hilos: number;
}

function leerArgumentos(argv: readonly string[]): Opciones {
  const o: Opciones = { partidas: 20, mapa: 'pequeno', desde: 1, dificultad: 'dificil', hilos: Math.max(1, Math.min(4, availableParallelism() - 1)) };
  const entero = (clave: string, valor: string | undefined, min: number): number => {
    const n = Number(valor);
    if (!Number.isInteger(n) || n < min) throw new Error(`${clave} debe ser un entero ≥ ${min} (llegó "${valor}").`);
    return n;
  };
  for (let i = 0; i < argv.length; i++) {
    const clave = argv[i];
    const valor = argv[i + 1];
    if (clave === '--partidas') o.partidas = entero(clave, valor, 1);
    else if (clave === '--desde') o.desde = entero(clave, valor, 0);
    else if (clave === '--hilos') o.hilos = entero(clave, valor, 1);
    else if (clave === '--mapa') {
      if (valor !== 'pequeno' && valor !== 'mediano') throw new Error(`--mapa debe ser pequeno o mediano (llegó "${valor}").`);
      o.mapa = valor;
    } else if (clave === '--dificultad') {
      if (valor !== 'facil' && valor !== 'normal' && valor !== 'dificil') throw new Error(`--dificultad debe ser facil, normal o dificil (llegó "${valor}").`);
      o.dificultad = valor;
    } else {
      throw new Error(`Argumento desconocido: ${clave}. Uso: npm run sim -- --partidas 500 --mapa mediano [--desde 1] [--dificultad dificil] [--hilos 3]`);
    }
    i++;
  }
  return o;
}

// ---------------------------------------------------------------------------
// Una partida
// ---------------------------------------------------------------------------

/** Lo que se guarda de cada partida (una fila del CSV, más los tiempos para el resumen). */
interface Fila {
  semilla: number;
  mapa: TamanoMapa;
  jugadores: number;
  dificultad: Dificultad;
  pueblos: IdPueblo[];
  personalidades: string[];
  puntos: number[];
  ganadorAsiento: number | null;
  via: string | null;
  turnoVictoria: number | null;
  llegoLimite: boolean | null;
  turnoFinal: number | null;
  guerras: number;
  pazes: number;
  cumbreTurno: (number | null)[];
  errores: number;
  mensajeError: string | null;
  ms: number[];
}

/** Pueblos por asiento, con un mulberry32 sembrado con la semilla (contrato). */
function pueblosDeLaPartida(semilla: number, jugadores: number): IdPueblo[] {
  const reales = Object.keys(datos.pueblos)
    .filter((id) => datos.pueblos[id]!.soloPruebas !== true)
    .sort();
  let rng = rngDesdeSemilla(semilla);
  const sacar = (min: number, max: number): number => {
    const s = enteroAleatorio(rng, min, max);
    rng = s.rng;
    return s.valor;
  };
  const lista = [...reales];
  // Mediano: los 3 reales más los que falten, sorteados (se repiten).
  while (lista.length < jugadores) lista.push(reales[sacar(0, reales.length - 1)]!);
  // Orden sorteado (Fisher-Yates ≈ random.shuffle de Python).
  for (let i = lista.length - 1; i > 0; i--) {
    const k = sacar(0, i);
    [lista[i], lista[k]] = [lista[k]!, lista[i]!];
  }
  return lista.slice(0, jugadores);
}

function jugarPartida(semilla: number, mapa: TamanoMapa, dificultad: Dificultad): Fila {
  const motor = crearMotor(datos);
  const jugadores = 1 + datos.reglasPorTamano[mapa].rivales;
  const pueblos = pueblosDeLaPartida(semilla, jugadores);
  const fila: Fila = {
    semilla,
    mapa,
    jugadores,
    dificultad,
    pueblos,
    personalidades: [],
    puntos: [],
    ganadorAsiento: null,
    via: null,
    turnoVictoria: null,
    llegoLimite: null,
    turnoFinal: null,
    guerras: 0,
    pazes: 0,
    cumbreTurno: pueblos.map(() => null),
    errores: 0,
    mensajeError: null,
    ms: [],
  };
  const config: ConfigPartida = {
    semilla,
    tamano: mapa,
    jugadores: pueblos.map((pueblo) => ({ pueblo, esHumano: false, personalidad: null })),
    dificultad,
    victoriasActivas: ['dominio', 'ciencia', 'puntuacion'],
    seguirTrasVictoria: false,
  };
  let estado: SoloLectura<EstadoJuego>; // solo lectura: el motor puede compartir partes entre estados
  try {
    estado = motor.crearPartida(config);
  } catch (err) {
    fila.errores = 1;
    fila.mensajeError = String(err);
    return fila;
  }
  const orden = estado.ordenJugadores;
  fila.personalidades = orden.map((id) => estado.jugadores[id]!.personalidad ?? '');
  // Tope de seguridad: nunca más turnos de jugador que límite × jugadores (+ margen).
  const tope = (estado.limiteTurnos + 2) * orden.length;
  try {
    for (let paso = 0; estado.final.estado !== 'terminada'; paso++) {
      if (paso > tope) throw new Error('La partida no terminó en el límite de turnos.');
      const activo = estado.jugadorActivo;
      const t0 = performance.now();
      const r = jugarTurno(motor, estado, activo);
      fila.ms.push(performance.now() - t0);
      for (const ev of r.eventos) {
        if (ev.tipo === 'guerra-declarada') fila.guerras++;
        else if (ev.tipo === 'paz-firmada') fila.pazes++;
        else if (ev.tipo === 'tecnologia-completada' && datos.tecnologias[ev.tecnologia]?.esCumbre === true && ev.jugador !== null) {
          const k = orden.indexOf(ev.jugador);
          if (k >= 0 && fila.cumbreTurno[k] === null) fila.cumbreTurno[k] = ev.turno;
        }
      }
      estado = r.estado;
    }
  } catch (err) {
    fila.errores = 1;
    fila.mensajeError = err instanceof Error ? err.message : String(err);
    return fila;
  }
  fila.puntos = orden.map((id) => motor.puntos(estado, id));
  const f = estado.final;
  if (f.estado === 'terminada') {
    fila.ganadorAsiento = orden.indexOf(f.ganador);
    fila.via = f.via;
    fila.turnoVictoria = f.turno;
    // Sin humanos, la única forma de llegar a 'terminada' por el límite es ganar por puntuación.
    fila.llegoLimite = f.via === 'puntuacion';
  }
  fila.turnoFinal = estado.turno;
  return fila;
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

function columnas(): string[] {
  const porAsiento = (base: string): string[] => Array.from({ length: MAX_ASIENTOS }, (_, k) => `${base}_${k}`);
  return [
    'semilla', 'mapa', 'jugadores', 'dificultad',
    ...porAsiento('pueblo'), ...porAsiento('personalidad'), ...porAsiento('puntos'),
    'ganador_asiento', 'ganador_pueblo', 'ganador_personalidad', 'via', 'turno_victoria', 'llego_limite', 'turno_final',
    'guerras', 'pazes', ...porAsiento('cumbre_turno'), 'errores', 'ms_ia_media', 'ms_ia_max',
  ];
}

function media(xs: readonly number[]): number {
  return xs.length === 0 ? 0 : xs.reduce((s, x) => s + x, 0) / xs.length;
}

function filaCsv(f: Fila): string {
  const asiento = <T>(xs: readonly T[], k: number): string => (k < xs.length && xs[k] !== null && xs[k] !== undefined ? String(xs[k]) : '');
  const vacio = (x: unknown): string => (x === null || x === undefined ? '' : String(x));
  const g = f.ganadorAsiento;
  const celdas: string[] = [
    String(f.semilla), f.mapa, String(f.jugadores), f.dificultad,
    ...Array.from({ length: MAX_ASIENTOS }, (_, k) => asiento(f.pueblos, k)),
    ...Array.from({ length: MAX_ASIENTOS }, (_, k) => asiento(f.personalidades, k)),
    ...Array.from({ length: MAX_ASIENTOS }, (_, k) => asiento(f.puntos, k)),
    vacio(g), g === null ? '' : (f.pueblos[g] ?? ''), g === null ? '' : (f.personalidades[g] ?? ''),
    vacio(f.via), vacio(f.turnoVictoria), f.llegoLimite === null ? '' : f.llegoLimite ? '1' : '0', vacio(f.turnoFinal),
    String(f.guerras), String(f.pazes),
    ...Array.from({ length: MAX_ASIENTOS }, (_, k) => asiento(f.cumbreTurno, k)),
    String(f.errores), media(f.ms).toFixed(1), (f.ms.length === 0 ? 0 : f.ms.reduce((a, b) => (b > a ? b : a), 0)).toFixed(1),
  ];
  return celdas.join(',');
}

// ---------------------------------------------------------------------------
// Resumen con IC de Wilson 95 %
// ---------------------------------------------------------------------------

/** Intervalo de Wilson (z = 1,96): mejor que p̂ ± z·√(p̂(1−p̂)/n) cuando n es chico o p̂ cerca de 0 o 1. */
function wilson(exitos: number, n: number): { p: number; bajo: number; alto: number } {
  if (n === 0) return { p: 0, bajo: 0, alto: 0 };
  const z = 1.96;
  const p = exitos / n;
  const z2 = z * z;
  const centro = (p + z2 / (2 * n)) / (1 + z2 / n);
  const medio = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return { p, bajo: Math.max(0, centro - medio), alto: Math.min(1, centro + medio) };
}

function pct(x: number): string {
  return `${(100 * x).toFixed(1)} %`;
}

function percentil(xs: readonly number[], q: number): number {
  if (xs.length === 0) return 0;
  const orden = [...xs].sort((a, b) => a - b);
  return orden[Math.min(orden.length - 1, Math.floor(q * orden.length))]!;
}

function resumen(filas: readonly Fila[], o: Opciones, segundos: number): string {
  const buenas = filas.filter((f) => f.errores === 0);
  const J = 1 + datos.reglasPorTamano[o.mapa].rivales;
  const meta = 1 / J;
  const lineas: string[] = [];
  lineas.push(`# Simulación ${o.mapa}, ${filas.length} partidas (${o.dificultad})`);
  lineas.push('');
  lineas.push(`Semillas ${o.desde} a ${o.desde + o.partidas - 1}; ${J} jugadores IA por partida; tardó ${segundos.toFixed(0)} s con ${o.hilos} hilo(s).`);
  lineas.push(`Meta por aparición: 1/${J} = ${pct(meta)}; balanceado si el IC 95 % de Wilson de cada pueblo cae entero en [${pct(meta - 0.1)}, ${pct(meta + 0.1)}].`);
  lineas.push('');
  const avisos: string[] = [];

  const tabla = (titulo: string, clave: (f: Fila, k: number) => string, revisarCriterio: boolean, esAsiento: boolean): void => {
    const apariciones = new Map<string, number>();
    const victorias = new Map<string, number>();
    for (const f of buenas) {
      for (let k = 0; k < f.jugadores; k++) {
        const c = clave(f, k);
        apariciones.set(c, (apariciones.get(c) ?? 0) + 1);
      }
      // Una victoria cuenta una vez para la clave del ganador.
      if (f.ganadorAsiento !== null) {
        const c = clave(f, f.ganadorAsiento);
        victorias.set(c, (victorias.get(c) ?? 0) + 1);
      }
    }
    lineas.push(`## Por ${titulo}`);
    lineas.push('');
    lineas.push(`| ${titulo} | n | victorias | p̂ | IC 95 % (Wilson) |${revisarCriterio ? ' ¿balanceado? |' : ''}`);
    lineas.push(`| --- | --- | --- | --- | --- |${revisarCriterio ? ' --- |' : ''}`);
    for (const c of [...apariciones.keys()].sort()) {
      const n = apariciones.get(c)!;
      const v = victorias.get(c) ?? 0;
      const w = wilson(v, n);
      const ok = w.bajo >= meta - 0.1 && w.alto <= meta + 0.1;
      if (revisarCriterio && !ok) avisos.push(`El pueblo ${c} no cumple el criterio: IC [${pct(w.bajo)}, ${pct(w.alto)}].`);
      if (esAsiento && w.p > meta + 0.1) avisos.push(`El asiento ${c} gana demasiado: p̂ = ${pct(w.p)}.`);
      lineas.push(`| ${c} | ${n} | ${v} | ${pct(w.p)} | [${pct(w.bajo)}, ${pct(w.alto)}] |${revisarCriterio ? (ok ? ' sí |' : ' **no** |') : ''}`);
    }
    lineas.push('');
  };
  tabla('pueblo', (f, k) => f.pueblos[k]!, true, false);
  tabla('asiento', (_f, k) => String(k), false, true);
  tabla('personalidad', (f, k) => f.personalidades[k] ?? '?', false, false);

  // Vías
  const conGanador = buenas.filter((f) => f.via !== null);
  lineas.push('## Vías de victoria');
  lineas.push('');
  lineas.push('| vía | partidas | proporción | turno medio |');
  lineas.push('| --- | --- | --- | --- |');
  for (const via of ['dominio', 'ciencia', 'puntuacion']) {
    const de = conGanador.filter((f) => f.via === via);
    const prop = conGanador.length === 0 ? 0 : de.length / conGanador.length;
    if (prop > 0.7) avisos.push(`La vía ${via} se lleva más del 70 % de las victorias (${pct(prop)}).`);
    lineas.push(`| ${via} | ${de.length} | ${pct(prop)} | ${de.length === 0 ? '—' : media(de.map((f) => f.turnoVictoria!)).toFixed(1)} |`);
  }
  const antes = buenas.filter((f) => f.llegoLimite === false).length;
  const fracAntes = buenas.length === 0 ? 0 : antes / buenas.length;
  if (fracAntes < 0.1) avisos.push(`Menos de 1 de cada 10 partidas se decide antes del límite (${pct(fracAntes)}).`);
  lineas.push('');
  lineas.push(`Decididas antes del límite: ${antes} de ${buenas.length} (${pct(fracAntes)}). Turno final medio: ${media(buenas.map((f) => f.turnoFinal ?? 0)).toFixed(1)}.`);
  lineas.push(`Guerras declaradas por partida: ${media(buenas.map((f) => f.guerras)).toFixed(2)}; pazes firmadas: ${media(buenas.map((f) => f.pazes)).toFixed(2)}.`);
  lineas.push('');

  // Cumbre por pueblo
  lineas.push('## Cumbre (turno en que se completa)');
  lineas.push('');
  lineas.push('| pueblo | apariciones | llegaron | turno medio |');
  lineas.push('| --- | --- | --- | --- |');
  const porPueblo = new Map<string, { n: number; turnos: number[] }>();
  for (const f of buenas) {
    f.pueblos.forEach((p, k) => {
      const x = porPueblo.get(p) ?? { n: 0, turnos: [] };
      x.n++;
      const t = f.cumbreTurno[k];
      if (t !== null && t !== undefined) x.turnos.push(t);
      porPueblo.set(p, x);
    });
  }
  for (const p of [...porPueblo.keys()].sort()) {
    const x = porPueblo.get(p)!;
    lineas.push(`| ${p} | ${x.n} | ${x.turnos.length} | ${x.turnos.length === 0 ? '—' : media(x.turnos).toFixed(1)} |`);
  }
  lineas.push('');

  // Errores y tiempos
  const errores = filas.filter((f) => f.errores > 0);
  if (errores.length > 0) avisos.push(`${errores.length} partida(s) con error.`);
  const ms = filas.flatMap((f) => f.ms);
  lineas.push('## Errores y tiempos de la IA');
  lineas.push('');
  lineas.push(`Errores: ${errores.length}.`);
  for (const f of errores.slice(0, 10)) lineas.push(`- semilla ${f.semilla}: ${f.mensajeError ?? '?'}`);
  lineas.push(`Tiempo por turno de un rival: media ${media(ms).toFixed(1)} ms, p95 ${percentil(ms, 0.95).toFixed(1)} ms, máximo ${(ms.length === 0 ? 0 : ms.reduce((a, b) => (b > a ? b : a), 0)).toFixed(1)} ms (presupuesto: 500 ms).`);
  lineas.push('');
  lineas.push('## Avisos');
  lineas.push('');
  if (avisos.length === 0) lineas.push('Ninguno: cumple el criterio de P5-13.');
  for (const a of avisos) lineas.push(`- ${a}`);
  lineas.push('');
  return lineas.join('\n');
}

// ---------------------------------------------------------------------------
// Hilos y archivo
// ---------------------------------------------------------------------------

interface Trabajo {
  semillas: number[];
  mapa: TamanoMapa;
  dificultad: Dificultad;
}

if (!isMainThread) {
  // Hilo trabajador: juega sus semillas y manda cada fila al hilo principal.
  const t = workerData as Trabajo;
  for (const s of t.semillas) parentPort!.postMessage(jugarPartida(s, t.mapa, t.dificultad));
} else {
  const o = leerArgumentos(process.argv.slice(2));
  const semillas = Array.from({ length: o.partidas }, (_, k) => o.desde + k);
  const hilos = Math.min(o.hilos, o.partidas);
  const inicio = performance.now();
  const filas: Fila[] = [];
  const avance = (f: Fila): void => {
    filas.push(f);
    if (filas.length % 10 === 0 || filas.length === o.partidas) {
      const s = (performance.now() - inicio) / 1000;
      console.log(`  ${filas.length}/${o.partidas} partidas (${s.toFixed(0)} s)${f.errores > 0 ? ` — error en semilla ${f.semilla}: ${f.mensajeError}` : ''}`);
    } else if (f.errores > 0) console.log(`  error en semilla ${f.semilla}: ${f.mensajeError}`);
  };
  console.log(`Simulando ${o.partidas} partidas en ${o.mapa} (${o.dificultad}) con ${hilos} hilo(s)…`);
  if (hilos <= 1) {
    for (const s of semillas) avance(jugarPartida(s, o.mapa, o.dificultad));
  } else {
    // Reparto intercalado (hilo h: semillas h, h + hilos, …) para que terminen parejo.
    const tareas = Array.from({ length: hilos }, (_, h) => semillas.filter((_, k) => k % hilos === h));
    await Promise.all(
      tareas.map(
        (lote) =>
          // Promise ≈ un "futuro": se cumple cuando el hilo termina.
          new Promise<void>((resolver, fallar) => {
            const w = new Worker(fileURLToPath(import.meta.url), { workerData: { semillas: lote, mapa: o.mapa, dificultad: o.dificultad } satisfies Trabajo });
            w.on('message', (f: Fila) => avance(f));
            w.on('error', fallar);
            w.on('exit', (codigo) => (codigo === 0 ? resolver() : fallar(new Error(`Un hilo terminó con código ${codigo}.`))));
          }),
      ),
    );
  }
  filas.sort((a, b) => a.semilla - b.semilla);
  const segundos = (performance.now() - inicio) / 1000;
  const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const carpeta = path.join(raiz, 'docs', 'balance');
  mkdirSync(carpeta, { recursive: true });
  const base = `sim-${o.mapa}-${o.partidas}${o.dificultad === 'dificil' ? '' : `-${o.dificultad}`}`;
  const csv = [columnas().join(','), ...filas.map(filaCsv)].join('\n') + '\n';
  writeFileSync(path.join(carpeta, `${base}.csv`), csv, 'utf8');
  writeFileSync(path.join(carpeta, `${base}-resumen.md`), resumen(filas, o, segundos), 'utf8');
  console.log(`Listo en ${segundos.toFixed(0)} s → docs/balance/${base}.csv y ${base}-resumen.md`);
}
