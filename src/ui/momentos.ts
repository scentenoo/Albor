// Momentos clave y "se decidió en el turno k" de la pantalla final (etapa 6, UI3).
// Los hitos los elige el motor (src/engine/cronica.ts → momentosClave, turnoDecisivo); aquí solo se
// arman las frases cortas ("Turno 23 · Tarqa tomó Ilun") y un ícono SVG hecho a mano por tipo.
// Funciones puras (texto), salvo `listaMomentos`, que arma el HTML. Nada cambia el estado.
import type { DatosJuego, EstadoJuego, Evento, IdJugador, RazonDecisiva, SoloLectura } from '../engine/types.ts';
import { el } from './dom.ts';
import { NOMBRE_VIA, nombreJugador } from './rivales.ts';

type Datos = SoloLectura<DatosJuego>;
type Estado = SoloLectura<EstadoJuego>;

/** Ícono de cada clase de momento (uno por fila de la lista). */
export type IconoMomento = 'victoria' | 'captura' | 'fuera' | 'cerca' | 'guerra' | 'paz' | 'horizonte' | 'cumbre' | 'ciudad';

export interface TextoMomento {
  turno: number;
  frase: string;
  icono: IconoMomento;
  /** Jugador principal del momento (su color va en el ícono). */
  quien: IdJugador | null;
  /** true si es algo tuyo (la fila se marca). */
  mio: boolean;
}

/** "Tú" si es el jugador de la pantalla; si no, el nombre del pueblo. */
function quien(estado: Estado, id: IdJugador | null, yo: IdJugador): string {
  return id === yo ? 'Tú' : nombreJugador(estado, id);
}

function nombreCiudad(estado: Estado, id: string): string {
  return estado.ciudades[id]?.nombre ?? 'una ciudad';
}

/** Frase corta de un hito de momentosClave (null = tipo que no se muestra). */
export function textoMomento(datos: Datos, estado: Estado, ev: SoloLectura<Evento>, yo: IdJugador): TextoMomento | null {
  const base = { turno: ev.turno };
  switch (ev.tipo) {
    case 'victoria': {
      const v = ev.victoria;
      const via = NOMBRE_VIA[v.via];
      return { ...base, icono: 'victoria', quien: v.jugador, mio: v.jugador === yo, frase: v.jugador === yo ? `Ganaste por ${via}` : `${nombreJugador(estado, v.jugador)} ganó por ${via}` };
    }
    case 'ciudad-capturada': {
      // El captor es `ev.jugador` (quien hizo la acción); si faltara, el dueño de hoy.
      const captor = ev.jugador ?? estado.ciudades[ev.ciudad]?.dueno ?? null;
      const ciudad = nombreCiudad(estado, ev.ciudad);
      const frase =
        captor === yo
          ? `Tomaste ${ciudad} de ${nombreJugador(estado, ev.deJugador)}`
          : ev.deJugador === yo
            ? `${nombreJugador(estado, captor)} te quitó ${ciudad}`
            : `${nombreJugador(estado, captor)} tomó ${ciudad} de ${nombreJugador(estado, ev.deJugador)}`;
      return { ...base, icono: 'captura', quien: captor, mio: captor === yo || ev.deJugador === yo, frase };
    }
    case 'jugador-eliminado':
      return {
        ...base,
        icono: 'fuera',
        quien: ev.eliminado,
        mio: ev.eliminado === yo,
        frase: ev.eliminado === yo ? 'Tu pueblo quedó fuera' : `${nombreJugador(estado, ev.eliminado)} quedó fuera`,
      };
    case 'cerca-de-ganar': {
      const via = NOMBRE_VIA[ev.via];
      return { ...base, icono: 'cerca', quien: ev.quien, mio: ev.quien === yo, frase: ev.quien === yo ? `Quedaste cerca de ganar por ${via}` : `${nombreJugador(estado, ev.quien)} quedó cerca de ganar por ${via}` };
    }
    case 'guerra-declarada': {
      const frase =
        ev.por === yo
          ? `Declaraste la guerra a ${nombreJugador(estado, ev.contra)}`
          : ev.contra === yo
            ? `${nombreJugador(estado, ev.por)} te declaró la guerra`
            : `${nombreJugador(estado, ev.por)} declaró la guerra a ${nombreJugador(estado, ev.contra)}`;
      return { ...base, icono: 'guerra', quien: ev.por, mio: ev.por === yo || ev.contra === yo, frase };
    }
    case 'paz-firmada': {
      const a = ev.entre[0] ?? null;
      const b = ev.entre[1] ?? null;
      const otro = a === yo ? b : b === yo ? a : null;
      const frase = otro !== null ? `Firmaste la paz con ${nombreJugador(estado, otro)}` : `${nombreJugador(estado, a)} y ${nombreJugador(estado, b)} firmaron la paz`;
      return { ...base, icono: 'paz', quien: a, mio: otro !== null, frase };
    }
    case 'compra': {
      if (ev.que !== 'etapa-horizonte') return null;
      const proyecto = datos.reglas.horizonte.nombre;
      const j = ev.jugador;
      return { ...base, icono: 'horizonte', quien: j, mio: j === yo, frase: `${quien(estado, j, yo)} ${j === yo ? 'levantaste' : 'levantó'} una etapa de ${proyecto} en ${nombreCiudad(estado, ev.id)}` };
    }
    case 'tecnologia-completada': {
      const j = ev.jugador;
      const nombre = datos.tecnologias[ev.tecnologia]?.nombre ?? ev.tecnologia;
      return { ...base, icono: 'cumbre', quien: j, mio: j === yo, frase: j === yo ? `Alcanzaste tu cumbre: ${nombre}` : `${nombreJugador(estado, j)} alcanzó su cumbre: ${nombre}` };
    }
    case 'ciudad-fundada': {
      const j = ev.jugador;
      const ciudad = nombreCiudad(estado, ev.ciudad);
      return { ...base, icono: 'ciudad', quien: j, mio: j === yo, frase: j === yo ? `Fundaste ${ciudad}, tu primera ciudad` : `${nombreJugador(estado, j)} fundó ${ciudad}` };
    }
    default:
      return null;
  }
}

