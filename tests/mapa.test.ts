// crearPartida y el generador de mapas (docs/contratos.md: "Generación del mapa", invariantes 1, 3,
// 11 y 12, "Mínimo de datos para crearPartida"). Cierre de la etapa 1: 100 semillas por tamaño.
import { describe, expect, it } from 'vitest';
import { datos } from '../src/data/index.ts';
import { distancia, hexDeIndice, hexesEnRadio, indiceDeHex, vecinos, vecinosEnMapa } from '../src/engine/hex.ts';
import { crearMotor } from '../src/engine/motor.ts';
import * as niebla from '../src/engine/niebla.ts';
import { movimientoMaximoEsperado } from './utiles/revisar.ts';
import type { ApiNiebla, ConfigPartida, DatosJuego, EstadoJuego, Mundo, TamanoMapa } from '../src/engine/types.ts';

// Contrato de niebla.ts comprobado por tsc.
const revisarNiebla: ApiNiebla = niebla;
const { nieblaInicial, nivelNiebla } = revisarNiebla;

const motor = crearMotor(datos);
const TAMANOS: TamanoMapa[] = ['pequeno', 'mediano'];
const SEMILLAS = Array.from({ length: 100 }, (_, k) => k); // ≈ list(range(100))

/** Config válida: 1 humano + los rivales que pide el tamaño, todos con la plantilla. */
function config(semilla: number, tamano: TamanoMapa): ConfigPartida {
  const rivales = datos.reglasPorTamano[tamano].rivales;
  return {
    semilla,
    tamano,
    jugadores: Array.from({ length: 1 + rivales }, (_, k) => ({ pueblo: 'plantilla', esHumano: k === 0, personalidad: null })),
    dificultad: 'facil',
    victoriasActivas: ['dominio', 'ciencia', 'puntuacion'],
    seguirTrasVictoria: true,
  };
}

// Las 200 partidas se generan una sola vez (cada una tarda pocos ms) y las reusan las pruebas.
// `Record<TamanoMapa, EstadoJuego[]>` ≈ dict[str, list[EstadoJuego]].
const partidas: Record<TamanoMapa, EstadoJuego[]> = {
  pequeno: SEMILLAS.map((s) => motor.crearPartida(config(s, 'pequeno'))),
  mediano: SEMILLAS.map((s) => motor.crearPartida(config(s, 'mediano'))),
};

const origen = (e: EstadoJuego): Mundo => e.mundos['origen']!;
const terrenoDe = (id: string) => datos.terrenos[id]!;

/**
 * Recorre las 100 partidas de un tamaño y junta los problemas como texto ("semilla 7: …").
 * Al final la prueba pide la lista vacía: si algo falla, Vitest muestra todos los casos juntos.
 */
function revisarTodas(tamano: TamanoMapa, revisar: (e: EstadoJuego, problema: (texto: string) => void) => void): string[] {
  const problemas: string[] = [];
  for (const e of partidas[tamano]) revisar(e, (texto) => problemas.push(`${tamano} semilla ${e.semilla}: ${texto}`));
  return problemas;
}

describe('determinismo y serialización', () => {
  it.each(TAMANOS)('%s: misma semilla = mismo estado (100 semillas)', (tamano) => {
    for (const s of SEMILLAS) expect(motor.crearPartida(config(s, tamano))).toEqual(partidas[tamano][s]);
  });

  it.each(TAMANOS)('%s: otra semilla = otro mapa (100 mapas distintos)', (tamano) => {
    const firmas = partidas[tamano].map((e) => origen(e).casillas.map((c) => c.terreno).join(','));
    expect(new Set(firmas).size).toBe(SEMILLAS.length);
    expect(origen(partidas[tamano][1]!)).not.toEqual(origen(partidas[tamano][2]!));
  });

  it.each(TAMANOS)('%s: JSON.stringify/parse ida y vuelta da el mismo estado (invariante 1)', (tamano) => {
    for (const e of partidas[tamano]) expect(JSON.parse(JSON.stringify(e))).toEqual(e);
  });

  it('el estado es JSON puro: sin undefined, Map, Set, clases, funciones ni -0', () => {
    const problemas: string[] = [];
    const recorrer = (v: unknown, ruta: string): void => {
      if (v === null || typeof v === 'string' || typeof v === 'boolean') return;
      if (typeof v === 'number') {
        if (!Number.isFinite(v) || Object.is(v, -0)) problemas.push(`${ruta}: número ${String(v)}`);
        return;
      }
      if (Array.isArray(v)) return v.forEach((x, i) => recorrer(x, `${ruta}[${i}]`));
      if (typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
        for (const [k, x] of Object.entries(v)) recorrer(x, `${ruta}.${k}`);
        return;
      }
      problemas.push(`${ruta}: ${typeof v} no es JSON puro`);
    };
    recorrer(partidas.pequeno[0], 'pequeno');
    recorrer(partidas.mediano[0], 'mediano');
    expect(problemas).toEqual([]);
  });
});

