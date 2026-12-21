// Investigación: qué ve y qué puede investigar cada jugador, costo real con inspiración y era.
// Cumple `ApiInvestigacion` de types.ts (docs/contratos.md → "Investigación y pueblos").
// Funciones puras de SOLO LECTURA: las usa el motor (investigar, cierre del turno, consejero) y la
// UI (pantalla del árbol). Así lo que muestra la pantalla es exactamente lo que el motor hará.
// Solo importa util.ts para que la UI y el render puedan importarlo sin arrastrar reglas.
import { clavesAlfabeticas, redondear, tiene, type Datos, type Estado } from './util.ts';
import type {
  CapaTecnologia,
  DefTecnologia,
  Era,
  EstadoTecnologia,
  IdJugador,
  IdRecurso,
  IdTecnologia,
  InfoTecnologia,
  Jugador,
  SoloLectura,
} from './types.ts';

type JugadorL = SoloLectura<Jugador>;
type TecL = SoloLectura<DefTecnologia>;

/** Orden de las capas en el árbol (contrato): tronco, propia, terreno. */
const ORDEN_CAPA: Record<CapaTecnologia, number> = { tronco: 0, propia: 1, terreno: 2 };

/** DefEra.orden de una era (99 si falta en los datos, así queda al final sin romper nada). */
function ordenEra(datos: Datos, era: Era): number {
  return datos.eras.find((e) => e.id === era)?.orden ?? 99;
}

/** ¿Está la tecnología en el árbol de este jugador? (tronco + propias de su pueblo + terreno aparecidas) */
export function estaEnSuArbol(t: TecL, jugador: JugadorL): boolean {
  if (t.capa === 'tronco') return true;
  if (t.capa === 'propia') return t.pueblo === jugador.pueblo;
  return jugador.tecnologiasAparecidas.includes(t.id);
}

export function tecnologiasDelArbol(datos: Datos, jugador: JugadorL): IdTecnologia[] {
  const ids = clavesAlfabeticas(datos.tecnologias).filter((id) => estaEnSuArbol(datos.tecnologias[id]!, jugador));
  // sort es estable: los ids ya vienen en orden alfabético, así que el desempate final es el id.
  return ids.sort((a, b) => {
    const ta = datos.tecnologias[a]!;
    const tb = datos.tecnologias[b]!;
    return ordenEra(datos, ta.era) - ordenEra(datos, tb.era) || ORDEN_CAPA[ta.capa] - ORDEN_CAPA[tb.capa];
  });
}

export function ramasOcultas(datos: Datos, jugador: JugadorL): number {
  let n = 0;
  for (const id of clavesAlfabeticas(datos.tecnologias)) {
    if (datos.tecnologias[id]!.capa === 'terreno' && !jugador.tecnologiasAparecidas.includes(id)) n++;
  }
  return n;
}

export function casillasConRecurso(estado: Estado, jugador: IdJugador, recurso: IdRecurso): number {
  let n = 0;
  for (const mundoId of Object.keys(estado.mundos)) {
    for (const c of estado.mundos[mundoId]!.casillas) if (c.dueno === jugador && c.recurso === recurso) n++;
  }
  return n;
}

/** Porcentaje entero de la inspiración: redondear(descuentoInspiracion × 100) (0.3 → 30). */
export function porcentajeInspiracion(datos: Datos): number {
  return redondear(datos.reglas.descuentoInspiracion * 100);
}

export function costoInvestigacion(datos: Datos, jugador: JugadorL, tecnologia: IdTecnologia): number {
  if (!tiene(datos.tecnologias, tecnologia)) throw new Error(`La tecnología '${String(tecnologia)}' no existe.`);
  const costo = datos.tecnologias[tecnologia]!.costo;
  if (!jugador.inspiraciones.includes(tecnologia)) return costo;
  // Con enteros (contrato): 45 × 70 / 100 = 31,5 exacto → 32; en cambio 45 × 0.7 da 31,4999…
  return redondear((costo * (100 - porcentajeInspiracion(datos))) / 100);
}

function nombreTec(datos: Datos, id: IdTecnologia): string {
  return tiene(datos.tecnologias, id) ? datos.tecnologias[id]!.nombre : id;
}

export function infoTecnologia(datos: Datos, estado: Estado, jugador: IdJugador, tecnologia: IdTecnologia): InfoTecnologia {
  if (!tiene(estado.jugadores, jugador)) throw new Error(`El jugador '${String(jugador)}' no existe.`);
  if (!tiene(datos.tecnologias, tecnologia)) throw new Error(`La tecnología '${String(tecnologia)}' no existe.`);
  const j = estado.jugadores[jugador]!;
  const t = datos.tecnologias[tecnologia]!;
  const faltanRequisitos = t.requisitos.filter((r) => !j.tecnologiasConocidas.includes(r));
  const faltaRecurso =
    t.requiereRecurso !== undefined && casillasConRecurso(estado, jugador, t.requiereRecurso) < 1 ? t.requiereRecurso : null;

  // Los 7 pasos de `investigar`, en orden: el primero que falla da el estado y el motivo.
  // (El paso 1, "no existe", ya lanzó Error arriba.)
  let estadoTec: EstadoTecnologia = 'investigable';
  let motivo: string | null = null;
  if (j.tecnologiasConocidas.includes(t.id)) {
    estadoTec = 'conocida';
    motivo = `Ya conoces ${t.nombre}.`;
  } else if (j.investigacionActual === t.id) {
    estadoTec = 'en-curso';
    motivo = `Ya estás investigando ${t.nombre}.`;
  } else if (t.capa === 'propia' && t.pueblo !== j.pueblo) {
    estadoTec = 'ajena';
    motivo = `${t.nombre} es del árbol de otro pueblo.`;
  } else if (t.capa === 'terreno' && !j.tecnologiasAparecidas.includes(t.id)) {
    estadoTec = 'oculta';
    motivo = 'Esa rama todavía no apareció: explora para encontrarla.';
  } else if (faltanRequisitos.length > 0) {
    estadoTec = 'bloqueada';
    motivo = `Antes hace falta ${nombreTec(datos, faltanRequisitos[0]!)}.`;
  } else if (faltaRecurso !== null) {
    estadoTec = 'bloqueada';
    const nombre = tiene(datos.recursos, faltaRecurso) ? datos.recursos[faltaRecurso]!.nombre : faltaRecurso;
    motivo = `Hace falta controlar ${nombre}.`;
  }
  return {
    tecnologia: t.id,
    estado: estadoTec,
    costoBase: t.costo,
    costo: costoInvestigacion(datos, j, t.id),
    inspirada: j.inspiraciones.includes(t.id),
    faltanRequisitos,
    faltaRecurso,
    motivo,
  };
}

export function eraDeJugador(datos: Datos, jugador: JugadorL): Era {
  let era: Era = 'aldeas';
  let mejor = -Infinity;
  for (const id of jugador.tecnologiasConocidas) {
    if (!tiene(datos.tecnologias, id)) continue;
    const e = datos.tecnologias[id]!.era;
    const o = ordenEra(datos, e);
    if (o > mejor) {
      mejor = o;
      era = e;
    }
  }
  return era;
}
