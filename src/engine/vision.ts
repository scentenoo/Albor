// Visión y recálculo de la niebla (docs/contratos.md → "Niebla (desde la etapa 3)").
// Va aparte de niebla.ts para que el render siga importando solo lo liviano (niebla.ts).
import { hexesEnRadio, indiceDeHex } from './hex.ts';
import { efectosDeJugador } from './rendimiento.ts';
import { idsOrdenados, tiene, type Datos, type Estado } from './util.ts';
import type { EstadoJuego, IdJugador, IdMundo, SoloLectura, Unidad } from './types.ts';

/** Radio que ve la unidad: visión del tipo + vistaExtra del terreno donde está + 'vision-extra' del dueño. */
export function radioVisionUnidad(datos: Datos, estado: Estado, u: SoloLectura<Unidad>): number {
  const def = tiene(datos.unidades, u.tipo) ? datos.unidades[u.tipo]! : null;
  let radio = def?.vision ?? 0;
  const m = estado.mundos[u.mundo];
  const i = m === undefined ? null : indiceDeHex(m, u.posicion);
  if (m !== undefined && i !== null) {
    const terreno = m.casillas[i]!.terreno;
    if (tiene(datos.terrenos, terreno)) radio += datos.terrenos[terreno]!.vistaExtra ?? 0;
    if (tiene(estado.jugadores, u.dueno)) {
      for (const e of efectosDeJugador(datos, estado.jugadores[u.dueno]!)) {
        if (e.tipo === 'vision-extra' && e.terrenos.includes(terreno)) radio += e.extra;
      }
    }
  }
  return Math.max(0, radio);
}

/** Índices de casillas que `jugador` ve ahora en `mundo` (marcados en un array de sí/no). */
export function casillasVisibles(datos: Datos, estado: Estado, jugador: IdJugador, mundo: IdMundo): boolean[] {
  const m = estado.mundos[mundo]!;
  const visible = new Array<boolean>(m.casillas.length).fill(false);
  const marcar = (centro: { q: number; r: number }, radio: number): void => {
    for (const h of hexesEnRadio(centro, radio)) {
      const i = indiceDeHex(m, h);
      if (i !== null) visible[i] = true;
    }
  };
  for (const id of idsOrdenados(estado.unidades)) {
    const u = estado.unidades[id]!;
    if (u.dueno === jugador && u.mundo === mundo) marcar(u.posicion, radioVisionUnidad(datos, estado, u));
  }
  for (const id of idsOrdenados(estado.ciudades)) {
    const c = estado.ciudades[id]!;
    if (c.dueno === jugador && c.mundo === mundo) marcar(c.posicion, c.radioTerritorio + datos.reglas.visionCiudad);
  }
  return visible;
}

/**
 * Recalcula la niebla de todos los jugadores no eliminados, en todos los mundos (MODIFICA la copia):
 * visible → 2; lo que era 2 y ya no se ve → 1; lo nunca visto sigue en 0.
 */
export function recalcularNiebla(datos: Datos, estado: EstadoJuego): void {
  for (const mundoId of Object.keys(estado.mundos).sort()) {
    const m = estado.mundos[mundoId]!;
    for (const jugador of estado.ordenJugadores) {
      if (estado.jugadores[jugador]!.eliminado) continue;
      const niebla = m.niebla[jugador];
      if (niebla === undefined) continue;
      const visible = casillasVisibles(datos, estado, jugador, mundoId);
      for (let i = 0; i < niebla.length; i++) {
        if (visible[i]) niebla[i] = 2;
        else if (niebla[i] === 2) niebla[i] = 1;
      }
    }
  }
}

/** Solo suma lo que ve ahora (sin bajar nada a 1): para crearPartida (niebla inicial + unidades). */
export function sumarVision(datos: Datos, estado: EstadoJuego): void {
  for (const mundoId of Object.keys(estado.mundos).sort()) {
    const m = estado.mundos[mundoId]!;
    for (const jugador of estado.ordenJugadores) {
      const niebla = m.niebla[jugador];
      if (niebla === undefined) continue;
      const visible = casillasVisibles(datos, estado, jugador, mundoId);
      for (let i = 0; i < niebla.length; i++) if (visible[i]) niebla[i] = 2;
    }
  }
}
