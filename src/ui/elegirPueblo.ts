// Pantalla de inicio (P4-7): tres tarjetas grandes, una por pueblo, con su color, emblema, ventaja
// y cumbre. Tocar una pasa al segundo paso (etapa 5, P5-1/P5-2): tamaño del mapa, cuántos rivales y
// dificultad, con botones grandes y "Empezar". `?pueblo=tarqa|aveli|kauri` salta las dos.
// Los pueblos de prueba (soloPruebas, como "plantilla") no aparecen.
import type { DatosJuego, DefPueblo, Dificultad, SoloLectura, TamanoMapa, ViaVictoria } from '../engine/types.ts';
import { el } from './dom.ts';
import { emblemaSvg } from './emblema.ts';
import { pueblosElegibles, rangoRivales, type Eleccion } from './partida.ts';
import { nombreUnidad } from './textos.ts';

/** A qué victoria empuja la cumbre, dicho para el jugador (Record: si la unión crece, tsc avisa). */
export const TEXTO_VIA: Record<ViaVictoria, string> = {
  dominio: 'empuja a la victoria por dominio',
  ciencia: 'empuja a la victoria por ciencia',
  puntuacion: 'suma puntos',
  economia: 'empuja a la economía',
  cultura: 'empuja a la cultura',
  diplomacia: 'empuja a la diplomacia',
};

export interface PantallaElegirPueblo {
  /**
   * Muestra las tarjetas; al tocar una pasa a rivales y dificultad, y con "Empezar" se cierra y
   * llama a `alElegir`. `inicial` = lo que viene marcado (de la dirección o de la partida anterior).
   */
  mostrar(alElegir: (eleccion: Eleccion) => void, inicial: Omit<Eleccion, 'pueblo'>, extra?: readonly Node[]): void;
  abierta(): boolean;
}

const TEXTO_DIFICULTAD: Record<Dificultad, { nombre: string; detalle: string }> = {
  facil: { nombre: 'Fácil', detalle: 'se equivocan a menudo' },
  normal: { nombre: 'Normal', detalle: 'frenan al que va ganando' },
  dificil: { nombre: 'Difícil', detalle: 'juegan su mejor jugada y se unen contra el líder' },
};
const TEXTO_TAMANO: Record<TamanoMapa, { nombre: string; detalle: (d: SoloLectura<DatosJuego>) => string }> = {
  pequeno: { nombre: 'Pequeño', detalle: (d) => `${d.reglasPorTamano.pequeno.ancho}×${d.reglasPorTamano.pequeno.alto} · ${d.reglasPorTamano.pequeno.limiteTurnos} turnos` },
  mediano: { nombre: 'Mediano', detalle: (d) => `${d.reglasPorTamano.mediano.ancho}×${d.reglasPorTamano.mediano.alto} · ${d.reglasPorTamano.mediano.limiteTurnos} turnos` },
};

/** Fila de botones grandes donde uno queda marcado (como un grupo de radio). */
function opciones<T extends string | number>(
  titulo: string,
  valores: readonly T[],
  actual: T,
  texto: (v: T) => { nombre: string; detalle?: string },
  alCambiar: (v: T) => void,
): HTMLElement {
  const grupo = el('div', 'opciones');
  grupo.append(el('div', 'opciones-titulo', titulo));
  const fila = el('div', 'opciones-fila');
  fila.setAttribute('role', 'radiogroup');
  for (const v of valores) {
    const t = texto(v);
    const b = el('button', `opcion${v === actual ? ' opcion-elegida' : ''}`);
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', v === actual ? 'true' : 'false');
    b.append(el('span', 'opcion-nombre', t.nombre));
    if (t.detalle !== undefined) b.append(el('span', 'opcion-detalle', t.detalle));
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      alCambiar(v);
    });
    fila.append(b);
  }
  grupo.append(fila);
  return grupo;
}

function tarjetaPueblo(datos: SoloLectura<DatosJuego>, p: SoloLectura<DefPueblo>, alTocar: () => void): HTMLButtonElement {
  const b = el('button', 'pueblo');
  b.type = 'button';
  // Variable CSS con el color del pueblo: la usan el borde, la franja y el botón (ver estilos.css).
  b.style.setProperty('--color-pueblo', p.color);
  const cabeza = el('div', 'pueblo-cabeza');
  const bioma = p.terrenosOrigen.map((t) => datos.terrenos[t]?.nombre ?? t).join(', ');
  const titulo = el('div', 'pueblo-titulo');
  titulo.append(el('div', 'pueblo-nombre', p.nombre), el('div', 'pueblo-bioma', bioma));
  cabeza.append(emblemaSvg(p.aspecto.emblema, p.color, 'emblema emblema-grande'), titulo);

  const cumbre = datos.tecnologias[p.cumbre];
  const via = cumbre?.empujaVictoria !== undefined ? ` (${TEXTO_VIA[cumbre.empujaVictoria]})` : '';
  const unicas = p.unidadesUnicas.map((u) => nombreUnidad(datos, u)).join(', ');

  const cuerpo = el('div', 'pueblo-cuerpo');
  const ventaja = el('div', 'pueblo-dato');
  ventaja.append(el('b', '', 'Ventaja: '), document.createTextNode(p.ventaja.descripcion));
  const cumbreDato = el('div', 'pueblo-dato pueblo-cumbre');
  cumbreDato.append(el('b', '', 'Cumbre: '), document.createTextNode(`${cumbre?.nombre ?? p.cumbre}${via}`));
  cuerpo.append(ventaja, cumbreDato);
  if (unicas !== '') {
    const u = el('div', 'pueblo-dato pueblo-unicas');
    u.append(el('b', '', 'Unidades propias: '), document.createTextNode(unicas));
    cuerpo.append(u);
  }
  b.append(cabeza, cuerpo, el('span', 'pueblo-jugar', `Jugar con ${p.nombre}`));
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    alTocar();
  });
  return b;
}

