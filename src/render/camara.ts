// Cámara de la maqueta: mira un punto de la mesa ("objetivo") desde arriba y en diagonal.
// La UI le pide arrastrar y acercar con coordenadas de pantalla; aquí se pasa a la mesa 3D.
import { MathUtils, PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';

/** Rectángulo de la mesa (en x y z) dentro del cual puede quedar el objetivo. */
export interface LimitesMesa {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const DISTANCIA_MIN = 5; // lo más cerca: unas 3 casillas de alto en pantalla
const ELEVACION_CERCA = MathUtils.degToRad(48); // de cerca se ve más de lado (relieve)
const ELEVACION_LEJOS = MathUtils.degToRad(66); // de lejos, más desde arriba (todo el mapa)

export class CamaraMesa {
  readonly camara = new PerspectiveCamera(40, 1, 0.1, 400);
  private objetivo = new Vector3();
  private distancia = 14;
  private distanciaMax = 60;
  private limites: LimitesMesa = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  // Plano horizontal a la altura del llano: ahí "agarra" el dedo al arrastrar.
  private readonly plano = new Plane(new Vector3(0, 1, 0), -0.1);
  private readonly rayo = new Raycaster();
  private readonly ndc = new Vector2();

  /** Se llama cada vez que la cámara cambia (para volver a dibujar). */
  alCambiar: () => void = () => {};

  configurar(limites: LimitesMesa, centro: { x: number; z: number }): void {
    this.limites = limites;
    // Lo más lejos: que quepa el mapa entero con algo de aire.
    const ancho = limites.maxX - limites.minX;
    const alto = limites.maxZ - limites.minZ;
    this.distanciaMax = Math.max(DISTANCIA_MIN * 2, Math.max(ancho, alto) * 1.25);
    this.distancia = Math.min(15, this.distanciaMax);
    this.objetivo.set(centro.x, 0, centro.z);
    this.aplicar();
  }

  /** Lleva la vista a un punto de la mesa sin cambiar el zoom (p. ej. a la siguiente unidad). */
  centrar(x: number, z: number): void {
    this.objetivo.set(x, 0, z);
    this.aplicar();
  }

  ajustarAspecto(ancho: number, alto: number): void {
    this.camara.aspect = ancho / Math.max(1, alto);
    this.camara.updateProjectionMatrix();
    this.aplicar();
  }

  /** Arrastre: el punto de la mesa que estaba bajo (x0, y0) pasa a quedar bajo (x1, y1). */
  arrastrar(x0: number, y0: number, x1: number, y1: number, ancho: number, alto: number): void {
    const antes = this.puntoEnMesa(x0, y0, ancho, alto);
    const ahora = this.puntoEnMesa(x1, y1, ancho, alto);
    if (antes === null || ahora === null) return;
    this.objetivo.add(antes.sub(ahora));
    this.aplicar();
  }

  /** Zoom hacia el punto (x, y) de la pantalla: factor > 1 acerca, < 1 aleja. */
  acercar(x: number, y: number, factor: number, ancho: number, alto: number): void {
    const antes = this.puntoEnMesa(x, y, ancho, alto);
    this.distancia = MathUtils.clamp(this.distancia / factor, DISTANCIA_MIN, this.distanciaMax);
    this.aplicar(false);
    const ahora = this.puntoEnMesa(x, y, ancho, alto);
    // Corrige el objetivo para que lo que estaba bajo los dedos siga ahí.
    if (antes !== null && ahora !== null) this.objetivo.add(antes.sub(ahora));
    this.aplicar();
  }

  /** Dónde corta la mesa (a la altura del llano) el rayo que sale de (x, y) en píxeles. */
  puntoEnMesa(x: number, y: number, ancho: number, alto: number): Vector3 | null {
    this.prepararRayo(x, y, ancho, alto);
    return this.rayo.ray.intersectPlane(this.plano, new Vector3());
  }

  /** Raycaster listo para (x, y) en píxeles (lo usa el mapa para saber qué casilla se tocó). */
  prepararRayo(x: number, y: number, ancho: number, alto: number): Raycaster {
    // Coordenadas normalizadas: -1..1 de izquierda a derecha y de abajo hacia arriba.
    this.ndc.set((x / ancho) * 2 - 1, -(y / alto) * 2 + 1);
    this.rayo.setFromCamera(this.ndc, this.camara);
    return this.rayo;
  }

  /** Recalcula la posición de la cámara desde objetivo y distancia (con límites). */
  private aplicar(avisar = true): void {
    const l = this.limites;
    this.objetivo.x = MathUtils.clamp(this.objetivo.x, l.minX, l.maxX);
    this.objetivo.z = MathUtils.clamp(this.objetivo.z, l.minZ, l.maxZ);
    this.objetivo.y = 0;
    // t = 0 de cerca, 1 de lejos: la inclinación cambia suave con el zoom.
    const t = (this.distancia - DISTANCIA_MIN) / Math.max(1e-6, this.distanciaMax - DISTANCIA_MIN);
    const elevacion = MathUtils.lerp(ELEVACION_CERCA, ELEVACION_LEJOS, t);
    this.camara.position.set(
      this.objetivo.x,
      this.distancia * Math.sin(elevacion),
      this.objetivo.z + this.distancia * Math.cos(elevacion),
    );
    this.camara.lookAt(this.objetivo);
    this.camara.updateMatrixWorld();
    if (avisar) this.alCambiar();
  }
}
