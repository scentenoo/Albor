// Aparición de ramas de terreno e inspiración (docs/contratos.md → "Aparición de ramas de terreno" e
// "Inspiración"). Se revisa en crearPartida (sin eventos) y después de cada acción aceptada, justo
// después de recalcular la niebla. MODIFICA la copia del estado que recibe.
import { evento } from './comun.ts';
import { casillasConRecurso, tecnologiasDelArbol } from './investigacion.ts';
import { clavesAlfabeticas, lugar, type Datos } from './util.ts';
import type { CondicionAparicion, EstadoJuego, Evento, IdJugador, Lugar, SoloLectura } from './types.ts';

/**
 * Primera casilla (mundos por id alfabético, luego índice) que cumple `cumple`; null si ninguna.
 * `cumple` recibe la casilla y su índice.
 */
function primeraCasilla(
  estado: EstadoJuego,
  cumple: (mundo: string, i: number) => boolean,
): Lugar | null {
  for (const mundoId of clavesAlfabeticas(estado.mundos)) {
    const m = estado.mundos[mundoId]!;
    for (let i = 0; i < m.casillas.length; i++) if (cumple(mundoId, i)) return lugar(mundoId, m.casillas[i]!.hex);
  }
  return null;
}

/** Casilla vista (niebla ≥ 1) de menor índice que cumple la condición, o null. */
function lugarAparicion(estado: EstadoJuego, jugador: IdJugador, cond: SoloLectura<CondicionAparicion>): Lugar | null {
  return primeraCasilla(estado, (mundoId, i) => {
    const m = estado.mundos[mundoId]!;
    const niebla = m.niebla[jugador];
    if (niebla === undefined || (niebla[i] ?? 0) < 1) return false;
    const cas = m.casillas[i]!;
    if (cond.tipo === 'terreno-visto') return cond.terrenos.includes(cas.terreno);
    return cas.recurso !== null && cond.recursos.includes(cas.recurso);
  });
}

/**
 * Para cada jugador no eliminado (en ordenJugadores): primero aparición (ramas de terreno por id
 * alfabético) y luego inspiración (tecnologías de su árbol por id alfabético). Con `eventos` null
 * (crearPartida) no emite nada; si no, agrega los eventos AL FINAL de la lista.
 */
export function revisarAparicionEInspiracion(datos: Datos, estado: EstadoJuego, eventos: Evento[] | null): void {
  const terreno = clavesAlfabeticas(datos.tecnologias).filter((id) => datos.tecnologias[id]!.capa === 'terreno');
  for (const x of estado.ordenJugadores) {
    const j = estado.jugadores[x]!;
    if (j.eliminado) continue;

    // Aparición: no mira requisitos (una rama puede aparecer bloqueada).
    for (const id of terreno) {
      if (j.tecnologiasAparecidas.includes(id)) continue;
      const cond = datos.tecnologias[id]!.apareceCon;
      if (cond === undefined) continue;
      const donde = lugarAparicion(estado, x, cond);
      if (donde === null) continue;
      j.tecnologiasAparecidas.push(id);
      if (eventos !== null) eventos.push(evento(estado, x, donde, { tipo: 'tecnologia-aparecida', tecnologia: id }));
    }

    // Inspiración: controla el recurso de una tecnología de SU árbol que no conoce. Permanente.
    const arbol = [...tecnologiasDelArbol(datos, j)].sort();
    for (const id of arbol) {
      const t = datos.tecnologias[id]!;
      if (t.inspiracion === undefined || j.tecnologiasConocidas.includes(id) || j.inspiraciones.includes(id)) continue;
      const recurso = t.inspiracion;
      if (casillasConRecurso(estado, x, recurso) < 1) continue;
      j.inspiraciones.push(id);
      if (eventos !== null) {
        const donde = primeraCasilla(estado, (mundoId, i) => {
          const cas = estado.mundos[mundoId]!.casillas[i]!;
          return cas.dueno === x && cas.recurso === recurso;
        });
        eventos.push(evento(estado, x, donde, { tipo: 'inspiracion', tecnologia: id, recurso }));
      }
    }
  }
}
