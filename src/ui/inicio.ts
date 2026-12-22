// Menú de inicio con la partida guardada (etapa 6; docs/contratos.md → "Menú de inicio: Seguir").
// Según lo que haya en la ranura (src/ui/guardado.ts):
// - nada → directo a las 3 tarjetas de pueblo;
// - partida en curso → tarjeta grande "Seguir partida" (emblema, pueblo, "Turno t de L", tamaño) y
//   abajo "Nueva partida" (pregunta antes: la guardada se reemplaza al empezar otra);
// - partida rechazada → el motivo del contrato y "Nueva partida" (también pregunta; la ranura no se
//   borra sola, por si una versión nueva la vuelve a abrir);
// - partida terminada → las 3 tarjetas con un botón chico "Ver la crónica de la última partida".
// Mirar la crónica guardada no cambia nada.
import type { EstadoJuego, Motor, SoloLectura } from '../engine/types.ts';
import { jugadorPantalla } from '../render/jugadorPantalla.ts';
import { boton, el } from './dom.ts';
import { emblemaSvg } from './emblema.ts';
import { crearPantallaFin } from './fin.ts';
import type { PartidaGuardada } from './guardado.ts';

export interface DestinoInicio {
  /** Seguir la partida guardada (ya revisada por cargarPartida). */
  seguir(estado: SoloLectura<EstadoJuego>, aviso: string | null): void;
  /** Mostrar las tarjetas de pueblo (con nodos extra arriba, opcional) para una partida nueva. */
  nueva(extra?: readonly Node[]): void;
}

const NOMBRE_TAMANO: Record<string, string> = { pequeno: 'Mapa pequeño', mediano: 'Mapa mediano' };

export function mostrarInicio(raiz: HTMLElement, motor: Motor, guardada: PartidaGuardada, destino: DestinoInicio): void {
  if (guardada.tipo === 'ninguna') return destino.nueva();
  if (guardada.tipo === 'terminada') return destino.nueva(extraCronica(raiz, motor, guardada.estado, guardada.aviso));

  const fondo = el('div', 'pantalla pantalla-pueblos pantalla-inicio');
  fondo.setAttribute('role', 'dialog');
  const hoja = el('div', 'pantalla-hoja inicio-hoja');
  fondo.append(hoja);
  raiz.append(fondo);
  const cerrar = (): void => fondo.remove();

  const cuerpo: Node[] = [el('h1', 'pueblos-titulo', 'Albor')];
  if (guardada.tipo === 'seguir') {
    cuerpo.push(tarjetaSeguir(motor, guardada.estado, () => {
      cerrar();
      destino.seguir(guardada.estado, guardada.aviso);
    }));
  } else {
    // Rechazada: el texto exacto del contrato (dañada, otra versión o contenido que ya no está).
    cuerpo.push(el('div', 'pantalla-aviso inicio-rechazo', guardada.motivo));
  }
  cuerpo.push(botonNueva(guardada.tipo === 'seguir', () => {
    cerrar();
    destino.nueva();
  }));
  hoja.replaceChildren(...cuerpo);
}

/** La tarjeta grande: toda ella es el botón (más fácil de acertar con el dedo). */
function tarjetaSeguir(motor: Motor, estado: SoloLectura<EstadoJuego>, alTocar: () => void): HTMLButtonElement {
  const j = jugadorPantalla(estado);
  const p = motor.datos.pueblos[j.pueblo];
  const b = el('button', 'pueblo inicio-seguir');
  b.type = 'button';
  b.style.setProperty('--color-pueblo', j.color);
  const cabeza = el('div', 'pueblo-cabeza');
  const titulo = el('div', 'pueblo-titulo');
  titulo.append(el('div', 'pueblo-nombre', j.nombre), el('div', 'pueblo-bioma', `Turno ${estado.turno} de ${estado.limiteTurnos} · ${NOMBRE_TAMANO[estado.tamano] ?? estado.tamano}`));
  cabeza.append(emblemaSvg(p?.aspecto.emblema, j.color, 'emblema emblema-grande'), titulo);
  b.append(cabeza, el('span', 'pueblo-jugar', 'Seguir partida'));
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    alTocar();
  });
  return b;
}

/**
 * "Nueva partida" pregunta antes si hay algo guardado: al empezar otra, la ranura se pisa.
 * (El primer toque cambia el botón por la pregunta; nada se borra todavía.)
 */
function botonNueva(enCurso: boolean, alConfirmar: () => void): HTMLElement {
  const caja = el('div', 'inicio-nueva');
  const pregunta = (): void => {
    const texto = enCurso
      ? 'Si empiezas otra, la partida guardada se reemplaza cuando toques "Empezar".'
      : 'Si empiezas otra, el guardado que no se pudo abrir se reemplaza cuando toques "Empezar".';
    const botones = el('div', 'botones-fila');
    botones.append(boton('Volver', null, true, mostrarBoton), boton('Elegir pueblo', null, true, alConfirmar, 'boton-principal'));
    caja.replaceChildren(el('div', 'pantalla-nota', texto), botones);
  };
  const mostrarBoton = (): void => {
    caja.replaceChildren(boton('Nueva partida', null, true, pregunta, enCurso ? 'inicio-boton-nueva' : 'boton-principal inicio-boton-nueva'));
  };
  mostrarBoton();
  return caja;
}

/** Botón chico "Ver la crónica de la última partida" (arriba de las tarjetas) y su pantalla. */
function extraCronica(raiz: HTMLElement, motor: Motor, estado: SoloLectura<EstadoJuego>, aviso: string | null): Node[] {
  // Pantalla final propia, encima de las tarjetas; "Volver" la cierra y "Nueva partida" también
  // (las tarjetas ya están debajo).
  const fin = crearPantallaFin(raiz, motor, () => fin.cerrar(), { textoCerrar: 'Volver', clase: 'pantalla-fin-inicio' });
  const yo = jugadorPantalla(estado).id;
  const b = boton('Ver la crónica de la última partida', null, true, () => fin.mostrar(estado, yo), 'inicio-boton-cronica');
  const nodos: Node[] = [b];
  if (aviso !== null) nodos.push(el('div', 'pantalla-nota inicio-nota', aviso));
  return nodos;
}