describe('forma del estado inicial', () => {
  it.each(TAMANOS)('%s: versiones, turno, límite, jugadores y diplomacia', (tamano) => {
    const t = datos.reglasPorTamano[tamano];
    for (const e of partidas[tamano]) {
      expect(e.versionFormato).toBe(6);
      // Formato 5: ningún camino al generar; asentamientos sin vida (se toman entrando).
      expect(origen(e).casillas.filter((c) => c.camino !== false)).toEqual([]);
      for (const c of origen(e).casillas) if (c.asentamiento !== null) expect(Object.keys(c.asentamiento).sort()).toEqual(['id', 'nombre', 'poblacion']);
      expect(e.versionDatos).toBe(datos.version);
      expect(e.turno).toBe(1);
      expect(e.limiteTurnos).toBe(t.limiteTurnos);
      expect(e.tamano).toBe(tamano);
      expect(e.final).toEqual({ estado: 'en-curso' });
      expect(e.ordenJugadores).toEqual(Array.from({ length: 1 + t.rivales }, (_, k) => `j${k}`));
      expect(e.jugadorActivo).toBe('j0');
      expect(Object.keys(e.mundos)).toEqual(['origen']);
      const m = origen(e);
      expect([m.ancho, m.alto]).toEqual([t.ancho, t.alto]);
      expect(m.casillas).toHaveLength(t.ancho * t.alto);
      // Todas las parejas de jugadores empiezan en paz.
      expect(Object.keys(e.diplomacia)).toHaveLength(((1 + t.rivales) * t.rivales) / 2);
      // Formato 6: sin avisos ni propuestas; conocidos simétricos; nadie cerca de ganar.
      for (const rel of Object.values(e.diplomacia)) {
        expect(rel.estado).toBe('paz');
        expect([rel.avisoGuerraPor, rel.avisoDesdeTurno, rel.pazPropuestaPor]).toEqual([null, null, null]);
      }
      for (const id of e.ordenJugadores) {
        const j = e.jugadores[id]!;
        expect(j.inicio.mundo).toBe('origen');
        // La plantilla no tiene tecnologiaOrigen: solo la inicial. (Pueblos reales: más abajo.)
        expect(j.tecnologiasConocidas).toEqual([datos.pueblos[j.pueblo]!.tecnologiaInicial]);
        expect(j.inspiraciones).toEqual([]); // la plantilla no controla casillas al empezar
        for (const t of j.tecnologiasAparecidas) expect(datos.tecnologias[t]?.capa, t).toBe('terreno');
        expect(j.oro).toBe(datos.reglas.oroInicial);
        expect(j.cultura).toBe(datos.reglas.culturaInicial);
        expect(j.investigacionActual).toBeNull();
        expect(j.progresoInvestigacion).toBe(0);
        expect(j.capitalOriginal).toBeNull();
        expect(j.cercaDeGanar).toEqual([]);
        // Humano: personalidad null; rival: sorteada (nunca null).
        if (j.esHumano) expect(j.personalidad).toBeNull();
        else expect(['guerrera', 'constructora', 'exploradora']).toContain(j.personalidad);
        for (const otro of j.conocidos) {
          expect(otro).not.toBe(id);
          expect(e.jugadores[otro]!.conocidos).toContain(id);
        }
      }
      // Pueblo repetido: cada jugador con nombre propio ("X", "X II", …).
      const nombres = e.ordenJugadores.map((id) => e.jugadores[id]!.nombre);
      expect(new Set(nombres).size).toBe(nombres.length);
    }
  });
});

