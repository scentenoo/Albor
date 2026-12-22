// Pruebas de las funciones PURAS de src/ui/momentos.ts (etapa 6, UI3; docs/contratos.md → "Frases de
// la UI"): `textoMomento` (frase corta de cada hito, con "Tú" si es tuyo) y `fraseDecisiva` ("se decidió
// en el turno k"). No usan DOM: `listaMomentos` (que arma HTML) no se llama.
import { describe, expect, it } from 'vitest';
import { fraseDecisiva, textoMomento } from '../src/ui/momentos.ts';
import type { Ciudad, EstadoJuego, Evento, RazonDecisiva } from '../src/engine/types.ts';
import { configPartida, copia, datos, motor } from './utiles/partidas.ts';

// Estado real con 3 jugadores; los nombres se fijan aquí para no depender de los datos.
function base(): EstadoJuego {
  const e = copia(motor.crearPartida(configPartida(7, 'pequeno', 3)));
  const nombres = ['Uno', 'Dos', 'Tres'];
  e.ordenJugadores.forEach((id, k) => {
    e.jugadores[id]!.nombre = nombres[k]!;
  });
  // textoMomento solo lee `nombre` de la ciudad (cast: no hace falta la ciudad entera).
  e.ciudades['c-ilun'] = { id: 'c-ilun', nombre: 'Ilun', dueno: 'j1' } as unknown as Ciudad;
  return e;
}

/** Arma un evento con los campos de EventoBase (cast: la unión de Evento es grande). */
const ev = (turno: number, jugador: string | null, resto: Record<string, unknown>): Evento =>
  ({ turno, jugador, lugar: null, ...resto }) as unknown as Evento;

