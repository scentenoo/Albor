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

export interface OpcionesEscena {
  /** Dibuja todos los cuadros aunque nada cambie (lo usa `?fps=1` para medir de verdad). */
  readonly continuo: boolean;
  /** Pixel ratio fijo (`?dpr=1|1.5|2`); null = automático (máx. 2, baja a 1.5 si no llega a 55 fps). */
  readonly pixelRatioFijo: number | null;
  /** Suavizado de bordes (`?aa=1|0`); null = automático (solo si el pixel ratio inicial es < 2). */
  readonly suavizado: boolean | null;
}

/** El pixel ratio nunca pasa de 2: más resolución gasta batería sin verse mejor en el iPad. */
const PIXEL_RATIO_MAX = 2;
/** Si el automático no llega a 55 fps, baja a esto (y no vuelve a subir en la partida). */
const PIXEL_RATIO_REDUCIDO = 1.5;
const FPS_MINIMO = 55;
/** Cuadros seguidos que se promedian antes de decidir (≈ 1 s de arrastre). */
const CUADROS_MUESTRA = 60;

/**
 * Si no es `continuo`, solo dibuja cuando la cámara o la selección cambian: ahorra batería en el iPad.
 */
export function crearEscena(canvas: HTMLCanvasElement, opciones: OpcionesEscena): Escena {
  const { continuo } = opciones;
  let pixelRatio = Math.min(opciones.pixelRatioFijo ?? window.devicePixelRatio, PIXEL_RATIO_MAX);
  // Con pixel ratio 2 en el iPad los bordes ya salen finos: el suavizado (MSAA) casi no se nota
  // y cuesta mucho llenado de pantalla. Solo se puede elegir al crear el contexto de WebGL.
  const antialias = opciones.suavizado ?? pixelRatio < PIXEL_RATIO_MAX;
  const renderer = new WebGLRenderer({ canvas, antialias, powerPreference: 'high-performance' });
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
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(ancho, alto, false); // false: el CSS ya fija el tamaño visible
    camara.ajustarAspecto(ancho, alto);
    sucio = true;
  }
  ajustarTamano();
  // 'resize' también llega al girar el iPad.
  window.addEventListener('resize', ajustarTamano);

  // Pixel ratio adaptativo: mide solo cuadros dibujados SEGUIDOS (al arrastrar o con ?fps=1);
  // las pausas sin dibujar no cuentan. Si el promedio de 60 cuadros da < 55 fps, baja a 1.5.
  const adaptar = opciones.pixelRatioFijo === null && pixelRatio > PIXEL_RATIO_REDUCIDO;
  let anterior = -1; // momento del cuadro anterior dibujado (-1 = el anterior no se dibujó)
  let ignorar = 30; // los primeros cuadros son lentos (compilar shaders): no se miden
  let suma = 0;
  let cuenta = 0;
  function medir(ahora: number): void {
    if (!adaptar || pixelRatio <= PIXEL_RATIO_REDUCIDO) return;
    if (anterior >= 0 && ignorar-- <= 0) {
      suma += ahora - anterior;
      cuenta++;
      if (cuenta >= CUADROS_MUESTRA) {
        const fps = (1000 * cuenta) / suma;
        if (fps < FPS_MINIMO) {
          pixelRatio = PIXEL_RATIO_REDUCIDO;
          ajustarTamano();
        }
        suma = 0;
        cuenta = 0;
      }
    }
    anterior = ahora;
  }

  // `tiempo` lo entrega el navegador en milisegundos (como performance.now()).
  renderer.setAnimationLoop((tiempo: number) => {
    if (!sucio && !continuo) {
      anterior = -1; // pausa: el próximo cuadro no se compara con este
      return; // nada cambió: no se dibuja (casi cero trabajo)
    }
    sucio = false;
    renderer.render(escena, camara.camara);
    medir(tiempo);
    api.alDibujar?.();
  });

  return api;
}