describe.each(TAMANOS)('mapa válido en 100 semillas: %s', (tamano) => {
  const t = datos.reglasPorTamano[tamano];
  const g = datos.reglas.generacion;
  const origenPlantilla = datos.pueblos['plantilla']!.terrenosOrigen;

  it('Casilla.hex coincide con su índice (invariante 11) y cada terreno existe y tiene generacion', () => {
    const p = revisarTodas(tamano, (e, problema) => {
      origen(e).casillas.forEach((c, i) => {
        if (indiceDeHex(origen(e), c.hex) !== i) problema(`casilla ${i} dice hex ${JSON.stringify(c.hex)}`);
        const d = datos.terrenos[c.terreno];
        if (d === undefined) problema(`casilla ${i}: terreno '${c.terreno}' no existe`);
        else if (d.generacion === undefined) problema(`casilla ${i}: '${c.terreno}' no tiene generacion`);
      });
    });
    expect(p).toEqual([]);
  });

  it('agua: fracción pedida; costa toca tierra y el agua profunda no', () => {
    const p = revisarTodas(tamano, (e, problema) => {
      const m = origen(e);
      const nAgua = m.casillas.filter((c) => terrenoDe(c.terreno).esAgua).length;
      if (Math.abs(nAgua - g.fraccionAgua * m.casillas.length) > 1) problema(`${nAgua} casillas de agua`);
      m.casillas.forEach((c, i) => {
        const banda = terrenoDe(c.terreno).generacion?.banda;
        const tocaTierra = vecinosEnMapa(m, c.hex).some((h) => !terrenoDe(m.casillas[indiceDeHex(m, h)!]!.terreno).esAgua);
        if (banda === 'costa' && !tocaTierra) problema(`casilla ${i}: costa sin tierra vecina`);
        if (banda === 'agua-profunda' && tocaTierra) problema(`casilla ${i}: agua profunda junto a tierra`);
      });
    });
    expect(p).toEqual([]);
  });

  it('invariante 12: río solo en tierra; nunca vestigio y asentamiento juntos; ambos en tierra transitable', () => {
    const p = revisarTodas(tamano, (e, problema) => {
      origen(e).casillas.forEach((c, i) => {
        const d = terrenoDe(c.terreno);
        if (c.rio && d.esAgua) problema(`casilla ${i}: río en agua`);
        if (c.vestigio !== null && c.asentamiento !== null) problema(`casilla ${i}: vestigio y asentamiento`);
        if ((c.vestigio !== null || c.asentamiento !== null) && (d.esAgua || !d.transitable)) {
          problema(`casilla ${i}: vestigio/asentamiento en ${c.terreno}`);
        }
      });
    });
    expect(p).toEqual([]);
  });

  it('cantidades exactas de vestigios y asentamientos; ids, nombres, población y tipos', () => {
    const p = revisarTodas(tamano, (e, problema) => {
      const m = origen(e);
      const vest = m.casillas.filter((c) => c.vestigio !== null);
      const asen = m.casillas.flatMap((c) => (c.asentamiento === null ? [] : [c.asentamiento]));
      if (vest.length !== t.vestigios) problema(`${vest.length} vestigios (esperaba ${t.vestigios})`);
      if (asen.length !== t.asentamientosLibres) problema(`${asen.length} asentamientos (esperaba ${t.asentamientosLibres})`);
      const ids = asen.map((a) => a.id).sort();
      const esperados = Array.from({ length: t.asentamientosLibres }, (_, k) => `a${k + 1}`).sort();
      if (JSON.stringify(ids) !== JSON.stringify(esperados)) problema(`ids de asentamientos ${ids.join(',')}`);
      for (const a of asen) {
        if (a.poblacion !== g.poblacionAsentamiento) problema(`${a.id} con población ${a.poblacion}`);
        if (!g.nombresAsentamientos.some((n) => a.nombre.startsWith(n))) problema(`${a.id} con nombre '${a.nombre}'`);
      }
      for (const c of vest) {
        const tipo = c.vestigio!.tipo;
        if (!(g.pesosVestigio[tipo] > 0)) problema(`vestigio de tipo '${tipo}' sin peso`);
      }
    });
    expect(p).toEqual([]);
  });

  it('recursos: existen, admiten el terreno de su casilla y no son natural-unico', () => {
    const p = revisarTodas(tamano, (e, problema) => {
      origen(e).casillas.forEach((c, i) => {
        if (c.recurso === null) return;
        const r = datos.recursos[c.recurso];
        if (r === undefined) return problema(`casilla ${i}: recurso '${c.recurso}' no existe`);
        if (!r.terrenos.includes(c.terreno)) problema(`casilla ${i}: '${c.recurso}' en '${c.terreno}'`);
        if (r.categoria === 'natural-unico') problema(`casilla ${i}: recurso natural-unico`);
        if (c.vestigio !== null || c.asentamiento !== null) problema(`casilla ${i}: recurso con vestigio/asentamiento`);
      });
      // Al empezar ninguna casilla tiene mejora, dueño ni ciudad.
      for (const c of origen(e).casillas) {
        if (c.mejora !== null || c.dueno !== null || c.ciudadDuena !== null) problema(`casilla ${JSON.stringify(c.hex)} con dueño/mejora`);
      }
    });
    expect(p).toEqual([]);
  });

  it('inicios: casilla libre, tierra transitable de banda llano o colina (regla del 21 dic)', () => {
    const p = revisarTodas(tamano, (e, problema) => {
      const m = origen(e);
      for (const id of e.ordenJugadores) {
        const h = e.jugadores[id]!.inicio.hex;
        const i = indiceDeHex(m, h);
        if (i === null) return problema(`${id}: inicio fuera del mapa`);
        const c = m.casillas[i]!;
        const d = terrenoDe(c.terreno);
        if (c.vestigio !== null || c.asentamiento !== null || c.recurso !== null) problema(`${id}: inicio con vestigio/asentamiento/recurso`);
        if (d.esAgua || !d.transitable) problema(`${id}: inicio en '${c.terreno}'`);
        const banda = d.generacion?.banda;
        if (banda !== 'llano' && banda !== 'colina') problema(`${id}: inicio en banda '${String(banda)}' (${c.terreno})`);
      }
    });
    expect(p).toEqual([]);
  });

  it('inicios: distanciaMinimaInicios entre sí y margenBordeInicio al borde', () => {
    const m0 = g.margenBordeInicio;
    const p = revisarTodas(tamano, (e, problema) => {
      const m = origen(e);
      const inicios = e.ordenJugadores.map((id) => e.jugadores[id]!.inicio.hex);
      inicios.forEach((a, k) => {
        inicios.slice(k + 1).forEach((b, j) => {
          const d = distancia(a, b);
          if (d < t.distanciaMinimaInicios) problema(`j${k} y j${k + 1 + j} a distancia ${d}`);
        });
        const fila = a.r;
        const columna = a.q + Math.floor(a.r / 2);
        if (fila < m0 || fila > m.alto - 1 - m0 || columna < m0 || columna > m.ancho - 1 - m0) {
          problema(`j${k} en fila ${fila}, columna ${columna} (margen ${m0})`);
        }
      });
    });
    expect(p).toEqual([]);
  });

  it('regla de origen: al menos minimoCasillasOrigen casillas de terrenosOrigen a distancia ≤ radioOrigen', () => {
    const p = revisarTodas(tamano, (e, problema) => {
      const m = origen(e);
      for (const id of e.ordenJugadores) {
        const h = e.jugadores[id]!.inicio.hex;
        const n = hexesEnRadio(h, g.radioOrigen)
          .map((x) => indiceDeHex(m, x))
          .filter((i): i is number => i !== null) // "type guard": deja solo los números (quita null)
          .filter((i) => origenPlantilla.includes(m.casillas[i]!.terreno)).length;
        if (n < g.minimoCasillasOrigen) problema(`${id}: solo ${n} casillas de origen`);
      }
    });
    expect(p).toEqual([]);
  });

  it('distancias de vestigios y asentamientos a los inicios y entre asentamientos', () => {
    const p = revisarTodas(tamano, (e, problema) => {
      const m = origen(e);
      const inicios = e.ordenJugadores.map((id) => e.jugadores[id]!.inicio.hex);
      const asen = m.casillas.filter((c) => c.asentamiento !== null);
      for (const c of m.casillas) {
        for (const h of inicios) {
          const d = distancia(c.hex, h);
          if (c.asentamiento !== null && d < g.distanciaInicioAsentamiento) problema(`${c.asentamiento.id} a ${d} de un inicio`);
          if (c.vestigio !== null && d < g.distanciaInicioVestigio) problema(`vestigio en ${JSON.stringify(c.hex)} a ${d} de un inicio`);
        }
      }
      asen.forEach((a, k) => {
        for (const b of asen.slice(k + 1)) {
          const d = distancia(a.hex, b.hex);
          if (d < g.distanciaEntreAsentamientos) problema(`${a.asentamiento!.id} y ${b.asentamiento!.id} a distancia ${d}`);
        }
      });
    });
    expect(p).toEqual([]);
  });

  it('unidades iniciales (formato 3): las de unidadesIniciales, en tierra llano/colina, sin vestigio, asentamiento ni otra unidad', () => {
    const p = revisarTodas(tamano, (e, problema) => {
      const m = origen(e);
      const unidades = Object.values(e.unidades);
      // Ids u1, u2, … en orden de jugador y de unidadesIniciales; contador listo para la próxima.
      const esperadas = e.ordenJugadores.flatMap((id) => datos.pueblos[e.jugadores[id]!.pueblo]!.unidadesIniciales.map((tipo) => ({ id, tipo })));
      if (unidades.length !== esperadas.length) problema(`${unidades.length} unidades (esperaba ${esperadas.length})`);
      esperadas.forEach((x, k) => {
        const u = e.unidades[`u${k + 1}`];
        if (u === undefined || u.dueno !== x.id || u.tipo !== x.tipo) problema(`u${k + 1} debía ser ${x.tipo} de ${x.id}`);
      });
      if (e.contadores.unidad !== esperadas.length + 1) problema(`contadores.unidad ${e.contadores.unidad}`);
      const ocupadas = new Set<number>();
      for (const u of unidades) {
        const def = datos.unidades[u.tipo]!;
        const i = indiceDeHex(m, u.posicion);
        if (i === null) { problema(`${u.id} fuera del mapa`); continue; }
        if (ocupadas.has(i)) problema(`${u.id}: dos unidades en la casilla ${i}`);
        ocupadas.add(i);
        const c = m.casillas[i]!;
        const d = terrenoDe(c.terreno);
        const banda = d.generacion?.banda;
        if (d.esAgua || !d.transitable || (banda !== 'llano' && banda !== 'colina')) problema(`${u.id} en '${c.terreno}'`);
        if (c.vestigio !== null || c.asentamiento !== null) problema(`${u.id} sobre vestigio/asentamiento`);
        if (u.vida !== datos.reglas.vidaUnidad || u.movimientosRestantes !== def.movimiento || u.haActuado || u.experiencia !== 0 || u.rango !== 0) {
          problema(`${u.id}: vida/movimiento/experiencia iniciales ${JSON.stringify(u)}`);
        }
        if (u.mundo !== 'origen') problema(`${u.id} en el mundo ${u.mundo}`);
      }
      // La primera de cada jugador cae en su inicio; las demás en la primera casilla válida de hexesEnRadio(inicio, …).
      for (const id of e.ordenJugadores) {
        const inicio = e.jugadores[id]!.inicio.hex;
        const suyas = Object.keys(e.unidades).filter((u) => e.unidades[u]!.dueno === id).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
        const ocupado: number[] = [];
        for (const uid of suyas) {
          const esperado = hexesEnRadio(inicio, Math.max(m.ancho, m.alto)).find((h) => {
            const i = indiceDeHex(m, h);
            if (i === null) return false;
            const c = m.casillas[i]!;
            const d = terrenoDe(c.terreno);
            const banda = d.generacion?.banda;
            // Solo cuentan las de jugadores anteriores (se ponen en orden de ordenJugadores).
            const otra = Object.values(e.unidades).some((o) => e.ordenJugadores.indexOf(o.dueno) < e.ordenJugadores.indexOf(id) && indiceDeHex(m, o.posicion) === i);
            return !d.esAgua && d.transitable && (banda === 'llano' || banda === 'colina') && c.vestigio === null && c.asentamiento === null && !ocupado.includes(i) && !otra;
          });
          const u = e.unidades[uid]!;
          if (esperado === undefined || esperado.q !== u.posicion.q || esperado.r !== u.posicion.r) problema(`${uid} en ${JSON.stringify(u.posicion)}, esperaba ${JSON.stringify(esperado)}`);
          ocupado.push(indiceDeHex(m, u.posicion)!);
        }
        const primera = suyas[0] === undefined ? null : e.unidades[suyas[0]]!;
        if (primera !== null && (primera.posicion.q !== inicio.q || primera.posicion.r !== inicio.r)) problema(`${id}: la primera unidad no está en el inicio`);
      }
    });
    expect(p).toEqual([]);
  });

  it('niebla inicial: 2 a distancia ≤ radioVisionInicial del inicio o a la vista de sus unidades, 0 en el resto', () => {
    const radio = g.radioVisionInicial;
    const p = revisarTodas(tamano, (e, problema) => {
      const m = origen(e);
      if (JSON.stringify(Object.keys(m.niebla).sort()) !== JSON.stringify([...e.ordenJugadores].sort())) {
        problema(`niebla para ${Object.keys(m.niebla).join(',')}`);
      }
      for (const id of e.ordenJugadores) {
        const inicio = e.jugadores[id]!.inicio.hex;
        const nb = m.niebla[id]!;
        if (nb.length !== m.casillas.length) problema(`${id}: niebla de largo ${nb.length}`);
        // Radio de visión de cada unidad: vision del tipo + vistaExtra del terreno donde está
        // (la plantilla no tiene efectos 'vision-extra').
        const vistas = Object.values(e.unidades)
          .filter((u) => u.dueno === id)
          .map((u) => ({ h: u.posicion, r: datos.unidades[u.tipo]!.vision + (terrenoDe(m.casillas[indiceDeHex(m, u.posicion)!]!.terreno).vistaExtra ?? 0) }));
        const base = nieblaInicial(m, inicio, radio);
        nb.forEach((v, i) => {
          const h = hexDeIndice(m, i);
          const ve = distancia(h, inicio) <= radio || vistas.some((x) => distancia(h, x.h) <= x.r);
          const esperado = ve ? 2 : 0;
          if (v !== esperado) problema(`${id}: niebla ${v} en casilla ${i} (esperaba ${esperado})`);
          if (base[i] === 2 && v !== 2) problema(`${id}: casilla ${i} de nieblaInicial no quedó en 2`);
        });
        if (nivelNiebla(e, id, { mundo: 'origen', hex: inicio }) !== 2) problema(`${id}: nivelNiebla del inicio no es 2`);
      }
    });
    expect(p).toEqual([]);
  });
});