describe('textoMomento', () => {
  const e = base();
  const yo = 'j0';

  it('el estado de prueba tiene j0, j1, j2', () => {
    expect(e.ordenJugadores).toEqual(['j0', 'j1', 'j2']);
  });

  it('victoria: "Ganaste por …" si es tuya; "X ganó por …" si no', () => {
    const mia = textoMomento(datos, e, ev(30, 'j0', { tipo: 'victoria', victoria: { jugador: 'j0', via: 'ciencia', turno: 30 } }), yo);
    expect(mia).toEqual({ turno: 30, icono: 'victoria', quien: 'j0', mio: true, frase: 'Ganaste por Ciencia' });
    const otra = textoMomento(datos, e, ev(31, 'j1', { tipo: 'victoria', victoria: { jugador: 'j1', via: 'dominio', turno: 31 } }), yo);
    expect(otra).toEqual({ turno: 31, icono: 'victoria', quien: 'j1', mio: false, frase: 'Dos ganó por Dominio' });
  });

  it('ciudad capturada: tomaste / te quitó / X tomó de Y; el captor es ev.jugador', () => {
    const tomaste = textoMomento(datos, e, ev(23, 'j0', { tipo: 'ciudad-capturada', ciudad: 'c-ilun', deJugador: 'j1' }), yo);
    expect(tomaste).toMatchObject({ turno: 23, icono: 'captura', quien: 'j0', mio: true, frase: 'Tomaste Ilun de Dos' });
    const teQuito = textoMomento(datos, e, ev(24, 'j2', { tipo: 'ciudad-capturada', ciudad: 'c-ilun', deJugador: 'j0' }), yo);
    expect(teQuito).toMatchObject({ quien: 'j2', mio: true, frase: 'Tres te quitó Ilun' });
    const ajena = textoMomento(datos, e, ev(25, 'j2', { tipo: 'ciudad-capturada', ciudad: 'c-ilun', deJugador: 'j1' }), yo);
    expect(ajena).toMatchObject({ quien: 'j2', mio: false, frase: 'Tres tomó Ilun de Dos' });
    // Sin ev.jugador: el captor es el dueño de hoy (j1); ciudad que no existe → "una ciudad".
    const sinJugador = textoMomento(datos, e, ev(26, null, { tipo: 'ciudad-capturada', ciudad: 'c-ilun', deJugador: 'j2' }), yo);
    expect(sinJugador).toMatchObject({ quien: 'j1', frase: 'Dos tomó Ilun de Tres' });
    const sinCiudad = textoMomento(datos, e, ev(27, 'j1', { tipo: 'ciudad-capturada', ciudad: 'no-existe', deJugador: 'j2' }), yo);
    expect(sinCiudad?.frase).toBe('Dos tomó una ciudad de Tres');
  });

  it('jugador eliminado, cerca de ganar, guerra y paz', () => {
    expect(textoMomento(datos, e, ev(10, null, { tipo: 'jugador-eliminado', eliminado: 'j0' }), yo)).toMatchObject({ icono: 'fuera', mio: true, frase: 'Tu pueblo quedó fuera' });
    expect(textoMomento(datos, e, ev(10, null, { tipo: 'jugador-eliminado', eliminado: 'j2' }), yo)).toMatchObject({ quien: 'j2', mio: false, frase: 'Tres quedó fuera' });

    expect(textoMomento(datos, e, ev(12, null, { tipo: 'cerca-de-ganar', quien: 'j0', via: 'puntuacion', progreso: {} }), yo)).toMatchObject({ icono: 'cerca', mio: true, frase: 'Quedaste cerca de ganar por Puntuación' });
    expect(textoMomento(datos, e, ev(12, null, { tipo: 'cerca-de-ganar', quien: 'j1', via: 'dominio', progreso: {} }), yo)?.frase).toBe('Dos quedó cerca de ganar por Dominio');

    expect(textoMomento(datos, e, ev(5, null, { tipo: 'guerra-declarada', por: 'j0', contra: 'j1' }), yo)).toMatchObject({ icono: 'guerra', quien: 'j0', mio: true, frase: 'Declaraste la guerra a Dos' });
    expect(textoMomento(datos, e, ev(5, null, { tipo: 'guerra-declarada', por: 'j2', contra: 'j0' }), yo)).toMatchObject({ mio: true, frase: 'Tres te declaró la guerra' });
    expect(textoMomento(datos, e, ev(5, null, { tipo: 'guerra-declarada', por: 'j1', contra: 'j2' }), yo)).toMatchObject({ mio: false, frase: 'Dos declaró la guerra a Tres' });

    expect(textoMomento(datos, e, ev(8, null, { tipo: 'paz-firmada', entre: ['j1', 'j0'] }), yo)).toMatchObject({ icono: 'paz', mio: true, frase: 'Firmaste la paz con Dos' });
    expect(textoMomento(datos, e, ev(8, null, { tipo: 'paz-firmada', entre: ['j0', 'j2'] }), yo)?.frase).toBe('Firmaste la paz con Tres');
    expect(textoMomento(datos, e, ev(8, null, { tipo: 'paz-firmada', entre: ['j1', 'j2'] }), yo)).toMatchObject({ mio: false, frase: 'Dos y Tres firmaron la paz' });
  });

  it('compra: solo la etapa de Horizonte es un momento; las otras compras no', () => {
    const proyecto = datos.reglas.horizonte.nombre;
    expect(textoMomento(datos, e, ev(40, 'j0', { tipo: 'compra', que: 'etapa-horizonte', id: 'c-ilun', costo: 10 }), yo)).toMatchObject({ icono: 'horizonte', mio: true, frase: `Tú levantaste una etapa de ${proyecto} en Ilun` });
    expect(textoMomento(datos, e, ev(40, 'j1', { tipo: 'compra', que: 'etapa-horizonte', id: 'c-ilun', costo: 10 }), yo)?.frase).toBe(`Dos levantó una etapa de ${proyecto} en Ilun`);
    for (const que of ['unidad', 'edificio', 'mejora']) {
      expect(textoMomento(datos, e, ev(40, 'j0', { tipo: 'compra', que, id: 'x', costo: 1 }), yo)).toBeNull();
    }
  });

  it('cumbre (tecnología completada) y ciudad fundada', () => {
    const [idTec, tec] = Object.entries(datos.tecnologias)[0]!;
    expect(textoMomento(datos, e, ev(33, 'j0', { tipo: 'tecnologia-completada', tecnologia: idTec }), yo)).toMatchObject({ icono: 'cumbre', mio: true, frase: `Alcanzaste tu cumbre: ${tec.nombre}` });
    expect(textoMomento(datos, e, ev(33, 'j2', { tipo: 'tecnologia-completada', tecnologia: 'no-existe' }), yo)?.frase).toBe('Tres alcanzó su cumbre: no-existe');
    expect(textoMomento(datos, e, ev(2, 'j0', { tipo: 'ciudad-fundada', ciudad: 'c-ilun' }), yo)).toMatchObject({ icono: 'ciudad', mio: true, frase: 'Fundaste Ilun, tu primera ciudad' });
    expect(textoMomento(datos, e, ev(2, 'j1', { tipo: 'ciudad-fundada', ciudad: 'c-ilun' }), yo)?.frase).toBe('Dos fundó Ilun');
  });

  it('tipos que no son momentos → null', () => {
    for (const resto of [{ tipo: 'turno-iniciado' }, { tipo: 'ciudad-crecio', ciudad: 'c-ilun', poblacion: 3 }, { tipo: 'jugador-conocido', otro: 'j1' }]) {
      expect(textoMomento(datos, e, ev(3, 'j0', resto), yo)).toBeNull();
    }
  });

  it('el turno de la frase es el del evento, y no cambia el estado', () => {
    const antes = JSON.stringify(e);
    expect(textoMomento(datos, e, ev(17, null, { tipo: 'jugador-eliminado', eliminado: 'j1' }), yo)?.turno).toBe(17);
    expect(JSON.stringify(e)).toBe(antes);
  });
});

