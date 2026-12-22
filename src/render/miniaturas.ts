// Miniaturas de las figuras 3D (unidades y edificios) para la cuadrícula de compras.
// Se dibujan con el mismo renderer del mapa en un "render target" (una imagen fuera de pantalla),
// se copian a un <canvas> 2D y se guardan como data URL en un caché (≈ dict de Python): cada
// figura se dibuja UNA sola vez por partida. Así no se abre un segundo contexto WebGL (Safari limita
// cuántos hay y cada uno cuesta memoria).
// Leer píxeles de la GPU obliga a esperar a que termine todo lo pendiente (un "tirón"): por eso se
// dibujan en lote, hasta 16 figuras en una hoja de 4×4, y se lee la hoja entera UNA vez.
// Solo lee definiciones de datos: no toca el estado.
import {
  Box3,
  Color,
  DirectionalLight,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  PerspectiveCamera,
  Scene,
  Sphere,
  Vector3,
  WebGLRenderTarget,
  type BufferGeometry,
  type WebGLRenderer,
} from 'three';
import type { DefUnidad, SoloLectura } from '../engine/types.ts';
import { geometriaEdificio } from './ciudad3d.ts';
import { modelosCargados } from './modelos.ts';
import type { DetalleUnidad } from './piezas.ts';
import { geometriaUnidad, materialFiguras } from './unidades3d.ts';

/** Lado de la imagen final (64 px de CSS × 2 del iPad). Se dibuja al doble y se reduce (suaviza bordes). */
const LADO = 128;
const LADO_GPU = LADO * 2;
/** La hoja de la GPU: CELDAS × CELDAS figuras por lote. */
const CELDAS = 4;
const LADO_HOJA = LADO_GPU * CELDAS;

/** Recibe la imagen cuando está lista (data URL png). */
export type AlListo = (url: string) => void;

/**
 * Si la miniatura ya está en el caché, se devuelve enseguida. Si no, devuelve null, la dibuja en el
 * próximo cuadro (junto con las demás pedidas) y llama a `alListo` con la imagen.
 */
export interface Miniaturas {
  /** Unidad con el detalle de su pueblo y el color del dueño. */
  unidad(def: SoloLectura<DefUnidad>, detalle: DetalleUnidad | null, color: string, alListo: AlListo): string | null;
  /** Edificio con el color del dueño. */
  edificio(id: string, color: string, alListo: AlListo): string | null;
}

/**
 * Al dibujar en un render target, Three.js deja los colores en espacio lineal (sin ACES ni sRGB;
 * ver docs de WebGLRenderer.outputColorSpace). Esta tabla pasa cada byte lineal a sRGB.
 */
const A_SRGB = Uint8ClampedArray.from({ length: 256 }, (_, i) => {
  const l = i / 255;
  const s = l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055;
  return Math.round(s * 255);
});

interface Pendiente {
  geometria: () => BufferGeometry;
  color: string;
  avisar: AlListo[];
}