describe('partida de 1 jugador (formato 3)', () => {
  it.each(TAMANOS)('%s: 1 jugador, sin diplomacia, con sus unidades y el mismo número de vestigios y asentamientos', (tamano) => {
    const t = datos.reglasPorTamano[tamano];
    for (const s of [0, 1, 2, 3, 4]) {
      const e = motor.crearPartida({ ...config(s, tamano), jugadores: [{ pueblo: 'plantilla', esHumano: true, personalidad: null }], victoriasActivas: ['puntuacion'] });
      expect(e.ordenJugadores).toEqual(['j0']);
      expect(e.diplomacia).toEqual({});
      expect(Object.keys(origen(e).niebla)).toEqual(['j0']);
      expect(Object.values(e.unidades).map((u) => u.tipo)).toEqual(datos.pueblos['plantilla']!.unidadesIniciales);
      const m = origen(e);
      expect(m.casillas.filter((c) => c.vestigio !== null)).toHaveLength(t.vestigios);
      expect(m.casillas.filter((c) => c.asentamiento !== null)).toHaveLength(t.asentamientosLibres);
      for (const c of m.casillas) if (c.asentamiento !== null) expect('vida' in c.asentamiento).toBe(false); // formato 5
    }
  });

  it('de 1 a 1 + rivales jugadores sirven', () => {
    for (const tamano of TAMANOS) {
      for (let n = 1; n <= 1 + datos.reglasPorTamano[tamano].rivales; n++) {
        const cfg = { ...config(9, tamano), jugadores: config(9, tamano).jugadores.slice(0, n) };
        expect(motor.crearPartida(cfg).ordenJugadores).toHaveLength(n);
      }
    }
  });
});

