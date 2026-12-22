// Vitrina de arte (?vitrina=unidades|base|barcos|ciudad|caminos|niveles|mejoras|ejercito): un estado de MUESTRA
// para revisar figuras, ciudades, caminos y mejoras en las capturas. Copia la partida y le pone
// unidades, ciudades, caminos y mejoras de ejemplo; esa copia solo se dibuja (main.ts no arranca el
// juego con ella): la partida real no se toca y no se manda ninguna acción al motor.
import { distancia, indiceDeHex } from '../engine/hex.ts';
import type { Ciudad, DatosJuego, EstadoJuego, Hex, IdPueblo, SoloLectura, Unidad } from '../engine/types.ts';
import { aspectoDeTerreno } from '../render/aspecto.ts';
import { jugadorPantalla } from '../render/jugadorPantalla.ts';

export type Vitrina = 'unidades' | 'base' | 'barcos' | 'ciudad' | 'caminos' | 'niveles' | 'mejoras' | 'ejercito';
const VITRINAS: readonly Vitrina[] = ['unidades', 'base', 'barcos', 'ciudad', 'caminos', 'niveles', 'mejoras', 'ejercito'];

export function vitrinaDeUrl(params: URLSearchParams): Vitrina | null {
  const v = params.get('vitrina');
  return VITRINAS.find((x) => x === v) ?? null;
}

const PUEBLOS: readonly IdPueblo[] = ['tarqa', 'aveli', 'kauri'];