export function crearMiniaturas(renderer: WebGLRenderer): Miniaturas {
  const cache = new Map<string, string>();
  // Todo se crea la primera vez que se pide una miniatura (no cuesta nada si nunca se abre una ciudad).
  let listo: {
    escena: Scene;
    camara: PerspectiveCamera;
    hoja: WebGLRenderTarget;
    pixeles: Uint8Array;
    lienzo: HTMLCanvasElement;
    grande: HTMLCanvasElement;
    malla: InstancedMesh;
  } | null = null;

  function preparar(): NonNullable<typeof listo> {
    if (listo !== null) return listo;
    const escena = new Scene();
    // Misma idea de luz que el mapa (cielo frío + sol cálido), un poco más fuerte porque no hay ACES.
    escena.add(new HemisphereLight(0xe6f1ff, 0x8a7a63, 1.8));
    const sol = new DirectionalLight(0xfff1d6, 2.6);
    sol.position.set(-2, 3, 2.5);
    escena.add(sol);
    const camara = new PerspectiveCamera(28, 1, 0.05, 50);
    const hoja = new WebGLRenderTarget(LADO_HOJA, LADO_HOJA);
    hoja.scissorTest = true; // cada figura se limpia y dibuja solo en su celda
    // Una sola instancia: así el color del dueño entra por instanceColor, como en el mapa (máscara).
    const malla = new InstancedMesh(undefined, materialFiguras('quieto'), 1);
    malla.frustumCulled = false;
    malla.setMatrixAt(0, new Matrix4());
    escena.add(malla);
    const lienzo = document.createElement('canvas');
    lienzo.width = LADO;
    lienzo.height = LADO;
    const grande = document.createElement('canvas');
    grande.width = LADO_GPU;
    grande.height = LADO_GPU;
    listo = { escena, camara, hoja, pixeles: new Uint8Array(LADO_HOJA * LADO_HOJA * 4), lienzo, grande, malla };
    return listo;
  }

  const _caja = new Box3();
  const _esfera = new Sphere();
  const _tam = new Vector3();
  const _dir = new Vector3(0.9, 0.75, 1.5).normalize(); // vista de 3/4, desde adelante y un poco arriba

  /** Dibuja una figura en la celda k de la hoja (sin leerla todavía). */
  function dibujarEnCelda(p: NonNullable<typeof listo>, k: number, geometria: BufferGeometry, color: string): void {
    p.malla.geometry = geometria;
    p.malla.setColorAt(0, new Color(color));
    if (p.malla.instanceColor !== null) p.malla.instanceColor.needsUpdate = true;
    // Encuadre: la mitad de lo más grande de la caja (alto o ancho) entra justa en la cámara.
    // (La esfera envolvente dejaba chicas las figuras altas y flacas.)
    if (geometria.boundingBox === null) geometria.computeBoundingBox();
    _caja.copy(geometria.boundingBox ?? new Box3(new Vector3(-0.3, 0, -0.3), new Vector3(0.3, 0.6, 0.3)));
    _caja.getBoundingSphere(_esfera);
    _caja.getSize(_tam);
    const mitad = Math.max(_tam.y, Math.hypot(_tam.x, _tam.z) * 0.8) * 0.56;
    const distancia = mitad / Math.tan(((p.camara.fov / 2) * Math.PI) / 180);
    p.camara.position.copy(_esfera.center).addScaledVector(_dir, distancia);
    p.camara.lookAt(_esfera.center);
    p.camara.updateMatrixWorld();
    const x = (k % CELDAS) * LADO_GPU;
    const y = Math.floor(k / CELDAS) * LADO_GPU;
    p.hoja.viewport.set(x, y, LADO_GPU, LADO_GPU);
    p.hoja.scissor.set(x, y, LADO_GPU, LADO_GPU);
    renderer.setRenderTarget(p.hoja); // vuelve a leer viewport y scissor de la hoja
    renderer.clear();
    renderer.render(p.escena, p.camara);
  }

  /** Pasa la celda k de los píxeles leídos a una data URL (dando vuelta las filas y a sRGB). */
  function celdaAUrl(p: NonNullable<typeof listo>, k: number): string | null {
    const ctx = p.grande.getContext('2d');
    const chico = p.lienzo.getContext('2d');
    if (ctx === null || chico === null) return null;
    const x0 = (k % CELDAS) * LADO_GPU;
    const y0 = Math.floor(k / CELDAS) * LADO_GPU;
    const img = ctx.createImageData(LADO_GPU, LADO_GPU);
    const fila = LADO_GPU * 4;
    for (let y = 0; y < LADO_GPU; y++) {
      // WebGL lee de abajo hacia arriba: la fila de arriba de la imagen es la última de la celda.
      const origen = ((y0 + LADO_GPU - 1 - y) * LADO_HOJA + x0) * 4;
      const destino = y * fila;
      for (let x = 0; x < fila; x += 4) {
        img.data[destino + x] = A_SRGB[p.pixeles[origen + x]!]!;
        img.data[destino + x + 1] = A_SRGB[p.pixeles[origen + x + 1]!]!;
        img.data[destino + x + 2] = A_SRGB[p.pixeles[origen + x + 2]!]!;
        img.data[destino + x + 3] = p.pixeles[origen + x + 3]!;
      }
    }
    ctx.putImageData(img, 0, 0);
    chico.clearRect(0, 0, LADO, LADO);
    chico.imageSmoothingQuality = 'high';
    chico.drawImage(p.grande, 0, 0, LADO, LADO);
    return p.lienzo.toDataURL('image/png');
  }

  // Cola de pendientes: clave → qué dibujar y a quiénes avisar (≈ dict de listas en Python).
  const pendientes = new Map<string, Pendiente>();
  let programado = false;

  /** Un lote: hasta CELDAS² figuras, una sola lectura de la GPU. */
  function paso(): void {
    const lote = [...pendientes].slice(0, CELDAS * CELDAS);
    for (const [k] of lote) pendientes.delete(k);
    const p = preparar();
    // Guardar lo que usa el mapa y dejarlo igual al final (el mapa no se entera).
    const antesDestino = renderer.getRenderTarget();
    const antesColor = new Color();
    renderer.getClearColor(antesColor);
    const antesAlfa = renderer.getClearAlpha();
    const antesSombras = renderer.shadowMap.enabled;
    let leido = false;
    try {
      renderer.shadowMap.enabled = false;
      renderer.setClearColor(0x000000, 0); // fondo transparente
      lote.forEach(([, item], k) => dibujarEnCelda(p, k, item.geometria(), item.color));
      // Solo las filas usadas por el lote (la hoja se llena de abajo hacia arriba).
      const filas = Math.ceil(lote.length / CELDAS) * LADO_GPU;
      renderer.readRenderTargetPixels(p.hoja, 0, 0, LADO_HOJA, filas, p.pixeles);
      leido = true;
    } catch {
      // Sin miniatura: la ficha se queda con la inicial.
    } finally {
      renderer.setRenderTarget(antesDestino);
      renderer.setClearColor(antesColor, antesAlfa);
      renderer.shadowMap.enabled = antesSombras;
    }
    if (leido) {
      lote.forEach(([clave, item], k) => {
        const url = celdaAUrl(p, k);
        if (url === null) return;
        cache.set(clave, url);
        for (const a of item.avisar) a(url);
      });
    }
    programado = pendientes.size > 0;
    if (programado) requestAnimationFrame(paso);
  }

  /** Con modelos cargados las figuras cambian: la clave lo incluye para no mostrar la vieja. */
  function pedir(clave: string, geometria: () => BufferGeometry, color: string, alListo: AlListo): string | null {
    const k = `${modelosCargados() ? 'm' : 'c'}/${clave}`;
    const ya = cache.get(k);
    if (ya !== undefined) return ya;
    const p = pendientes.get(k);
    if (p !== undefined) p.avisar.push(alListo);
    else pendientes.set(k, { geometria, color, avisar: [alListo] });
    if (!programado) {
      programado = true;
      requestAnimationFrame(paso);
    }
    return null;
  }

  return {
    unidad: (def, detalle, color, alListo) => pedir(`u/${def.id}/${detalle ?? '-'}/${color}`, () => geometriaUnidad(def, detalle), color, alListo),
    edificio: (id, color, alListo) => pedir(`e/${id}/${color}`, () => geometriaEdificio(id), color, alListo),
  };
}