describe('niebla.ts', () => {
  it('nieblaInicial cerca del borde: solo marca casillas dentro del mapa', () => {
    const dim = { ancho: 6, alto: 5 };
    const nb = nieblaInicial(dim, { q: 0, r: 0 }, 1);
    expect(nb).toHaveLength(30);
    // Dentro del mapa, a distancia ≤ 1 de (0,0): (0,0), E (1,0) y SE (0,1) → índices 0, 1 y 6.
    expect(nb.flatMap((v, i) => (v === 2 ? [i] : []))).toEqual([0, 1, 6]);
    expect(nb.every((v) => v === 0 || v === 2)).toBe(true);
  });

  it('nivelNiebla da 0 fuera del mapa, en otro mundo o con un jugador que no existe', () => {
    const e = partidas.pequeno[0]!;
    const inicio = e.jugadores['j0']!.inicio.hex;
    expect(nivelNiebla(e, 'j0', { mundo: 'origen', hex: { q: -5, r: -5 } })).toBe(0);
    expect(nivelNiebla(e, 'j0', { mundo: 'otro', hex: inicio })).toBe(0);
    expect(nivelNiebla(e, 'j9', { mundo: 'origen', hex: inicio })).toBe(0);
    expect(nivelNiebla(e, 'constructor', { mundo: 'origen', hex: inicio })).toBe(0);
  });
});

/** Congela un objeto y todo lo que tiene adentro: escribir en él lanza TypeError (modo estricto). */
function congelar<T>(x: T): T {
  if (typeof x === 'object' && x !== null) {
    for (const v of Object.values(x)) congelar(v);
    Object.freeze(x);
  }
  return x;
}

