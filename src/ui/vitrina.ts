// Vitrina de arte (?vitrina=unidades|base|barcos|ciudad): un estado de MUESTRA para revisar figuras
// y ciudades en las capturas. Copia la partida y le pone unidades y ciudades de ejemplo; esa copia
// solo se dibuja (main.ts no arranca el juego con ella): la partida real no se toca y no se manda
// ninguna acción al motor.
import { distancia } from '../engine/hex.ts';
import type { Ciudad, DatosJuego, EstadoJuego, Hex, IdPueblo, SoloLectura, Unidad } from '../engine/types.ts';
import { aspectoDeTerreno } from '../render/aspecto.ts';
import { jugadorPantalla } from '../render/jugadorPantalla.ts';

export type Vitrina = 'unidades' | 'base' | 'barcos' | 'ciudad';

export function vitrinaDeUrl(params: URLSearchParams): Vitrina | null {
  const v = params.get('vitrina');
  return v === 'unidades' || v === 'base' || v === 'barcos' || v === 'ciudad' ? v : null;
}

const PUEBLOS: readonly IdPueblo[] = ['tarqa', 'aveli', 'kauri'];

export function armarVitrina(original: SoloLectura<EstadoJuego>, datos: SoloLectura<DatosJuego>, cual: Vitrina): SoloLectura<EstadoJuego> {
  // structuredClone = copy.deepcopy de Python. No se cambia nada de la copia: se arman jugadores,
  // unidades y ciudades nuevos y se devuelve un estado nuevo con ellos ({ ...e, campo: nuevo }).
  const e = structuredClone(original) as EstadoJuego;
  const yo = jugadorPantalla(e);
  const mundo = e.mundos[yo.inicio.mundo]!;

  // Tres jugadores, uno por pueblo (el de la pantalla primero), con el color de su pueblo y su
  // cumbre ya investigada (para ver la cumbre en la vitrina de ciudades).
  const ids = e.ordenJugadores.filter((id) => e.jugadores[id] !== undefined);
  const elegidos = PUEBLOS.map((p, k) => {
    const base = e.jugadores[ids[k] ?? ''] ?? { ...structuredClone(yo), id: `vitrina-${p}`, esHumano: false };
    const def = datos.pueblos[p];
    return {
      ...base,
      pueblo: p,
      color: def?.color ?? base.color,
      tecnologiasConocidas: def !== undefined ? [...base.tecnologiasConocidas, def.cumbre] : [...base.tecnologiasConocidas],
    };
  });
  const idDe = (p: IdPueblo): string => elegidos[PUEBLOS.indexOf(p)]!.id;

  // Casillas alrededor del inicio, de la más cercana a la más lejana (como sorted(key=distancia)).
  const centro = yo.inicio.hex;
  const orden = mundo.casillas
    .map((c, i) => ({ c, i, d: distancia(c.hex, centro) }))
    .sort((a, b) => a.d - b.d || a.i - b.i);
  const esAgua = (terreno: string): boolean => aspectoDeTerreno(datos.terrenos[terreno]).relieve <= 0;
  const tierra = orden.filter((o) => !esAgua(o.c.terreno) && o.c.asentamiento === null).map((o) => o.c.hex);
  const agua = orden.filter((o) => esAgua(o.c.terreno)).map((o) => o.c.hex);

  const unidades: Record<string, Unidad> = {};
  const ciudades: Record<string, Ciudad> = {};
  let n = 0;
  const poner = (tipo: string, dueno: string, h: Hex | undefined, herida = false): void => {
    if (h === undefined || datos.unidades[tipo] === undefined) return;
    const id = `v${n++}`;
    unidades[id] = {
      id,
      tipo,
      dueno,
      mundo: mundo.id,
      posicion: { ...h },
      vida: herida ? Math.round(datos.reglas.vidaUnidad * 0.55) : datos.reglas.vidaUnidad,
      movimientosRestantes: 1,
      haActuado: false,
      experiencia: 0,
      rango: 0,
    };
  };
  const unicas = (p: IdPueblo): string[] => Object.values(datos.unidades).filter((u) => u.pueblo === p && u.clase !== 'naval').map((u) => u.id);

  if (cual === 'unidades') {
    // Por pueblo: base comunes + sus únicas, en anillos alrededor del inicio.
    let k = 0;
    for (const p of PUEBLOS) for (const t of ['guerrero', 'arquero', 'jinete', ...unicas(p)]) poner(t, idDe(p), tierra[k++], k % 5 === 0);
  } else if (cual === 'base') {
    const base = ['colono', 'explorador', 'guerrero', 'arquero', 'jinete', 'lancero', 'guardia-de-hierro', 'ballestero', 'tirador-de-mecha', 'bombarda'];
    base.forEach((t, k) => poner(t, idDe(PUEBLOS[k % 3]!), tierra[k]));
  } else if (cual === 'barcos') {
    const barcos: [string, IdPueblo][] = [
      ['barca', 'tarqa'],
      ['velero-armado', 'kauri'],
      ['canoa-de-balancin', 'aveli'],
      ['nave-de-escolta', 'aveli'],
      ['nave-ferrada', 'aveli'],
      ['barca', 'aveli'],
    ];
    barcos.forEach(([t, p], k) => poner(t, idDe(p), agua[k]));
  } else {
    // Ciudades: la capital propia con todo, y una capital de cada otro pueblo, todas con su cumbre.
    const usados: Hex[] = [];
    const lejos = (h: Hex): boolean => usados.every((u) => distancia(u, h) >= 2);
    const costera = (h: Hex): boolean => agua.some((a) => distancia(a, h) === 1);
    PUEBLOS.forEach((p, k) => {
      // Avelí junto al agua (para ver el puerto y la lonja).
      const h = tierra.find((t) => lejos(t) && (p !== 'aveli' || costera(t))) ?? tierra.find(lejos);
      if (h === undefined) return;
      usados.push(h);
      const base = ['monumento', 'granero', 'biblioteca', 'muralla', 'mercado', 'templo', 'cuartel', 'puerto', 'observatorio'];
      const propios = Object.values(datos.edificios).filter((d) => d.pueblo === p).map((d) => d.id);
      const id = `vc${k}`;
      ciudades[id] = {
        id,
        nombre: datos.pueblos[p]?.nombresCiudades[0] ?? p,
        dueno: idDe(p),
        fundador: idDe(p),
        esCapitalOriginal: true,
        mundo: mundo.id,
        posicion: { ...h },
        poblacion: 12,
        comida: 0,
        nivel: k === 0 ? 7 : 4,
        radioTerritorio: 2,
        edificios: k === 0 ? [...base, ...propios] : [...base.filter((_, i) => i % 2 === k - 1), ...propios],
        especializacion: null,
        etapasHorizonte: 0,
        vida: datos.reglas.vidaCiudadBase,
        comprasEsteTurno: 0,
      };
      // Una unidad en cada ciudad (para ver dónde queda en el racimo).
      poner(k === 1 ? 'arquero' : 'guerrero', idDe(p), h);
    });
  }
  const nuevos = elegidos.filter((j) => !e.ordenJugadores.includes(j.id)).map((j) => j.id);
  return {
    ...e,
    jugadores: { ...e.jugadores, ...Object.fromEntries(elegidos.map((j) => [j.id, j])) },
    ordenJugadores: [...e.ordenJugadores, ...nuevos],
    unidades,
    ciudades: cual === 'ciudad' ? ciudades : e.ciudades,
  };
}
