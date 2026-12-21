// Niebla de guerra. Cumple `ApiNiebla` de types.ts.
// Valores: 0 = nunca visto, 1 = visto antes, 2 = visible ahora (mismo índice que Mundo.casillas).
import { hexesEnRadio, indiceDeHex } from './hex.ts';
import type { DimensionesMapa, EstadoJuego, EstadoNiebla, Hex, IdJugador, Lugar, SoloLectura } from './types.ts';

export function nieblaInicial(dim: DimensionesMapa, inicio: Hex, radio: number): EstadoNiebla[] {
  // `new Array(n).fill(0)` ≈ `[0] * n` en Python. El tipo dice que solo caben 0, 1 o 2.
  const niebla: EstadoNiebla[] = new Array<EstadoNiebla>(dim.ancho * dim.alto).fill(0);
  for (const h of hexesEnRadio(inicio, radio)) {
    const i = indiceDeHex(dim, h);
    if (i !== null) niebla[i] = 2;
  }
  return niebla;
}

export function nivelNiebla(estado: SoloLectura<EstadoJuego>, jugador: IdJugador, lugar: Lugar): EstadoNiebla {
  // Object.hasOwn evita que un id raro como "constructor" encuentre cosas heredadas del objeto.
  if (!Object.hasOwn(estado.mundos, lugar.mundo)) return 0;
  const mundo = estado.mundos[lugar.mundo];
  if (mundo === undefined || !Object.hasOwn(mundo.niebla, jugador)) return 0;
  const i = indiceDeHex(mundo, lugar.hex);
  if (i === null) return 0;
  return mundo.niebla[jugador]?.[i] ?? 0;
}