describe('crearPartida no muta lo que recibe', () => {
  it('ni los datos ni la config (copias congeladas y comparación antes/después)', () => {
    const antesDatos = JSON.stringify(datos);
    const datosCongelados = congelar(structuredClone(datos));
    const cfg = congelar(config(5, 'mediano'));
    const e = crearMotor(datosCongelados).crearPartida(cfg);
    expect(e).toEqual(partidas.mediano[5]);
    expect(JSON.stringify(datos)).toBe(antesDatos);
    expect(cfg).toEqual(config(5, 'mediano'));
  });

  it('el estado no comparte arrays con la config que llegó', () => {
    const cfg = config(3, 'pequeno');
    const e = motor.crearPartida(cfg);
    expect(e.config).toEqual(cfg);
    expect(e.config.jugadores).not.toBe(cfg.jugadores);
    expect(e.config.victoriasActivas).not.toBe(cfg.victoriasActivas);
  });
});

describe('config o datos inválidos lanzan Error', () => {
  const base = config(1, 'pequeno');
  // Se manda a propósito algo mal formado (como un dict sin validar en Python). `as unknown as
  // ConfigPartida` le dice a TypeScript "confía en mí": sin eso no dejaría compilar la llamada.
  const malas: [string, unknown][] = [
    ['semilla negativa', { ...base, semilla: -1 }],
    ['semilla no entera', { ...base, semilla: 1.5 }],
    ['semilla > 2^32-1', { ...base, semilla: 2 ** 32 }],
    ['tamaño desconocido', { ...base, tamano: 'grande' }],
    ['sin jugadores', { ...base, jugadores: [] }],
    ['jugadores de más', { ...base, jugadores: [...base.jugadores, { pueblo: 'plantilla', esHumano: false, personalidad: null }] }],
    ['pueblo que no existe', { ...base, jugadores: base.jugadores.map((j) => ({ ...j, pueblo: 'nadie' })) }],
    ['esHumano no booleano', { ...base, jugadores: base.jugadores.map((j) => ({ ...j, esHumano: 'si' })) }],
    ['dificultad desconocida', { ...base, dificultad: 'x' }],
    // Formato 6: el humano no lleva personalidad; una personalidad que no existe tampoco.
    ['humano con personalidad', { ...base, jugadores: base.jugadores.map((j, k) => (k === 0 ? { ...j, personalidad: 'guerrera' } : j)) }],
    ['personalidad desconocida', { ...base, jugadores: base.jugadores.map((j, k) => (k === 1 ? { ...j, personalidad: 'equilibrada' } : j)) }],
    ['vía de victoria fuera del MVP', { ...base, victoriasActivas: ['cultura'] }],
    ['vía de victoria repetida', { ...base, victoriasActivas: ['dominio', 'dominio'] }],
    ['seguirTrasVictoria no booleano', { ...base, seguirTrasVictoria: 1 }],
    ['config null', null],
  ];

  it.each(malas)('%s', (_nombre, mala) => {
    expect(() => motor.crearPartida(mala as unknown as ConfigPartida)).toThrow(Error);
  });

  it('semillas en los extremos 0 y 2^32-1 sí sirven', () => {
    expect(() => motor.crearPartida({ ...base, semilla: 0 })).not.toThrow();
    expect(() => motor.crearPartida({ ...base, semilla: 4294967295 })).not.toThrow();
  });

  it('una banda de altura sin terreno → Error', () => {
    const sinMontana: DatosJuego = structuredClone(datos);
    for (const t of Object.values(sinMontana.terrenos)) if (t.generacion?.banda === 'montana') delete t.generacion;
    expect(() => crearMotor(sinMontana).crearPartida(base)).toThrow(Error);
  });

  it('una unidad inicial que no existe en los datos → Error', () => {
    const conUnidad: DatosJuego = structuredClone(datos);
    conUnidad.pueblos['plantilla']!.unidadesIniciales = ['no-existe'];
    expect(() => crearMotor(conUnidad).crearPartida(base)).toThrow(Error);
  });
});

// =============================================================================
// Etapa 4 (formato 4): los 3 pueblos reales en crearPartida. 100 semillas × 2 tamaños.
// Pequeño: Avelí, Tarqa y Kauri (en un orden que rota con la semilla). Mediano: 5 jugadores con
// pueblos repetidos (Avelí y Tarqa salen 2 veces) para probar nombres y colores alternos.
// docs/contratos.md → "Qué cambia en el estado (formato 4)", "Aparición de ramas de terreno",
// "Barcos" (unidades iniciales naval), "Pueblos repetidos" y "Generación del mapa", paso 6.
// =============================================================================

const TRES = ['aveli', 'tarqa', 'kauri'];
function configReal(semilla: number, tamano: TamanoMapa): ConfigPartida {
  const rot = [...TRES.slice(semilla % 3), ...TRES.slice(0, semilla % 3)]; // rota el orden
  const pueblos = tamano === 'pequeno' ? rot : [...rot, rot[0]!, rot[1]!];
  return { ...config(semilla, tamano), jugadores: pueblos.map((pueblo, k) => ({ pueblo, esHumano: k === 0, personalidad: null })) };
}
const reales: Record<TamanoMapa, EstadoJuego[]> = {
  pequeno: SEMILLAS.map((s) => motor.crearPartida(configReal(s, 'pequeno'))),
  mediano: SEMILLAS.map((s) => motor.crearPartida(configReal(s, 'mediano'))),
};
function revisarReales(tamano: TamanoMapa, revisar: (e: EstadoJuego, problema: (texto: string) => void) => void): string[] {
  const problemas: string[] = [];
  for (const e of reales[tamano]) revisar(e, (texto) => problemas.push(`${tamano} semilla ${e.semilla}: ${texto}`));
  return problemas.slice(0, 30);
}

