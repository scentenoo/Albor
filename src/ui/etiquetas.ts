// Letreros con el nombre y la población de las ciudades visibles, encima de cada una.
// Son pocos, así que se mueven con transform después de cada dibujo (no recalculan el diseño).
// No reciben toques: el dedo pasa al mapa (tocar la ciudad abre su tarjeta).
import type { Camera, Vector3 } from 'three';
import { el } from './dom.ts';

export interface Letrero {
  indice: number;
  texto: string;
  propio: boolean;
}

export interface Etiquetas {
  poner(letreros: readonly Letrero[]): void;
  /** punto(indice) = posición 3D encima de la casilla. */
  colocar(camara: Camera, ancho: number, alto: number, punto: (indice: number) => Vector3): void;
}

export function crearEtiquetas(raiz: HTMLElement): Etiquetas {
  const capa = el('div', 'etiquetas');
  raiz.append(capa);
  let actuales: { l: Letrero; nodo: HTMLElement }[] = [];

  return {
    poner(letreros) {
      capa.replaceChildren();
      actuales = letreros.map((l) => {
        const nodo = el('div', `etiqueta${l.propio ? ' etiqueta-propia' : ''}`, l.texto);
        capa.append(nodo);
        return { l, nodo };
      });
    },
    colocar(camara, ancho, alto, punto) {
      for (const { l, nodo } of actuales) {
        const p = punto(l.indice).project(camara); // a coordenadas -1..1
        const fuera = p.z > 1 || p.x < -1.2 || p.x > 1.2 || p.y < -1.2 || p.y > 1.2;
        nodo.hidden = fuera;
        if (fuera) continue;
        const x = ((p.x + 1) / 2) * ancho;
        const y = ((1 - p.y) / 2) * alto;
        nodo.style.transform = `translate(-50%, -100%) translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      }
    },
  };
}
