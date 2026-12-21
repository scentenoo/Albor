// Escena de demostración de la etapa 0: una casilla hexagonal de maqueta que gira despacio.
// Solo dibuja; no conoce el motor ni el estado del juego todavía.
import {
  AmbientLight,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';

// Paleta cálida de atardecer (colores planos).
const COLOR_FONDO = 0x2a1d17;
const COLOR_TIERRA = 0x8a5a3b;
const COLOR_PASTO = 0x9bbf5a;
const COLOR_MESA = 0x4a3326;

// Crea un prisma hexagonal. CylinderGeometry con 6 lados = hexágono.
// En Python sería algo como: def prisma(radio, alto, color) -> Mesh
function prismaHex(radio: number, alto: number, color: number): Mesh {
  const geometria = new CylinderGeometry(radio, radio, alto, 6, 1);
  // flatShading: cada cara con un solo tono (aspecto low-poly)
  const material = new MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, metalness: 0 });
  const malla = new Mesh(geometria, material);
  malla.castShadow = true;
  malla.receiveShadow = true;
  return malla;
}

// Devuelve una función para detener la escena (útil más adelante al cambiar de pantalla).
export function iniciarEscenaDemo(canvas: HTMLCanvasElement): () => void {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(COLOR_FONDO);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // outputColorSpace ya es SRGBColorSpace por defecto en three 0.187.

  const escena = new Scene();
  escena.background = new Color(COLOR_FONDO);

  const camara = new PerspectiveCamera(40, 1, 0.1, 100);
  camara.position.set(0, 3.2, 6);
  camara.lookAt(0, 0.3, 0);

  // Luz suave de atardecer: cielo cálido + suelo oscuro, y un "sol" bajo y anaranjado.
  escena.add(new HemisphereLight(0xffd9a8, 0x3a2a20, 1.2));
  escena.add(new AmbientLight(0xffffff, 0.15));
  const sol = new DirectionalLight(0xffb070, 2.4);
  sol.position.set(4, 5, 3);
  sol.castShadow = true;
  sol.shadow.mapSize.set(1024, 1024);
  escena.add(sol);

  // Una "mesa" debajo para recibir la sombra.
  const mesa = prismaHex(3.2, 0.2, COLOR_MESA);
  mesa.position.y = -0.7;
  mesa.castShadow = false;
  escena.add(mesa);

  // La casilla: base de tierra + capa de pasto encima, agrupadas para girar juntas.
  const casilla = new Group();
  const tierra = prismaHex(1.4, 0.9, COLOR_TIERRA);
  const pasto = prismaHex(1.4, 0.2, COLOR_PASTO);
  pasto.position.y = 0.55;
  casilla.add(tierra, pasto);
  escena.add(casilla);

  // Ajusta el tamaño al de la ventana (también al girar el iPad).
  function ajustarTamano(): void {
    const ancho = window.innerWidth;
    const alto = window.innerHeight;
    // Máximo 2: más resolución en iPad gasta batería sin verse mejor.
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(ancho, alto, false); // false: el CSS ya fija el tamaño visible
    camara.aspect = ancho / alto;
    camara.updateProjectionMatrix();
  }
  ajustarTamano();
  window.addEventListener('resize', ajustarTamano);
  window.addEventListener('orientationchange', ajustarTamano);

  // Bucle de dibujo; `tiempo` llega en milisegundos desde que abrió la página.
  renderer.setAnimationLoop((tiempo: number) => {
    casilla.rotation.y = tiempo * 0.0004; // vuelta completa cada ~16 s
    renderer.render(escena, camara);
  });

  return () => {
    renderer.setAnimationLoop(null);
    window.removeEventListener('resize', ajustarTamano);
    window.removeEventListener('orientationchange', ajustarTamano);
    renderer.dispose();
  };
}
