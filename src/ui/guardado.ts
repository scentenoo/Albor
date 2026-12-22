// Guardado automático en el iPad (etapa 6; docs/contratos.md → "Pulir y crónica", "Guardado").
// Es el ÚNICO archivo del juego que usa localStorage (lo revisa tests/reglas-render.test.ts).
// - Una sola ranura: la clave `albor:partida-auto`.
// - Se guarda al crear la partida, al empezar cada turno tuyo, al terminar la partida y al
//   esconderse la página (en el iPad cerrar Safari o cambiar de app solo avisa así).
// - localStorage puede fallar (cuota llena, navegación privada): se atrapa y se avisa UNA vez por
//   partida; el juego sigue. Nunca se rompe el juego por el guardado.
// - Con parámetros de prueba en la dirección (?pueblo, ?semilla, ?demo…) no se lee ni se guarda nada:
//   las capturas y pruebas no deben pisar la partida de Samir.
// Viniendo de Python: localStorage ≈ un dict de texto a texto que el navegador guarda en disco por sitio.
import { cargarPartida, serializar } from '../engine/guardado.ts';
import type { DatosJuego, EstadoJuego, SoloLectura } from '../engine/types.ts';

export const CLAVE_PARTIDA_AUTO = 'albor:partida-auto';
export const TEXTO_NO_SE_GUARDO = 'No se pudo guardar la partida en este iPad.';

/**
 * Parámetros que solo cambian cómo se dibuja o se mide (no la partida): con ellos sí se guarda.
 * Cualquier otro (?pueblo, ?semilla, ?tamano, ?rivales, ?dificultad, ?demo, ?vitrina, ?panel,
 * ?revelar, ?vista…) es "de prueba" y apaga el guardado.
 */
const PARAMETROS_DE_DIBUJO: ReadonlySet<string> = new Set(['fps', 'dpr', 'aa', 'niebla', 'sombras', 'olas']);

/** ¿Se puede leer y escribir la ranura con esta dirección? */
export function guardadoPermitido(params: URLSearchParams): boolean {
  for (const clave of params.keys()) if (!PARAMETROS_DE_DIBUJO.has(clave)) return false;
  return true;
}

/** Lo que hay en la ranura al abrir el juego (unión discriminada por `tipo`). */
export type PartidaGuardada =
  | { tipo: 'ninguna' }
  /** cargarPartida la rechazó: `motivo` es el texto exacto del contrato. La ranura NO se borra. */
  | { tipo: 'rechazada'; motivo: string }
  /** En curso o ganada con seguirTrasVictoria: se puede seguir. */
  | { tipo: 'seguir'; estado: SoloLectura<EstadoJuego>; aviso: string | null }
  /** Ya terminó: solo se puede ver su crónica. */
  | { tipo: 'terminada'; estado: SoloLectura<EstadoJuego>; aviso: string | null };

/** localStorage puede no existir o lanzar al tocarlo (Safari en modo privado viejo): todo va con try. */
function ranura(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Lee y revisa la ranura. Nunca lanza. */
export function leerPartidaGuardada(datos: SoloLectura<DatosJuego>): PartidaGuardada {
  let texto: string | null = null;
  try {
    texto = ranura()?.getItem(CLAVE_PARTIDA_AUTO) ?? null;
  } catch {
    texto = null;
  }
  if (texto === null || texto === '') return { tipo: 'ninguna' };
  const r = cargarPartida(datos, texto);
  if (!r.ok) return { tipo: 'rechazada', motivo: r.motivo };
  return r.estado.final.estado === 'terminada' ? { tipo: 'terminada', estado: r.estado, aviso: r.aviso } : { tipo: 'seguir', estado: r.estado, aviso: r.aviso };
}

/** Escribe el estado en la ranura. true si quedó guardado. Nunca lanza. */
export function escribirPartida(estado: SoloLectura<EstadoJuego>): boolean {
  try {
    const s = ranura();
    if (s === null) return false;
    s.setItem(CLAVE_PARTIDA_AUTO, serializar(estado));
    return true;
  } catch (e) {
    // QuotaExceededError o similar: se sigue jugando.
    console.warn('[guardado] no pude guardar la partida:', e);
    return false;
  }
}

export interface GuardadoAuto {
  /** Guarda este estado; si falla, avisa (una vez por partida). */
  guardar(estado: SoloLectura<EstadoJuego>): void;
  /** Empezó otra partida: el aviso de "no se pudo guardar" puede volver a salir una vez. */
  nuevaPartida(): void;
}

/**
 * Guardado automático. `actual` da el estado de ahora (o null si todavía no hay partida) para
 * guardarlo al esconderse la página; `alFallar` muestra el aviso discreto.
 */
export function crearGuardadoAuto(actual: () => SoloLectura<EstadoJuego> | null, alFallar: (texto: string) => void): GuardadoAuto {
  let avisado = false;
  function guardar(estado: SoloLectura<EstadoJuego>): void {
    if (escribirPartida(estado) || avisado) return;
    avisado = true;
    alFallar(TEXTO_NO_SE_GUARDO);
  }
  function alEsconder(): void {
    const e = actual();
    if (e !== null) guardar(e);
  }
  // visibilitychange (con 'hidden'): cambiar de app o de pestaña. pagehide: cerrar o recargar.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') alEsconder();
  });
  window.addEventListener('pagehide', alEsconder);
  return {
    guardar,
    nuevaPartida() {
      avisado = false;
    },
  };
}