/**
 * Frase de turnoDecisivo (contrato, "Frases de la UI"), con "Tú"/"ganaste" si el ganador es el
 * jugador de la pantalla.
 */
export function fraseDecisiva(estado: Estado, decisivo: { turno: number; razon: RazonDecisiva }, yo: IdJugador): string | null {
  const f = estado.final;
  if (f.estado === 'en-curso') return null;
  const gane = f.ganador === yo;
  const g = nombreJugador(estado, f.ganador);
  const via = NOMBRE_VIA[f.via];
  const k = decisivo.turno;
  switch (decisivo.razon) {
    case 'lider-desde':
      return gane ? `Desde el turno ${k}, tú no soltaste el primer lugar.` : `Desde el turno ${k}, ${g} no soltó el primer lugar.`;
    case 'cerca-de-ganar':
      return gane ? `En el turno ${k}, tú quedaste cerca de ganar por ${via}.` : `En el turno ${k}, ${g} quedó cerca de ganar por ${via}.`;
    case 'victoria':
      return gane ? `Ganaste por ${via} en el turno ${f.turno}.` : `${g} ganó por ${via} en el turno ${f.turno}.`;
  }
}

// --- Íconos (SVG de 24×24, trazos simples) ----------------------------------------------------

const DIBUJO_ICONO: Record<IconoMomento, string> = {
  // estrella de 5 puntas
  victoria: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z" fill="currentColor"/>',
  // bandera clavada
  captura: '<path d="M6 21V4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M7 4h11l-3 4 3 4H7z" fill="currentColor"/>',
  // cruz
  fuera: '<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>',
  // dos chevrones hacia arriba
  cerca: '<path d="M5 13l7-6 7 6M5 19l7-6 7 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  // dos lanzas cruzadas
  guerra: '<path d="M5 19L19 5M5 5l14 14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M19 5l-4 .5L18.5 9zM5 5l.5 4L9 5.5z" fill="currentColor"/>',
  // dos anillos enlazados
  paz: '<circle cx="9" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="15" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="2.2"/>',
  // sol naciendo sobre el horizonte
  horizonte: '<path d="M6 16a6 6 0 0112 0z" fill="currentColor"/><path d="M3 19h18M12 4v3M5.5 7.5l2 2M18.5 7.5l-2 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  // pico de montaña con nieve
  cumbre: '<path d="M3 20l7-13 4 7 2-3 5 9z" fill="currentColor"/>',
  // casita
  ciudad: '<path d="M4 11l8-6 8 6v9H4z" fill="currentColor"/><path d="M10 20v-5h4v5" fill="#2a1d12"/>',
};

function iconoSvg(icono: IconoMomento, color: string): HTMLElement {
  const caja = el('span', `momento-icono momento-${icono}`);
  caja.style.setProperty('--color-pueblo', /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(color) ? color : '#cccccc');
  // Texto armado aquí mismo (constantes), no viene del estado.
  caja.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${DIBUJO_ICONO[icono]}</svg>`;
  return caja;
}

/** Lista "Turno n · frase" con ícono. Vacía → una nota. */
export function listaMomentos(datos: Datos, estado: Estado, hitos: readonly SoloLectura<Evento>[], yo: IdJugador): HTMLElement {
  const textos = hitos.map((h) => textoMomento(datos, estado, h, yo)).filter((t): t is TextoMomento => t !== null);
  if (textos.length === 0) return el('div', 'pantalla-nota', 'Todavía no hay momentos clave.');
  const lista = el('ol', 'momentos');
  for (const t of textos) {
    const li = el('li', `momento${t.mio ? ' momento-mio' : ''}`);
    const color = t.quien === null ? '#cccccc' : (estado.jugadores[t.quien]?.color ?? '#cccccc');
    li.append(iconoSvg(t.icono, color), el('span', 'momento-turno', `Turno ${t.turno}`), el('span', 'momento-frase', t.frase));
    lista.append(li);
  }
  return lista;
}
