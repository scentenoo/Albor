// Renderer, escena, luces de atardecer y bucle de dibujo "solo cuando algo cambia".
import { Color, DirectionalLight, HemisphereLight, Scene, WebGLRenderer } from 'three';
import { CamaraMesa } from './camara.ts';

export const COLOR_FONDO = '#2a1d17';

export interface Escena {
  readonly renderer: WebGLRenderer;
  readonly escena: Scene;
  readonly camara: CamaraMesa;
  /** Tamaño actual del canvas en píxeles CSS. */
  tamano(): { ancho: number; alto: number };
  /** Pide un dibujo en el próximo cuadro (varios pedidos en el mismo cuadro = un solo dibujo). */
  pedirDibujo(): void;
  /** Se llama justo después de cada dibujo (la UI mueve la tarjeta y cuenta fps). */
  alDibujar: (() => void) | null;
  detener(): void;
}

/**
 * `continuo`: dibuja todos los cuadros aunque nada cambie (lo usa `?fps=1` para medir de verdad).
 * Si no, solo dibuja cuando la cámara o la selección cambian: ahorra batería en el iPad.
 */
export function crearEscena(canvas: HTMLCanvasElement, continuo: boolean): Escena {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(COLOR_FONDO);
  // Sin sombras por ahora: en el iPad cuestan mucho y el relieve ya se lee con el sombreado plano.

  const escena = new Scene();
  escena.background = new Color(COLOR_FONDO);

  // Atardecer: cielo cálido y suelo oscuro (luz de relleno) + un sol bajo y anaranjado.
  escena.add(new HemisphereLight(0xffe2b8, 0x3a2a20, 1.6));
  const sol = new DirectionalLight(0xffb878, 2.2);
  sol.position.set(-30, 28, 18); // bajo y de lado: las caras de las montañas se distinguen
  escena.add(sol);

  const camara = new CamaraMesa();
  let sucio = true;
  let ancho = 1;
  let alto = 1;

  const api: Escena = {
    renderer,
    escena,
    camara,
    tamano: () => ({ ancho, alto }),
    pedirDibujo: () => {
      sucio = true;
    },
    alDibujar: null,
    detener: () => {
      renderer.setAnimationLoop(null);
      window.removeEventListener('resize', ajustarTamano);
      renderer.dispose();
    },
  };
  camara.alCambiar = api.pedirDibujo;

  function ajustarTamano(): void {
    ancho = Math.max(1, canvas.clientWidth || window.innerWidth);
    alto = Math.max(1, canvas.clientHeight || window.innerHeight);
    // Máximo 2: más resolución gasta batería sin verse mejor en el iPad.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(ancho, alto, false); // false: el CSS ya fija el tamaño visible
    camara.ajustarAspecto(ancho, alto);
    sucio = true;
  }
  ajustarTamano();
  // 'resize' también llega al girar el iPad.
  window.addEventListener('resize', ajustarTamano);

  renderer.setAnimationLoop(() => {
    if (!sucio && !continuo) return; // nada cambió: no se dibuja (casi cero trabajo)
    sucio = false;
    renderer.render(escena, camara.camara);
    api.alDibujar?.();
  });

  return api;
}
