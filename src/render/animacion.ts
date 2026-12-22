// Animaciones cortas de eventos (solo visuales: nunca cambian el estado ni lo previsto en combate):
// salto al moverse, embestida al atacar, rebote al aparecer o construirse, y una chispa sobre lo
// golpeado. Mueven solo las pocas instancias afectadas (setMatrixAt de 1 a 3 piezas por evento);
// la respiración y el oleaje siguen en el shader. Con ?olas=0 no se crean (todo en reposo).
import { InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';

export type TipoAnimacion = 'salto' | 'golpe' | 'rebote' | 'sacudida' | 'chispa';

/** Una instancia que hay que animar (la registra mapa3d al rearmar). */
export interface Animacion {
  tipo: TipoAnimacion;
  malla: InstancedMesh;
  indice: number;
  /** Matriz de reposo (la que puso el rearmado). */
  base: Matrix4;
  /** Salto: de dónde viene (en el mundo). Golpe: hacia dónde embiste (dirección unitaria en xz). */
  vector?: Vector3;
  duracion: number;
  /** Segundos del reloj en que empezó (se fija en el primer cuadro). */
  inicio: number | null;
}

const DURACION: Record<TipoAnimacion, number> = { salto: 0.42, golpe: 0.36, rebote: 0.5, sacudida: 0.3, chispa: 0.4 };

const _p = new Vector3();
const _q = new Quaternion();
const _s = new Vector3();
const _m = new Matrix4();

/** Salida rápida con un poco de sobrepaso (0 → 1.1 → 1), para el rebote. */
function sobrepaso(t: number): number {
  const c = 2.2;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
}

export interface Animador {
  agregar(tipo: TipoAnimacion, malla: InstancedMesh, indice: number, vector?: Vector3): void;
  /** Avanza al tiempo `ahora` (segundos). Devuelve true si queda alguna en curso. */
  avanzar(ahora: number): boolean;
  /** Se olvida de todo (al rearmar, las mallas viejas ya no existen). */
  limpiar(): void;
  hayAlgo(): boolean;
}

export function crearAnimador(): Animador {
  let lista: Animacion[] = [];

  function aplicar(a: Animacion, t: number): void {
    a.base.decompose(_p, _q, _s);
    const sx = _s.x;
    const sy = _s.y;
    const sz = _s.z;
    switch (a.tipo) {
      case 'salto': {
        // Parábola de `vector` (origen) al lugar nuevo, con estirón al despegar y aplastón al caer.
        const v = a.vector ?? _p;
        const x = v.x + (_p.x - v.x) * t;
        const z = v.z + (_p.z - v.z) * t;
        const y = v.y + (_p.y - v.y) * t + Math.sin(Math.PI * t) * 0.28;
        const k = t < 0.15 ? 1 + t * 1.2 : t > 0.85 ? 1 - (t - 0.85) * 2.2 : 1.12 - (t - 0.15) * 0.17;
        _p.set(x, y, z);
        _s.set(sx / Math.sqrt(k), sy * k, sz / Math.sqrt(k)); // el volumen no cambia
        break;
      }
      case 'golpe': {
        // Embiste hacia el objetivo y vuelve: avanza rápido (0..0.35) y regresa despacio.
        const d = a.vector ?? new Vector3(0, 0, -1);
        const f = t < 0.35 ? t / 0.35 : 1 - (t - 0.35) / 0.65;
        const e = Math.sin((f * Math.PI) / 2) * 0.24;
        _p.x += d.x * e;
        _p.z += d.z * e;
        _p.y += Math.sin(f * Math.PI) * 0.04;
        break;
      }
      case 'rebote': {
        const k = Math.max(0.01, sobrepaso(t));
        _s.set(sx * k, sy * k, sz * k);
        break;
      }
      case 'sacudida': {
        // Lo golpeado tiembla de lado y se agacha un poco.
        const amortigua = 1 - t;
        _p.x += Math.sin(t * Math.PI * 7) * 0.035 * amortigua;
        _s.set(sx, sy * (1 - 0.12 * Math.sin(Math.PI * t)), sz);
        break;
      }
      case 'chispa': {
        // Estrella que crece y se apaga sobre lo golpeado (antes de empezar está en escala 0).
        const k = Math.sin(Math.PI * t) * 1.2;
        _s.set(sx * k, sy * k, sz * k);
        break;
      }
    }
    _m.compose(_p, _q, _s);
    a.malla.setMatrixAt(a.indice, _m);
    a.malla.instanceMatrix.needsUpdate = true;
  }

  return {
    agregar(tipo, malla, indice, vector) {
      const base = new Matrix4();
      malla.getMatrixAt(indice, base);
      const a: Animacion = { tipo, malla, indice, base, vector, duracion: DURACION[tipo], inicio: null };
      // Mientras no empieza, ya se muestra en su primer momento (sin un cuadro "en reposo" antes).
      aplicar(a, 0);
      // La pieza sale de su lugar: que no la descarte por "fuera de cámara" con la esfera vieja.
      malla.frustumCulled = false;
      lista.push(a);
    },
    avanzar(ahora) {
      const siguen: Animacion[] = [];
      for (const a of lista) {
        a.inicio ??= ahora; // ??= : asigna solo si es null
        const t = Math.min(1, (ahora - a.inicio) / a.duracion);
        aplicar(a, t);
        if (t < 1) siguen.push(a);
        else {
          // Vuelve exacto al reposo (la chispa, a escala 0: escondida).
          a.malla.setMatrixAt(a.indice, a.tipo === 'chispa' ? _m.makeScale(0, 0, 0) : a.base);
          a.malla.instanceMatrix.needsUpdate = true;
        }
      }
      lista = siguen;
      return lista.length > 0;
    },
    limpiar() {
      lista = [];
    },
    hayAlgo: () => lista.length > 0,
  };
}
