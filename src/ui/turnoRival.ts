// Turno de los rivales (etapa 5, UI4 / P5-12). Después de "Terminar turno", cada rival decide su
// turno con la IA (ApiIA.decidirTurno) y aquí se aplica acción por acción con el motor:
// - lo que el jugador NO ve se aplica callado (sin redibujar el mapa: rápido);
// - cada acción con un evento a la vista (eventoVisiblePara) se muestra: se redibuja, la cámara va
//   ahí y se espera ≈ 0,3 s para que se vea la animación (salto, embestida, humo);
// - el botón "Saltar" quita las esperas (se sigue aplicando todo igual);
// - entre un rival y otro se deja pasar un cuadro (la pantalla nunca queda trabada).
// Al final, juego.ts arma el resumen de 3 líneas con los eventos que se vieron.
//
// La IA (src/engine/ai/index.ts) la escribe ia-rivales. Se busca con import.meta.glob (de Vite): si el
// archivo todavía no existe, el objeto queda vacío y el rival pasa su turno sin acciones (respaldo).
import { eventoVisiblePara } from '../engine/eventos.ts';
import type { Accion, ApiIA, DatosJuego, Evento, IdJugador, Lugar, SoloLectura } from '../engine/types.ts';
import { el } from './dom.ts';
import { aplicarCallado, motor, partidaActual, publicar } from './partida.ts';

/** import.meta.glob ≈ "los archivos que calcen con este patrón"; cada uno se importa al llamarlo. */
const modulosIA = import.meta.glob<Partial<ApiIA>>('../engine/ai/index.ts');

/** Espera por acción vista (P5-12: ≈ 0,3 s). */
const PAUSA_MS = 320;

let iaCargada: Promise<Partial<ApiIA> | null> | null = null;
/** Carga la IA una vez (o null si no existe o falla: entonces se usa el respaldo). */
export function cargarIA(): Promise<Partial<ApiIA> | null> {
  if (iaCargada !== null) return iaCargada;
  const cargar = Object.values(modulosIA)[0];
  iaCargada =
    cargar === undefined
      ? Promise.resolve(null)
      : cargar().catch((e: unknown) => {
          console.warn('[turno rival] no pude cargar la IA:', e);
          return null;
        });
  return iaCargada;
}

/** Lo que hace falta de juego.ts. */
export interface DestinoTurnoRival {
  readonly datos: SoloLectura<DatosJuego>;
  yo(): IdJugador;
  /** Centra la cámara en el lugar (sin abrir tarjetas). */
  mirar(lugar: SoloLectura<Lugar>): void;
  /** Se llama antes de empezar y al terminar (para cambiar el modo de los avisos). */
  alEmpezar(): void;
  alTerminar(vistos: readonly SoloLectura<Evento>[]): void;
}

export interface TurnoRival {
  /** Juega a todos los rivales seguidos hasta que le toque a un humano o termine la partida. */
  jugar(): Promise<void>;
  enCurso(): boolean;
}

/** Eventos que se animan en el mapa (vale la pena esperar a verlos). */
const ANIMABLES: ReadonlySet<Evento['tipo']> = new Set<Evento['tipo']>(['unidad-movida', 'combate', 'ciudad-fundada', 'ciudad-capturada', 'unidad-destruida', 'asentamiento-sumado']);

const esperar = (ms: number): Promise<void> => new Promise((listo) => window.setTimeout(listo, ms));
/** Un cuadro de pantalla (requestAnimationFrame ≈ "avísame en el próximo dibujo"). */
const unCuadro = (): Promise<void> => new Promise((listo) => requestAnimationFrame(() => listo()));

export function crearTurnoRival(raiz: HTMLElement, destino: DestinoTurnoRival): TurnoRival {
  const banda = el('div', 'banda-rival');
  banda.hidden = true;
  banda.setAttribute('role', 'status');
  const texto = el('span', 'banda-rival-texto');
  const saltarB = el('button', 'boton banda-rival-saltar');
  saltarB.type = 'button';
  saltarB.append(el('span', 'boton-texto', 'Saltar'));
  banda.append(texto, saltarB);
  raiz.append(banda);

  let corriendo = false;
  let saltar = false;
  saltarB.addEventListener('click', (e) => {
    e.stopPropagation();
    saltar = true;
    saltarB.disabled = true;
  });

  /** Las acciones del rival: las de la IA, o solo terminar el turno si no hay IA o falla. */
  function decidir(ia: Partial<ApiIA> | null, jugador: IdJugador): readonly Accion[] {
    const pasar: Accion[] = [{ tipo: 'terminar-turno', jugador }];
    if (ia?.decidirTurno === undefined) return pasar;
    try {
      return ia.decidirTurno(motor, partidaActual(), jugador).acciones;
    } catch (e) {
      console.error('[turno rival] la IA falló; el rival pasa su turno:', e);
      return pasar;
    }
  }

  async function jugar(): Promise<void> {
    if (corriendo) return;
    corriendo = true;
    saltar = false;
    saltarB.disabled = false;
    const { datos } = destino;
    const vistos: Evento[] = [];
    destino.alEmpezar();
    try {
      const ia = await cargarIA();
      for (let vueltas = 0; vueltas < 64; vueltas++) {
        const e = partidaActual();
        if (e.final.estado === 'terminada') break;
        const activo = e.jugadores[e.jugadorActivo];
        if (activo === undefined || activo.esHumano) break;
        const yo = destino.yo();
        const conocido = e.jugadores[yo]?.conocidos.includes(activo.id) === true;
        texto.textContent = conocido ? `Turno de ${activo.nombre}` : 'Turno de un pueblo sin conocer';
        banda.style.setProperty('--color-pueblo', conocido ? activo.color : '#8a8f99');
        banda.hidden = false;
        await unCuadro(); // que se pinte la banda antes de pensar (la IA puede tardar ~0,5 s)

        let juntos: Evento[] = [];
        let fallo = false;
        for (const accion of decidir(ia, activo.id)) {
          const r = aplicarCallado(accion);
          if (!r.ok) {
            console.error(`[turno rival] el motor rechazó una acción de la IA (${accion.tipo}): ${r.motivo}`);
            fallo = true;
            break;
          }
          const ahora = partidaActual();
          const visibles = r.eventos.filter((ev) => eventoVisiblePara(datos, ahora, ev, yo));
          if (visibles.length === 0) continue;
          juntos.push(...visibles);
          vistos.push(...visibles);
          const animado = visibles.find((ev) => ANIMABLES.has(ev.tipo) && ev.lugar !== null);
          if (!saltar && animado !== undefined && animado.lugar !== null) {
            publicar(juntos);
            juntos = [];
            destino.mirar(animado.lugar);
            await esperar(PAUSA_MS);
          }
        }
        // Respaldo: si la IA dejó el turno a medias, se termina igual (el juego no se traba).
        const tras = partidaActual();
        if (fallo && tras.jugadorActivo === activo.id && tras.final.estado !== 'terminada') {
          const r = aplicarCallado({ tipo: 'terminar-turno', jugador: activo.id });
          if (r.ok) {
            const visibles = r.eventos.filter((ev) => eventoVisiblePara(datos, partidaActual(), ev, yo));
            juntos.push(...visibles);
            vistos.push(...visibles);
          } else break;
        }
        publicar(juntos);
        if (partidaActual().jugadorActivo === activo.id) break; // no avanzó: no repetir para siempre
      }
    } finally {
      corriendo = false;
      banda.hidden = true;
      destino.alTerminar(vistos);
    }
  }

  return { jugar, enCurso: () => corriendo };
}
