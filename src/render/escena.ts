// Renderer, escena, luces y bucle de dibujo "solo cuando algo cambia".
// Etapa 4b (docs/biblia-arte.md §5): cielo azul pizarra, luz hemisférica + sol, ACES, bruma y sombras
// PCF que se calculan solo al rearmar el tablero (no en cada cuadro).
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  PCFShadowMap,
  Scene,
  Timer,
  WebGLRenderer,
} from 'three';
import { CamaraMesa, type LimitesMesa } from './camara.ts';

export const COLOR_FONDO = '#243447';
/** Bruma de atmósfera (no es la niebla de guerra): solo aclara un poco lo más lejano. */
const COLOR_BRUMA = 0x4b5d6e;
const DENSIDAD_BRUMA = 0.01;
/** Dirección desde donde llega el sol (bajo y de lado: las caras de las montañas se distinguen). */
const DIRECCION_SOL = { x: -30, y: 28, z: 18 };
/** Cuadros por segundo de las animaciones suaves (oleaje) cuando nada más se mueve: ahorra batería. */
const FPS_ANIMACION = 30;

export interface Escena {
  readonly renderer: WebGLRenderer;
  readonly escena: Scene;
  readonly camara: CamaraMesa;
  /** Tamaño actual del canvas en píxeles CSS. */
  tamano(): { ancho: number; alto: number };
  /** Pide un dibujo en el próximo cuadro (varios pedidos en el mismo cuadro = un solo dibujo). */
  pedirDibujo(): void;
  /** Se llama justo antes de cada dibujo (el mapa elige qué trozos copiar a la GPU). */
  antesDeDibujar: (() => void) | null;
  /**
   * Se llama justo después de cada dibujo (la UI mueve la tarjeta y cuenta fps).
   * `soloAnimacion` = cuadro del oleaje a ~30 fps (nada más cambió); false = cámara, selección o estado.
   */
  alDibujar: ((soloAnimacion: boolean) => void) | null;
  /**
   * Animación continua (oleaje): recibe los segundos desde el inicio y devuelve si sigue activa.
   * Mientras devuelva true se dibuja a ~30 fps aunque nada más cambie. null = sin animación.
   */
  animar: ((segundos: number) => boolean) | null;
  /** Encuadra la sombra del sol sobre toda la mesa y pide recalcularla (al rearmar el tablero). */
  recalcularSombras(limites: LimitesMesa): void;
  /** Si las sombras reales están activas (`?sombras=0` las apaga y quedan solo las manchas). */
  readonly conSombras: boolean;
  detener(): void;
}

export interface OpcionesEscena {
  /** Dibuja todos los cuadros aunque nada cambie (lo usa `?fps=max` para medir cuánto aguanta). */
  readonly continuo: boolean;
  /** Pixel ratio fijo (`?dpr=1|1.5|2`); null = automático (máx. 2, baja a 1.5 si no llega a 55 fps). */
  readonly pixelRatioFijo: number | null;
  /** Suavizado de bordes (`?aa=1|0`); null = automático (solo si el pixel ratio inicial es < 2). */
  readonly suavizado: boolean | null;
  /** Sombras reales del sol (`?sombras=0` las apaga). Por defecto, sí. */
  readonly sombras?: boolean;
}

/** El pixel ratio nunca pasa de 2: más resolución gasta batería sin verse mejor en el iPad. */
const PIXEL_RATIO_MAX = 2;
/** Si el automático no llega a 55 fps, baja a esto (y no vuelve a subir en la partida). */
const PIXEL_RATIO_REDUCIDO = 1.5;
const FPS_MINIMO = 55;
/** Cuadros seguidos que se promedian antes de decidir (≈ 1 s de arrastre). */
const CUADROS_MUESTRA = 60;
/**
 * Un cuadro que tarda más que esto no es "el iPad no llega": es un tirón suelto (rearmar el tablero
 * tras una acción, recalcular sombras, el recolector de basura). No cuenta para bajar el pixel ratio:
 * antes, un solo rearmado de 150 ms dentro de un arrastre bajaba el promedio de 60 cuadros a < 55.
 */
