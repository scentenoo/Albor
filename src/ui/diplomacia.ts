// Pantalla de diplomacia (etapa 5, P5-4 a P5-7): se abre al tocar una ciudad de un rival conocido.
// Muestra a su líder con el emblema de su pueblo y el de su carácter, una frase suya según el
// momento, el estado (paz, guerra o tregua con turnos) y los botones que tocan ahora. Lo que se
// puede hacer sale SIEMPRE de accionesValidas; si no se puede, el botón queda apagado con el motivo
// exacto del motor (aplicarAccion rechaza sin cambiar nada). Se carga aparte (import dinámico).
import { relacion } from '../engine/diplomacia.ts';
import type { Accion, DatosJuego, EstadoJuego, FrasesPersonalidad, IdJugador, SoloLectura } from '../engine/types.ts';
import { esValida } from './contenidos.ts';
import { boton, el, fila } from './dom.ts';
import { COLOR_EMBLEMA_PERSONALIDAD, emblemaSvg } from './emblema.ts';
import { frase, liderDe, nombreJugador, textoRelacion } from './rivales.ts';

export interface FuenteDiplomacia {
  readonly datos: SoloLectura<DatosJuego>;
  estado(): SoloLectura<EstadoJuego>;
  yo(): IdJugador;
  validas(): readonly Accion[];
  /** Manda la acción al motor (si la rechaza, se ve el motivo en un aviso). */
  hacer(accion: Accion): boolean;
  /** Por qué el motor la rechazaría (sin cambiar nada); null = la aceptaría. */
  motivo(accion: Accion): string | null;
  /** Puntos de Puntuación de un jugador (son públicos). */
  puntos(jugador: IdJugador): number;
}

export interface PantallaDiplomacia {
  abrir(rival: IdJugador): void;
  cerrar(): void;
  abierta(): boolean;
  /** Vuelve a armar lo que se ve (tras cada cambio de estado). */
  refrescar(): void;
}

