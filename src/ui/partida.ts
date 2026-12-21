// El ÚNICO lugar de la UI que guarda la partida actual (regla del contrato).
// Nadie cambia campos del estado: se reemplaza entero por lo que devuelve el motor.
import { datos } from '../data/index.ts';
import { crearMotor } from '../engine/motor.ts';
import type { ConfigPartida, EstadoJuego, Motor, SoloLectura, TamanoMapa } from '../engine/types.ts';

export const motor: Motor = crearMotor(datos);

// `let` de módulo ≈ una variable global del módulo en Python. null hasta crear la partida.
let estado: EstadoJuego | null = null;

/** Semilla de `?semilla=` si es un entero de 0 a 2³²−1; si no (o no viene), null. */
export function semillaDeUrl(params: URLSearchParams): number | null {
  const texto = params.get('semilla');
  if (texto === null || !/^\d{1,10}$/.test(texto.trim())) return null;
  const n = Number(texto.trim());
  return n <= 0xffffffff ? n : null;
}

/** Semilla sorteada en el navegador (el motor solo recibe el número ya elegido). */
export function sortearSemilla(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
}

export function tamanoDeUrl(params: URLSearchParams): TamanoMapa {
  return params.get('tamano') === 'pequeno' ? 'pequeno' : 'mediano';
}

/** Config de la etapa 2: humano + rivales del tamaño, todos con el pueblo "plantilla". */
export function configEtapa2(semilla: number, tamano: TamanoMapa): ConfigPartida {
  const rivales = motor.datos.reglasPorTamano[tamano].rivales;
  return {
    semilla,
    tamano,
    // Array.from({length: n}, f) ≈ [f(k) for k in range(n)]
    jugadores: Array.from({ length: 1 + rivales }, (_, k) => ({ pueblo: 'plantilla', esHumano: k === 0 })),
    dificultad: 'facil',
    victoriasActivas: ['dominio', 'ciencia', 'puntuacion'],
    seguirTrasVictoria: true,
  };
}

/** Crea la partida según la dirección (?semilla=, ?tamano=) y la guarda como la actual. */
export function nuevaPartida(params: URLSearchParams): SoloLectura<EstadoJuego> {
  const semilla = semillaDeUrl(params) ?? sortearSemilla();
  estado = motor.crearPartida(configEtapa2(semilla, tamanoDeUrl(params)));
  return estado;
}

/** La partida actual, solo para leer. */
export function partidaActual(): SoloLectura<EstadoJuego> {
  if (estado === null) throw new Error('Todavía no hay partida.');
  return estado;
}