/** ¿La condición de aparición se cumple con lo visto (niebla ≥ 1) por el jugador? Escrito aparte del motor. */
function condicionVista(e: EstadoJuego, jugador: string, tec: string): boolean {
  const cond = datos.tecnologias[tec]!.apareceCon!;
  const m = origen(e);
  return m.casillas.some((c, i) => {
    if (m.niebla[jugador]![i]! < 1) return false;
    return cond.tipo === 'terreno-visto' ? cond.terrenos.includes(c.terreno) : c.recurso !== null && cond.recursos.includes(c.recurso);
  });
}

describe.each(TAMANOS)('pueblos reales en 100 semillas: %s (formato 6)', (tamano) => {
  const g = datos.reglas.generacion;

  it('formato 6, inspiraciones [], tecnologiaOrigen conocida (tras la inicial) y primera aparecida', () => {
    const p = revisarReales(tamano, (e, problema) => {
      if (e.versionFormato !== 6) problema(`versionFormato ${e.versionFormato}`);
      for (const id of e.ordenJugadores) {
        const j = e.jugadores[id]!;
        const def = datos.pueblos[j.pueblo]!;
        if (JSON.stringify(j.inspiraciones) !== '[]') problema(`${id}: inspiraciones ${JSON.stringify(j.inspiraciones)}`);
        if (JSON.stringify(j.tecnologiasConocidas) !== JSON.stringify([def.tecnologiaInicial, def.tecnologiaOrigen])) problema(`${id}: conocidas ${j.tecnologiasConocidas}`);
        if (j.tecnologiasAparecidas[0] !== def.tecnologiaOrigen) problema(`${id}: la primera aparecida es ${String(j.tecnologiasAparecidas[0])}`);
      }
    });
    expect(p).toEqual([]);
  });

  it('etapa 4c (paso 6): si terrenosOrigen tiene agua (Avelí), el inicio toca agua en radio 1, para poder comprar puerto', () => {
    const p = revisarReales(tamano, (e, problema) => {
      const m = origen(e);
      for (const id of e.ordenJugadores) {
        const j = e.jugadores[id]!;
        const conAgua = (datos.pueblos[j.pueblo]!.terrenosOrigen ?? []).some((t) => datos.terrenos[t]?.esAgua === true);
        if (!conAgua) continue;
        const toca = vecinos(j.inicio.hex).some((h) => {
          const i = indiceDeHex(m, h);
          return i !== null && datos.terrenos[m.casillas[i]!.terreno]!.esAgua;
        });
        if (!toca) problema(`${id} (${j.pueblo}): inicio sin agua vecina`);
      }
    });
    // Que de verdad se revisó a Avelí (100 semillas × 1 o 2 veces por partida).
    expect(reales[tamano].flatMap((e) => Object.values(e.jugadores)).filter((j) => j.pueblo === 'aveli').length).toBeGreaterThanOrEqual(100);
    expect(p).toEqual([]);
  });

  it('aparición al crear: aparecidas = origen + las ramas con la condición vista (niebla ≥ 1), por id alfabético, sin eventos', () => {
    const ramas = Object.values(datos.tecnologias).filter((t) => t.capa === 'terreno').map((t) => t.id).sort();
    const p = revisarReales(tamano, (e, problema) => {
      for (const id of e.ordenJugadores) {
        const j = e.jugadores[id]!;
        const o = datos.pueblos[j.pueblo]!.tecnologiaOrigen!;
        const esperadas = [o, ...ramas.filter((t) => t !== o && condicionVista(e, id, t))];
        if (JSON.stringify(j.tecnologiasAparecidas) !== JSON.stringify(esperadas)) problema(`${id}: aparecidas ${j.tecnologiasAparecidas} (esperaba ${esperadas})`);
      }
      // "Sin eventos": crearPartida no deja nada en la crónica.
      if (e.cronica.hitos.length > 0 || e.cronica.turnos.length > 0) problema('crónica no vacía al crear');
    });
    expect(p).toEqual([]);
  });

  it('regla de origen con los terrenos de cada pueblo (Avelí: costa, que es agua)', () => {
    const p = revisarReales(tamano, (e, problema) => {
      const m = origen(e);
      for (const id of e.ordenJugadores) {
        const terrenos = datos.pueblos[e.jugadores[id]!.pueblo]!.terrenosOrigen;
        const h = e.jugadores[id]!.inicio.hex;
        const n = hexesEnRadio(h, g.radioOrigen)
          .map((x) => indiceDeHex(m, x))
          .filter((i): i is number => i !== null)
          .filter((i) => terrenos.includes(m.casillas[i]!.terreno)).length;
        if (n < g.minimoCasillasOrigen) problema(`${id} (${e.jugadores[id]!.pueblo}): solo ${n} casillas de origen`);
        const c = m.casillas[indiceDeHex(m, h)!]!;
        const banda = terrenoDe(c.terreno).generacion?.banda;
        if (banda !== 'llano' && banda !== 'colina') problema(`${id}: inicio en '${c.terreno}'`);
      }
    });
    expect(p).toEqual([]);
  });

  it('barcos iniciales (canoa de Avelí): en la primera agua libre de hexesEnRadio(inicio, max(ancho, alto)); los de tierra en tierra', () => {
    const p = revisarReales(tamano, (e, problema) => {
      const m = origen(e);
      const ocupadas = new Set<number>();
      for (const id of e.ordenJugadores) {
        const def = datos.pueblos[e.jugadores[id]!.pueblo]!;
        const suyas = Object.values(e.unidades).filter((u) => u.dueno === id).sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
        if (JSON.stringify(suyas.map((u) => u.tipo)) !== JSON.stringify(def.unidadesIniciales)) problema(`${id}: unidades ${suyas.map((u) => u.tipo)}`);
        for (const u of suyas) {
          const i = indiceDeHex(m, u.posicion)!;
          const agua = terrenoDe(m.casillas[i]!.terreno).esAgua;
          const naval = datos.unidades[u.tipo]!.clase === 'naval';
          if (naval !== agua) problema(`${u.id} (${u.tipo}) en '${m.casillas[i]!.terreno}'`);
          if (naval) {
            const esperado = hexesEnRadio(e.jugadores[id]!.inicio.hex, Math.max(m.ancho, m.alto)).find((h) => {
              const k = indiceDeHex(m, h);
              return k !== null && terrenoDe(m.casillas[k]!.terreno).esAgua && terrenoDe(m.casillas[k]!.terreno).transitable && !ocupadas.has(k);
            });
            if (esperado === undefined || indiceDeHex(m, esperado) !== i) problema(`${u.id}: barco en ${i}, esperaba ${esperado === undefined ? 'ninguna' : indiceDeHex(m, esperado)}`);
            if (u.movimientosRestantes !== movimientoMaximoEsperado(e, id, u.tipo)) problema(`${u.id}: movimiento ${u.movimientosRestantes}`);
          }
          ocupadas.add(i);
        }
      }
    });
    expect(p).toEqual([]);
  });

  it('pueblos repetidos: vez k → nombresAlternos[k−1] y coloresAlternos[k−1]; nombres y colores únicos', () => {
    const p = revisarReales(tamano, (e, problema) => {
      const veces: Record<string, number> = {};
      for (const id of e.ordenJugadores) {
        const j = e.jugadores[id]!;
        const def = datos.pueblos[j.pueblo]!;
        const k = veces[j.pueblo] ?? 0;
        veces[j.pueblo] = k + 1;
        const nombre = k === 0 ? def.nombre : def.nombresAlternos![k - 1]!;
        const color = k === 0 ? def.color : def.coloresAlternos![k - 1]!;
        if (j.nombre !== nombre || j.color !== color) problema(`${id}: ${j.nombre} ${j.color}, esperaba ${nombre} ${color}`);
      }
      const nombres = e.ordenJugadores.map((id) => e.jugadores[id]!.nombre);
      const colores = e.ordenJugadores.map((id) => e.jugadores[id]!.color);
      if (new Set(nombres).size !== nombres.length || new Set(colores).size !== colores.length) problema(`repetidos: ${nombres} ${colores}`);
      if (tamano === 'mediano' && Object.values(veces).every((n) => n < 2)) problema('mediano sin pueblos repetidos (la prueba no probaría nada)');
    });
    expect(p).toEqual([]);
  });

  it('misma semilla = mismo estado; JSON ida y vuelta (10 semillas)', () => {
    for (const s of SEMILLAS.slice(0, 10)) {
      const e = motor.crearPartida(configReal(s, tamano));
      expect(e).toEqual(reales[tamano][s]);
      expect(JSON.parse(JSON.stringify(e))).toEqual(e);
    }
  });
});