export function crearPantallaElegirPueblo(raiz: HTMLElement, datos: SoloLectura<DatosJuego>): PantallaElegirPueblo {
  const fondo = el('div', 'pantalla pantalla-pueblos');
  fondo.hidden = true;
  fondo.setAttribute('role', 'dialog');
  const hoja = el('div', 'pantalla-hoja pueblos-hoja');
  fondo.append(hoja);
  raiz.append(fondo);

  /** Segundo paso: tamaño, rivales y dificultad para el pueblo elegido. */
  function pasoRivales(p: SoloLectura<DefPueblo>, elegido: Omit<Eleccion, 'pueblo'>, alElegir: (e: Eleccion) => void, volver: () => void): void {
    const { min, max } = rangoRivales(elegido.tamano);
    const rivales = Math.min(max, Math.max(min, elegido.rivales));
    const redibujar = (cambio: Partial<Omit<Eleccion, 'pueblo'>>): void => {
      const nuevo = { ...elegido, rivales, ...cambio };
      // Al cambiar de tamaño, el número de rivales vuelve al máximo de ese tamaño (P5-1).
      if (cambio.tamano !== undefined && cambio.tamano !== elegido.tamano) nuevo.rivales = rangoRivales(cambio.tamano).max;
      pasoRivales(p, nuevo, alElegir, volver);
    };
    const cabeza = el('div', 'rivales-cabeza');
    cabeza.style.setProperty('--color-pueblo', p.color);
    cabeza.append(emblemaSvg(p.aspecto.emblema, p.color, 'emblema emblema-grande'), el('div', 'pueblo-nombre', p.nombre));
    const cuantos: number[] = [];
    for (let n = min; n <= max; n++) cuantos.push(n);
    const empezar = el('button', 'boton boton-principal rivales-empezar');
    empezar.type = 'button';
    empezar.append(el('span', 'boton-texto', 'Empezar'));
    empezar.addEventListener('click', (e) => {
      e.stopPropagation();
      fondo.hidden = true;
      alElegir({ pueblo: p.id, tamano: elegido.tamano, rivales, dificultad: elegido.dificultad });
    });
    const atras = el('button', 'boton rivales-volver');
    atras.type = 'button';
    atras.append(el('span', 'boton-texto', 'Otro pueblo'));
    atras.addEventListener('click', (e) => {
      e.stopPropagation();
      volver();
    });
    const botones = el('div', 'botones-fila');
    botones.append(atras, empezar);
    hoja.replaceChildren(
      cabeza,
      el('div', 'pueblos-sub', 'Antes de empezar: ¿contra cuántos y qué tan fuertes?'),
      opciones('Mapa', ['pequeno', 'mediano'] as const, elegido.tamano, (t) => ({ nombre: TEXTO_TAMANO[t].nombre, detalle: TEXTO_TAMANO[t].detalle(datos) }), (t) =>
        redibujar({ tamano: t }),
      ),
      opciones('Rivales', cuantos, rivales, (n) => ({ nombre: String(n), detalle: n === 1 ? 'rival' : 'rivales' }), (n) => redibujar({ rivales: n })),
      opciones('Dificultad', ['facil', 'normal', 'dificil'] as const, elegido.dificultad, (d) => TEXTO_DIFICULTAD[d], (d) => redibujar({ dificultad: d })),
      el('div', 'pantalla-nota', 'Los rivales salen sorteados entre los pueblos. Su carácter lo descubres al conocerlos.'),
      botones,
    );
    hoja.scrollTop = 0;
  }

  /** `extra`: nodos entre el subtítulo y las tarjetas (etapa 6: "Ver la crónica de la última partida"). */
  function mostrar(alElegir: (e: Eleccion) => void, inicial: Omit<Eleccion, 'pueblo'>, extra: readonly Node[] = []): void {
    const lista = el('div', 'pueblos-lista');
    const volver = (): void => mostrar(alElegir, inicial, extra);
    for (const p of pueblosElegibles()) {
      lista.append(tarjetaPueblo(datos, p, () => pasoRivales(p, inicial, alElegir, volver)));
    }
    hoja.replaceChildren(
      el('h1', 'pueblos-titulo', 'Albor'),
      el('div', 'pueblos-sub', 'Elige tu pueblo: cada uno tiene su propio árbol y su cumbre.'),
      ...extra,
      lista,
    );
    fondo.hidden = false;
    hoja.scrollTop = 0;
  }

  return {
    mostrar,
    abierta: () => !fondo.hidden,
  };
}