export function armarVitrina(original: SoloLectura<EstadoJuego>, datos: SoloLectura<DatosJuego>, cual: Vitrina): SoloLectura<EstadoJuego> {
  // structuredClone = copy.deepcopy de Python. Todo se cambia en ESTA copia (casillas con camino o
  // mejora, jugadores, unidades y ciudades nuevos) y se devuelve un estado nuevo con ellos
  // ({ ...e, campo: nuevo }); la partida original no se toca.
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
  } else if (cual === 'ejercito') {
    // Medida de rendimiento (P7, etapa 5): ~64 unidades de tierra de los 3 pueblos y todos sus
    // tipos, 12 barcos y 4 ciudades, todo junto (pensada para mediano).
    // Primero las ciudades (separadas, una por pueblo y otra propia), con una unidad dentro.
    // Se arma en el centro del mapa (el inicio suele estar en la orilla y la cámara vería el borde):
    // la cámara empieza ahí porque el inicio del jugador se mueve al centro (solo en esta copia).
    const medio = mundo.casillas[Math.floor(mundo.alto / 2) * mundo.ancho + Math.floor(mundo.ancho / 2)]?.hex ?? centro;
    const cercaDe = orden.map((o) => ({ ...o, d: distancia(o.c.hex, medio) })).sort((x, y) => x.d - y.d || x.i - y.i);
    const tierraM = cercaDe.filter((o) => !esAgua(o.c.terreno) && o.c.asentamiento === null).map((o) => o.c.hex);
    const aguaM = cercaDe.filter((o) => esAgua(o.c.terreno)).map((o) => o.c.hex);
    elegidos[0] = { ...elegidos[0]!, inicio: { mundo: mundo.id, hex: { ...medio } } };
    const usados: Hex[] = [];
    const lejos = (h: Hex): boolean => usados.every((u) => distancia(u, h) >= 3);
    const duenos: IdPueblo[] = ['tarqa', 'aveli', 'kauri', 'tarqa'];
    duenos.forEach((p, k) => {
      const h = tierraM.find((t) => distancia(t, medio) >= 2 && lejos(t));
      if (h === undefined) return;
      usados.push(h);
      const id = `vc${k}`;
      ciudades[id] = {
        id,
        nombre: datos.pueblos[p]?.nombresCiudades[k] ?? id,
        dueno: idDe(p),
        fundador: idDe(p),
        esCapitalOriginal: k < 3,
        mundo: mundo.id,
        posicion: { ...h },
        poblacion: 6,
        comida: 0,
        nivel: 3,
        radioTerritorio: 1,
        edificios: ['monumento', 'granero', 'muralla'],
        especializacion: null,
        etapasHorizonte: 0,
        vida: datos.reglas.vidaCiudadBase,
        comprasEsteTurno: 0,
        conectada: false,
      };
    });
    // Unidades de tierra: cada casilla libre más cercana (las de ciudad incluidas), turnándose los
    // pueblos; cada pueblo recorre sus tipos (comunes + únicos). Una de cada 6, herida (barra de vida).
    const tiposDe = (p: IdPueblo): string[] => ['guerrero', 'arquero', 'jinete', 'lancero', 'guardia-de-hierro', 'ballestero', 'tirador-de-mecha', 'bombarda', 'colono', 'explorador', ...unicas(p)];
    for (let k = 0; k < 64; k++) {
      const p = PUEBLOS[k % 3]!;
      const ts = tiposDe(p);
      poner(ts[Math.floor(k / 3) % ts.length]!, idDe(p), tierraM[k], k % 6 === 5);
    }
    // Barcos: los 5 tipos repartidos entre los pueblos, en el agua más cercana.
    const barcos = ['barca', 'velero-armado', 'canoa-de-balancin', 'nave-de-escolta', 'nave-ferrada'];
    for (let k = 0; k < 12; k++) poner(barcos[k % barcos.length]!, idDe(PUEBLOS[k % 3]!), aguaM[k], k % 6 === 5);
    // Todo eso a la vista sin ?revelar=1: niebla 2 para el jugador de la pantalla (solo en la copia).
    const hasta = Math.max(...Object.values(unidades).map((u) => distancia(u.posicion, medio)));
    mundo.niebla[yo.id] = mundo.casillas.map((c, i) => (distancia(c.hex, medio) <= hasta + 1 ? 2 : (mundo.niebla[yo.id]?.[i] ?? 0)));
  } else if (cual === 'caminos') {
    // Caminos (formato 5): dos ciudades propias unidas por un camino recto que cruza un río (puente),
    // una placita suelta y un guerrero sobre el camino. Se buscan en línea recta: A – x – río – x – B.
    const tierraEn = (h: Hex): boolean => {
      const i = indiceDeHex(mundo, h);
      const c = i === null ? undefined : mundo.casillas[i];
      return c !== undefined && !esAgua(c.terreno) && c.asentamiento === null;
    };
    const mas = (a: Hex, d: Hex, k: number): Hex => ({ q: a.q + d.q * k, r: a.r + d.r * k });
    const DIRS: Hex[] = [{ q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 }, { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 }];
    let linea: Hex[] | null = null;
    for (const o of orden) {
      if (!o.c.rio || esAgua(o.c.terreno)) continue;
      for (const d of DIRS) {
        const l = [-2, -1, 0, 1, 2].map((k) => mas(o.c.hex, d, k));
        if (l.every(tierraEn)) {
          linea = l;
          break;
        }
      }
      if (linea !== null) break;
    }
    // Sin río cerca: la misma línea desde el inicio (sin puente).
    linea ??= [-2, -1, 0, 1, 2].map((k) => mas(centro, { q: 1, r: 0 }, k)).filter(tierraEn);
    const ponerCamino = (h: Hex): void => {
      const i = indiceDeHex(mundo, h);
      if (i !== null) mundo.casillas[i] = { ...mundo.casillas[i]!, camino: true, dueno: yo.id };
    };
    linea.slice(1, -1).forEach(ponerCamino);
    // La cámara empieza en el inicio del jugador: se lo pone en medio de la línea (solo en esta copia).
    const medio = linea[2] ?? centro;
    elegidos[0] = { ...elegidos[0]!, inicio: { mundo: mundo.id, hex: { ...medio } } };
    // Una placita suelta (camino sin vecinas con camino) a 3 casillas de la línea.
    const suelta = tierra.find((h) => Math.min(...linea.map((l) => distancia(l, h))) === 2);
    if (suelta !== undefined) ponerCamino(suelta);
    const extremos = [linea[0], linea[linea.length - 1]].filter((h): h is Hex => h !== undefined);
    extremos.forEach((h, k) => {
      const id = `vc${k}`;
      ciudades[id] = {
        id,
        nombre: datos.pueblos[yo.pueblo]?.nombresCiudades[k] ?? id,
        dueno: yo.id,
        fundador: yo.id,
        esCapitalOriginal: k === 0,
        mundo: mundo.id,
        posicion: { ...h },
        poblacion: 4,
        comida: 0,
        nivel: 2,
        radioTerritorio: 1,
        edificios: [],
        especializacion: null,
        etapasHorizonte: 0,
        vida: datos.reglas.vidaCiudadBase,
        comprasEsteTurno: 0,
        conectada: k === 1,
      };
    });
    poner('guerrero', yo.id, linea[1]);
  } else if (cual === 'niveles') {
    // Caminos por nivel (etapa 4d): tres líneas paralelas de 4 casillas, cada una de un jugador
    // distinto: el 1.º solo tierra, el 2.º conoce Gremios de Oficio (piedra), el 3.º también Ruedas
    // Dentadas (tren). El nivel lo da el dueño de la casilla. Se prefieren líneas que crucen un río.
    const tecnicas: string[][] = [[], ['caminos-de-piedra', 'gremios-de-oficio'], ['caminos-de-piedra', 'gremios-de-oficio', 'ruedas-dentadas']];
    tecnicas.forEach((ts, k) => {
      const j = elegidos[k]!;
      elegidos[k] = { ...j, tecnologiasConocidas: [...new Set([...j.tecnologiasConocidas, ...ts])] };
    });
    const tierraLibre = (h: Hex): boolean => {
      const i = indiceDeHex(mundo, h);
      const c = i === null ? undefined : mundo.casillas[i];
      return c !== undefined && !esAgua(c.terreno) && c.asentamiento === null;
    };
    const lineas: Hex[][] = [];
    const candidatas: { l: Hex[]; puntos: number }[] = [];
    for (const o of orden.slice(0, 160)) {
      for (const d of [{ q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: 1 }]) {
        const l = [0, 1, 2, 3].map((k) => ({ q: o.c.hex.q + d.q * k, r: o.c.hex.r + d.r * k }));
        if (!l.every(tierraLibre)) continue;
        const rio = l.slice(1, 3).some((h) => mundo.casillas[indiceDeHex(mundo, h)!]!.rio);
        candidatas.push({ l, puntos: o.d + (rio ? 0 : 1) });
      }
    }
    candidatas.sort((a, b) => a.puntos - b.puntos);
    for (const cand of candidatas) {
      if (lineas.length === 3) break;
      if (lineas.every((l) => l.every((h) => cand.l.every((x) => distancia(h, x) >= 2)))) lineas.push(cand.l);
    }
    lineas.forEach((l, k) => {
      for (const h of l) {
        const i = indiceDeHex(mundo, h)!;
        mundo.casillas[i] = { ...mundo.casillas[i]!, camino: true, dueno: elegidos[k]!.id };
      }
    });
    // La cámara empieza junto a la vía de tren (la más nueva).
    const medio = lineas[2]?.[1] ?? lineas[1]?.[1] ?? lineas[0]?.[1] ?? centro;
    elegidos[0] = { ...elegidos[0]!, inicio: { mundo: mundo.id, hex: { ...medio } } };
  } else if (cual === 'mejoras') {
    // Las 7 mejoras con escena (etapa 4d), cada una en la casilla más cercana de un terreno que la
    // admite (si no hay, se cambia el terreno en la copia). Algunas con su recurso (queda integrado)
    // y la granja con un camino que la cruza (los surcos se cortan).
    const pedidas: { mejora: string; terrenos: string[]; recurso: string | null }[] = [
      { mejora: 'granja', terrenos: ['pradera'], recurso: 'trigo' },
      { mejora: 'pastizal', terrenos: ['pradera', 'tundra'], recurso: null },
      { mejora: 'plantacion', terrenos: ['bosque', 'selva'], recurso: 'frutos' },
      { mejora: 'aserradero', terrenos: ['bosque', 'selva'], recurso: null },
      { mejora: 'cantera', terrenos: ['colinas', 'desierto'], recurso: null },
      { mejora: 'mina', terrenos: ['colinas', 'montana'], recurso: 'hierro' },
      { mejora: 'pesqueria', terrenos: ['costa'], recurso: null },
    ];
    const usados: Hex[] = [];
    const cerca = orden.filter((o) => o.d <= 6 && o.c.asentamiento === null && o.d >= 1);
    const lugarDe = (p: (typeof pedidas)[number]): number | null => {
      const libre = (o: (typeof cerca)[number]): boolean => usados.every((u) => distancia(u, o.c.hex) >= 2);
      const exacta = cerca.find((o) => p.terrenos.includes(o.c.terreno) && libre(o));
      if (exacta !== undefined) return exacta.i;
      // Sin terreno a mano: la casilla libre de tierra (o de agua, para el muelle) más cercana.
      const otra = cerca.find((o) => (p.mejora === 'pesqueria') === esAgua(o.c.terreno) && libre(o));
      return otra?.i ?? null;
    };
    for (const p of pedidas) {
      const i = lugarDe(p);
      if (i === null) continue;
      const c = mundo.casillas[i]!;
      usados.push(c.hex);
      const terreno = p.terrenos.includes(c.terreno) ? c.terreno : p.terrenos[0]!;
      mundo.casillas[i] = { ...c, terreno, mejora: p.mejora, recurso: p.recurso ?? c.recurso, dueno: yo.id, vestigio: null };
      if (p.mejora === 'granja') {
        // Camino que cruza la granja (y sigue a una vecina de tierra).
        mundo.casillas[i] = { ...mundo.casillas[i]!, camino: true };
        const v = orden.find((o) => distancia(o.c.hex, c.hex) === 1 && !esAgua(o.c.terreno) && o.c.mejora === null);
        if (v !== undefined) mundo.casillas[v.i] = { ...mundo.casillas[v.i]!, camino: true, dueno: yo.id };
      }
    }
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
        conectada: k === 0,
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
    ciudades: cual === 'ciudad' || cual === 'caminos' || cual === 'ejercito' ? ciudades : e.ciudades,
  };
}
