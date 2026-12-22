// Pruebas de src/ui/guardado.ts (etapa 6; docs/contratos.md → "Guardado") sin navegador real:
// `localStorage`, `document` y `window` se reemplazan por objetos falsos con vi.stubGlobal (pone una
// variable global solo durante la prueba; vi.unstubAllGlobals la quita). Viniendo de Python: parecido
// a unittest.mock.patch sobre un módulo global.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CLAVE_PARTIDA_AUTO,
  crearGuardadoAuto,
  escribirPartida,
  guardadoPermitido,
  leerPartidaGuardada,
  TEXTO_NO_SE_GUARDO,
} from '../src/ui/guardado.ts';
import { serializar } from '../src/engine/guardado.ts';
import type { EstadoJuego, SoloLectura } from '../src/engine/types.ts';
import { configPartida, copia, datos, motor } from './utiles/partidas.ts';

/** localStorage falso: un Map de texto a texto. `lleno` hace que setItem lance como Safari con cuota llena. */
class RanuraFalsa {
  datos = new Map<string, string>();
  lleno = false;
  escrituras = 0;
  getItem(k: string): string | null {
    return this.datos.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.escrituras++;
    if (this.lleno) throw Object.assign(new Error('cuota llena'), { name: 'QuotaExceededError' });
    this.datos.set(k, v);
  }
  removeItem(k: string): void {
    this.datos.delete(k);
  }
}

const partida = (): SoloLectura<EstadoJuego> => motor.crearPartida(configPartida(3, 'pequeno', 2));

let ranura: RanuraFalsa;
beforeEach(() => {
  ranura = new RanuraFalsa();
  vi.stubGlobal('localStorage', ranura);
  // console.warn de "no pude guardar": se calla para no ensuciar la salida (y se puede revisar).
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('escribirPartida y leerPartidaGuardada', () => {
  it('ranura vacía → ninguna; texto vacío → ninguna', () => {
    expect(leerPartidaGuardada(datos)).toEqual({ tipo: 'ninguna' });
    ranura.datos.set(CLAVE_PARTIDA_AUTO, '');
    expect(leerPartidaGuardada(datos)).toEqual({ tipo: 'ninguna' });
  });

  it('guardar y leer: una sola clave con serializar(estado); se lee como "seguir" con el mismo estado', () => {
    const e = partida();
    expect(escribirPartida(e)).toBe(true);
    expect([...ranura.datos.keys()]).toEqual([CLAVE_PARTIDA_AUTO]);
    expect(ranura.datos.get(CLAVE_PARTIDA_AUTO)).toBe(serializar(e));
    const r = leerPartidaGuardada(datos);
    expect(r.tipo).toBe('seguir');
    if (r.tipo !== 'seguir') return; // estrecha el tipo para tsc
    expect(r.aviso).toBeNull();
    expect(JSON.stringify(r.estado)).toBe(JSON.stringify(e));
    // Y la partida leída sigue igual que la original al terminar el turno.
    const a = motor.aplicarAccion(e, { tipo: 'terminar-turno', jugador: e.jugadorActivo });
    const b = motor.aplicarAccion(r.estado, { tipo: 'terminar-turno', jugador: e.jugadorActivo });
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });

  it('una partida terminada se lee como "terminada"', () => {
    const e = copia(partida());
    e.final = { estado: 'terminada', ganador: 'j0', via: 'puntuacion', turno: 1 };
    expect(escribirPartida(e)).toBe(true);
    expect(leerPartidaGuardada(datos).tipo).toBe('terminada');
  });

  it('guardar otra vez pisa la misma ranura', () => {
    const e1 = partida();
    const e2 = motor.crearPartida(configPartida(4, 'pequeno', 2));
    escribirPartida(e1);
    escribirPartida(e2);
    expect(ranura.datos.size).toBe(1);
    expect(ranura.datos.get(CLAVE_PARTIDA_AUTO)).toBe(serializar(e2));
  });

  it('texto dañado → rechazada con el motivo del contrato, y la ranura NO se borra', () => {
    ranura.datos.set(CLAVE_PARTIDA_AUTO, '{esto no es json');
    expect(leerPartidaGuardada(datos)).toEqual({ tipo: 'rechazada', motivo: 'La partida guardada está dañada y no se puede abrir.' });
    expect(ranura.datos.get(CLAVE_PARTIDA_AUTO)).toBe('{esto no es json');
  });

  it('cuota llena: escribirPartida devuelve false y no lanza', () => {
    ranura.lleno = true;
    expect(() => escribirPartida(partida())).not.toThrow();
    expect(escribirPartida(partida())).toBe(false);
    expect(ranura.datos.size).toBe(0);
    expect(console.warn).toHaveBeenCalled();
  });

  it('sin localStorage (no existe) o que lanza al tocarlo: no lanza; leer → ninguna, escribir → false', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(leerPartidaGuardada(datos)).toEqual({ tipo: 'ninguna' });
    expect(escribirPartida(partida())).toBe(false);

    const rota = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('SecurityError');
      },
    };
    vi.stubGlobal('localStorage', rota);
    expect(() => leerPartidaGuardada(datos)).not.toThrow();
    expect(leerPartidaGuardada(datos)).toEqual({ tipo: 'ninguna' });
    expect(escribirPartida(partida())).toBe(false);
  });
});