describe('pueblos repetidos sin alternos en los datos (resguardo del motor)', () => {
  it('"Tarqa II", "Tarqa III"…; color "#rrggbb" variado, distinto del original y entre sí, siempre el mismo', () => {
    const sin: DatosJuego = structuredClone(datos);
    delete sin.pueblos['tarqa']!.nombresAlternos;
    delete sin.pueblos['tarqa']!.coloresAlternos;
    const m2 = crearMotor(sin);
    const cfg = { ...config(4, 'mediano'), jugadores: Array.from({ length: 4 }, (_, k) => ({ pueblo: 'tarqa', esHumano: k === 0, personalidad: null })) };
    const e = m2.crearPartida(cfg);
    const js = e.ordenJugadores.map((id) => e.jugadores[id]!);
    expect(js.map((j) => j.nombre)).toEqual(['Tarqa', 'Tarqa II', 'Tarqa III', 'Tarqa IV']);
    expect(js[0]!.color).toBe(datos.pueblos['tarqa']!.color);
    for (const j of js) expect(j.color).toMatch(/^#[0-9a-f]{6}$/);
    expect(new Set(js.map((j) => j.color)).size).toBe(4);
    expect(m2.crearPartida(cfg)).toEqual(e); // determinista (sin rng)
  });

  it('una tecnologiaOrigen que no es de capa terreno (dato mal hecho) queda solo conocida', () => {
    const mal: DatosJuego = structuredClone(datos);
    mal.pueblos['tarqa']!.tecnologiaOrigen = 'surcos-y-semillas';
    const e = crearMotor(mal).crearPartida({ ...config(2, 'pequeno'), jugadores: [{ pueblo: 'tarqa', esHumano: true, personalidad: null }] });
    const j = e.jugadores['j0']!;
    expect(j.tecnologiasConocidas).toEqual(['fogon-comun', 'surcos-y-semillas']);
    expect(j.tecnologiasAparecidas).not.toContain('surcos-y-semillas');
  });
});