export function crearPantallaDiplomacia(raiz: HTMLElement, f: FuenteDiplomacia): PantallaDiplomacia {
  const fondo = el('div', 'pantalla pantalla-diplomacia');
  fondo.hidden = true;
  fondo.setAttribute('role', 'dialog');
  const hoja = el('div', 'pantalla-hoja diplomacia-hoja');
  fondo.append(hoja);
  raiz.append(fondo);
  // Tocar el fondo oscuro (fuera de la hoja) cierra, como las tarjetas.
  fondo.addEventListener('click', (e) => {
    if (e.target === fondo) cerrar();
  });

  let rival: IdJugador | null = null;
  /** Primer toque en "Declarar guerra" solo pide confirmar (no se declara sin querer). */
  let confirmarGuerra = false;

  function cerrar(): void {
    fondo.hidden = true;
    rival = null;
    confirmarGuerra = false;
  }

  /** Qué frase dice el líder ahora: la propuesta, el aviso, la guerra o el saludo. */
  function claveFrase(estado: SoloLectura<EstadoJuego>, yo: IdJugador, otro: IdJugador): keyof FrasesPersonalidad {
    const r = relacion(estado, yo, otro);
    if (r?.pazPropuestaPor === otro) return 'proponePaz';
    if (r?.avisoGuerraPor === otro) return 'aviso';
    if (r?.estado === 'guerra') return 'declara';
    return 'saludo';
  }

  /** Botón de una acción diplomática: encendido si el motor la acepta, apagado con su motivo si no. */
  function botonAccion(texto: string, accion: Accion, detalleSi: string | null, clase = ''): HTMLButtonElement {
    const vale = esValida(f.validas(), accion);
    const detalle = vale ? detalleSi : (f.motivo(accion) ?? 'no se puede ahora');
    return boton(texto, detalle, vale, () => {
      if (f.hacer(accion)) armar();
    }, clase);
  }

  function armar(): void {
    if (rival === null) return;
    const { datos } = f;
    const estado = f.estado();
    const yo = f.yo();
    const otro = estado.jugadores[rival];
    if (otro === undefined) return cerrar();
    const pueblo = datos.pueblos[otro.pueblo];
    const lider = liderDe(datos, estado, rival);
    const personalidad = otro.personalidad === null ? undefined : datos.personalidades[otro.personalidad];
    const r = relacion(estado, yo, rival);

    // Cabeza: emblema del pueblo, nombre y líder; a la derecha, el emblema de su carácter.
    const cabeza = el('div', 'diplomacia-cabeza');
    hoja.style.setProperty('--color-pueblo', otro.color); // la usan la raya de la cabeza y la cita
    const titulo = el('div', 'diplomacia-titulo');
    titulo.append(el('div', 'diplomacia-pueblo', otro.nombre), el('div', 'diplomacia-lider', lider.titulo !== '' ? `${lider.nombre}, ${lider.titulo}` : lider.nombre));
    cabeza.append(emblemaSvg(pueblo?.aspecto.emblema, otro.color, 'emblema emblema-grande'), titulo);
    if (personalidad !== undefined) {
      const caracter = el('div', 'diplomacia-caracter');
      caracter.append(emblemaSvg(personalidad.emblema, COLOR_EMBLEMA_PERSONALIDAD, 'emblema emblema-caracter'), el('span', 'diplomacia-caracter-nombre', personalidad.nombre));
      cabeza.append(caracter);
    }

    const nodos: Node[] = [cabeza];
    const dicho = frase(datos, estado, rival, claveFrase(estado, yo, rival), yo);
    if (dicho !== null) nodos.push(el('blockquote', 'diplomacia-frase', `«${dicho}»`));
    if (personalidad !== undefined) nodos.push(el('div', 'pantalla-nota', personalidad.descripcion));

    const rel = textoRelacion(datos, estado, yo, rival);
    const chip = el('div', `diplomacia-estado diplomacia-${rel.clase}`, rel.texto);
    nodos.push(chip);
    if (otro.eliminado) nodos.push(el('div', 'pantalla-nota', 'Este pueblo ya no está en la partida.'));
    if (r?.avisoGuerraPor === rival && r.avisoDesdeTurno !== null) {
      nodos.push(el('div', 'diplomacia-alerta', `Te avisó que viene la guerra (turno ${r.avisoDesdeTurno}).`));
    }
    nodos.push(fila('Puntos', String(f.puntos(rival))));
    const ciudades = Object.values(estado.ciudades).filter((c) => c.dueno === rival).length;
    nodos.push(fila('Ciudades', String(ciudades)));

    // Botones según el estado (los que no tocan ni se muestran; los que tocan, con su motivo si no).
    const botones = el('div', 'diplomacia-botones');
    if (r?.pazPropuestaPor === rival) {
      botones.append(
        botonAccion('Rechazar', { tipo: 'responder-paz', jugador: yo, de: rival, acepta: false }, 'la guerra sigue'),
        botonAccion('Aceptar la paz', { tipo: 'responder-paz', jugador: yo, de: rival, acepta: true }, `${datos.reglas.diplomacia.turnosTregua} turnos de tregua`, 'boton-principal'),
      );
    } else if (r?.estado === 'guerra') {
      const esperando = r.pazPropuestaPor === yo;
      botones.append(botonAccion('Proponer la paz', { tipo: 'proponer-paz', jugador: yo, a: rival }, 'responde en su turno', 'boton-principal'));
      if (esperando) nodos.push(el('div', 'pantalla-nota', 'Ya le propusiste la paz: responderá en su turno.'));
    } else if (!otro.eliminado) {
      const accion: Accion = { tipo: 'declarar-guerra', jugador: yo, contra: rival };
      const vale = esValida(f.validas(), accion);
      const b = boton(
        confirmarGuerra ? 'Sí, declarar la guerra' : 'Declarar la guerra',
        vale ? (confirmarGuerra ? 'toca otra vez para confirmar' : 'podrás atacar sus unidades y ciudades') : (f.motivo(accion) ?? 'no se puede ahora'),
        vale,
        () => {
          if (vale && !confirmarGuerra) {
            confirmarGuerra = true;
            return armar();
          }
          confirmarGuerra = false;
          if (f.hacer(accion)) armar();
        },
        'boton-peligro',
      );
      botones.append(b);
    }
    nodos.push(botones);

    const cerrarB = boton('Volver al mapa', null, true, cerrar);
    cerrarB.classList.add('diplomacia-cerrar');
    nodos.push(cerrarB);
    hoja.replaceChildren(...nodos);
    hoja.setAttribute('aria-label', `Diplomacia con ${nombreJugador(estado, rival)}`);
  }

  return {
    abrir(id) {
      rival = id;
      confirmarGuerra = false;
      armar();
      fondo.hidden = false;
      hoja.scrollTop = 0;
    },
    cerrar,
    abierta: () => !fondo.hidden,
    refrescar() {
      if (!fondo.hidden) armar();
    },
  };
}