describe('fraseDecisiva', () => {
  const RAZONES: RazonDecisiva[] = ['lider-desde', 'cerca-de-ganar', 'victoria'];

  it('partida en curso → null', () => {
    const e = base();
    expect(e.final.estado).toBe('en-curso');
    for (const razon of RAZONES) expect(fraseDecisiva(e, { turno: 5, razon }, 'j0')).toBeNull();
  });

  it('ganaste tú: frases en segunda persona', () => {
    const e = base();
    e.final = { estado: 'terminada', ganador: 'j0', via: 'puntuacion', turno: 40 };
    expect(fraseDecisiva(e, { turno: 23, razon: 'lider-desde' }, 'j0')).toBe('Desde el turno 23, tú no soltaste el primer lugar.');
    expect(fraseDecisiva(e, { turno: 23, razon: 'cerca-de-ganar' }, 'j0')).toBe('En el turno 23, tú quedaste cerca de ganar por Puntuación.');
    // 'victoria' usa el turno de la victoria (final.turno), no el de `decisivo`.
    expect(fraseDecisiva(e, { turno: 23, razon: 'victoria' }, 'j0')).toBe('Ganaste por Puntuación en el turno 40.');
  });

  it('ganó otro: frases con su nombre (también con estado "ganada")', () => {
    const e = base();
    e.final = { estado: 'ganada', ganador: 'j2', via: 'dominio', turno: 31 };
    expect(fraseDecisiva(e, { turno: 12, razon: 'lider-desde' }, 'j0')).toBe('Desde el turno 12, Tres no soltó el primer lugar.');
    expect(fraseDecisiva(e, { turno: 12, razon: 'cerca-de-ganar' }, 'j0')).toBe('En el turno 12, Tres quedó cerca de ganar por Dominio.');
    expect(fraseDecisiva(e, { turno: 12, razon: 'victoria' }, 'j0')).toBe('Tres ganó por Dominio en el turno 31.');
    // Desde la pantalla del ganador, la misma partida se lee en segunda persona.
    expect(fraseDecisiva(e, { turno: 12, razon: 'victoria' }, 'j2')).toBe('Ganaste por Dominio en el turno 31.');
  });
});