const TIRON_MS = 100;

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
  // ACES: comprime las luces fuertes como una cámara de cine (los colores no se "queman").
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const conSombras = opciones.sombras !== false;
  // Sombras: PCF (PCFSoftShadowMap ya no existe en r186+). autoUpdate = false: el mapa de sombras
  // se dibuja SOLO cuando el tablero cambia (needsUpdate), no en cada cuadro. Como el sol y la mesa
  // no se mueven, mover la cámara no obliga a recalcularlo.
  renderer.shadowMap.enabled = conSombras;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const escena = new Scene();
  escena.background = new Color(COLOR_FONDO);
  escena.fog = new FogExp2(COLOR_BRUMA, DENSIDAD_BRUMA);

  // Cielo frío y claro + rebote de tierra cálido (relleno), y un sol cálido pero limpio.
  escena.add(new HemisphereLight(0xdbeeff, 0x7a6a53, 1.0));
  const sol = new DirectionalLight(0xfff1d6, 2.2);
  sol.position.set(DIRECCION_SOL.x, DIRECCION_SOL.y, DIRECCION_SOL.z);
  sol.castShadow = conSombras;
  sol.shadow.mapSize.set(1024, 1024);
  sol.shadow.radius = 3;
  sol.shadow.normalBias = 0.05;
  sol.shadow.bias = -0.0015;
  escena.add(sol, sol.target); // el target tiene que estar en la escena para que se mueva con él

  // Reloj de las animaciones (Timer reemplaza a Clock desde r183).
  const reloj = new Timer();
  reloj.connect(document); // se pausa solo si la pestaña queda oculta
  let ultimoDibujo = 0;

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
    antesDeDibujar: null,
    alDibujar: null,
    animar: null,
    conSombras,
    recalcularSombras: (l) => {
      if (!conSombras) return;
      // Centro y "radio" de la mesa: la cámara de sombra (ortográfica) cubre todo el tablero.
      const cx = (l.minX + l.maxX) / 2;
      const cz = (l.minZ + l.maxZ) / 2;
      const radio = Math.hypot(l.maxX - l.minX, l.maxZ - l.minZ) / 2 + 2;
      const largo = Math.hypot(DIRECCION_SOL.x, DIRECCION_SOL.y, DIRECCION_SOL.z);
      const k = (radio + 4) / largo; // el sol queda fuera de la mesa, en la misma dirección
      sol.position.set(cx + DIRECCION_SOL.x * k, DIRECCION_SOL.y * k, cz + DIRECCION_SOL.z * k);
      sol.target.position.set(cx, 0, cz);
      sol.target.updateMatrixWorld();
      const c = sol.shadow.camera;
      c.left = -radio;
      c.right = radio;
      c.top = radio;
      c.bottom = -radio;
      c.near = 0.5;
      c.far = (radio + 4) * 2 + 4;
      c.updateProjectionMatrix();
      renderer.shadowMap.needsUpdate = true;
      sucio = true;
      // El próximo cuadro es pesado a propósito (tablero nuevo + sombras): la medición empieza de cero.
      anterior = -1;
      suma = 0;
      cuenta = 0;
    },
    detener: () => {
      reloj.dispose();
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
    if (anterior >= 0 && ignorar-- <= 0 && ahora - anterior < TIRON_MS) {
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
    reloj.update(tiempo);
    // Cuadro "solo de animación": nada cambió, pero el agua se mueve (máx. ~30 fps para ahorrar).
    let soloAnimacion = false;
    if (!sucio && !continuo) {
      const animando = api.animar !== null && tiempo - ultimoDibujo >= 1000 / FPS_ANIMACION - 2;
      if (!animando) {
        anterior = -1; // pausa: el próximo cuadro no se compara con este
        return; // nada cambió: no se dibuja (casi cero trabajo)
      }
      soloAnimacion = true;
    }
    sucio = false;
    ultimoDibujo = tiempo;
    if (api.animar !== null && !api.animar(reloj.getElapsed())) api.animar = null;
    api.antesDeDibujar?.();
    renderer.render(escena, camara.camara);
    // Señal para scripts/capturas.mjs (Playwright): ya hay un cuadro dibujado.
    if (canvas.dataset['ready'] !== '1') canvas.dataset['ready'] = '1';
    // Los cuadros a 30 fps del oleaje no cuentan para bajar el pixel ratio (no son lentitud).
    if (soloAnimacion) anterior = -1;
    else medir(tiempo);
    api.alDibujar?.(soloAnimacion);
  });

  return api;
}