describe('guardadoPermitido (parámetros de prueba en la dirección)', () => {
  const p = (q: string): boolean => guardadoPermitido(new URLSearchParams(q));

  it('sin parámetros o solo de dibujo → se guarda', () => {
    expect(p('')).toBe(true);
    expect(p('?fps=1&dpr=2&aa=0&niebla=1&sombras=0&olas=0')).toBe(true);
  });

  it('cualquier parámetro de prueba (o desconocido) → no se lee ni se guarda', () => {
    for (const q of ['?pueblo=x', '?semilla=3', '?tamano=mediano', '?rivales=2', '?dificultad=facil', '?demo', '?vitrina=1', '?panel=1', '?revelar=1', '?vista=x', '?otra=1', '?fps=1&semilla=2']) {
      expect(p(q), q).toBe(false);
    }
  });
});

describe('crearGuardadoAuto', () => {
  /** document y window falsos que guardan los manejadores de eventos para llamarlos a mano. */
  function navegadorFalso() {
    const manejadores = new Map<string, (() => void)[]>();
    const agregar = (tipo: string, f: () => void): void => {
      manejadores.set(tipo, [...(manejadores.get(tipo) ?? []), f]);
    };
    const doc = { visibilityState: 'visible', addEventListener: agregar };
    vi.stubGlobal('document', doc);
    vi.stubGlobal('window', { addEventListener: agregar });
    const disparar = (tipo: string): void => {
      for (const f of manejadores.get(tipo) ?? []) f();
    };
    return { doc, disparar };
  }

  it('guardar escribe; si falla avisa UNA sola vez por partida (nuevaPartida lo rearma)', () => {
    navegadorFalso();
    const avisos: string[] = [];
    const g = crearGuardadoAuto(() => null, (t) => avisos.push(t));
    const e = partida();
    g.guardar(e);
    expect(ranura.datos.get(CLAVE_PARTIDA_AUTO)).toBe(serializar(e));
    expect(avisos).toEqual([]);

    ranura.lleno = true;
    expect(() => g.guardar(e)).not.toThrow();
    g.guardar(e);
    g.guardar(e);
    expect(avisos).toEqual([TEXTO_NO_SE_GUARDO]);
    expect(ranura.escrituras).toBe(4); // se sigue intentando, solo el aviso es único

    g.nuevaPartida();
    g.guardar(e);
    expect(avisos).toEqual([TEXTO_NO_SE_GUARDO, TEXTO_NO_SE_GUARDO]);
  });

  it('al esconderse la página (visibilitychange hidden o pagehide) guarda el estado actual; sin partida, nada', () => {
    const { doc, disparar } = navegadorFalso();
    let actual: SoloLectura<EstadoJuego> | null = null;
    crearGuardadoAuto(() => actual, () => {});

    disparar('pagehide');
    expect(ranura.escrituras).toBe(0);

    actual = partida();
    disparar('visibilitychange'); // sigue visible: no guarda
    expect(ranura.escrituras).toBe(0);
    doc.visibilityState = 'hidden';
    disparar('visibilitychange');
    expect(ranura.datos.get(CLAVE_PARTIDA_AUTO)).toBe(serializar(actual));

    const otra = motor.crearPartida(configPartida(5, 'pequeno', 2));
    actual = otra;
    disparar('pagehide');
    expect(ranura.datos.get(CLAVE_PARTIDA_AUTO)).toBe(serializar(otra));
  });
});
