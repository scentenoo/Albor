// API pública del motor: `crearMotor(datos)` devuelve un objeto Motor que "recuerda" los datos
// (una closure, como una función interna de Python que usa variables de la función de afuera).
// Aquí solo se conectan las piezas; las reglas viven en partida.ts, acciones/, turno.ts, combate.ts,
// investigacion.ts, aparicion.ts, consejero.ts y (formato 6) diplomacia.ts, victorias.ts y eventos.ts.
import { accionesValidas, aplicarAccion } from './acciones/index.ts';
import { calcularCombate } from './combate.ts';
import { sugerirInvestigacion } from './consejero.ts';
import { crearPartida } from './partida.ts';
import { puntos } from './turno.ts';
import { progresoVictorias } from './victorias.ts';
import type { CrearMotor, Motor } from './types.ts';

export { VERSION_FORMATO } from './partida.ts';

export const crearMotor: CrearMotor = (datos) => {
  const motor: Motor = {
    datos,
    crearPartida: (config) => crearPartida(datos, config),
    aplicarAccion: (estado, accion) => aplicarAccion(datos, estado, accion),
    accionesValidas: (estado, jugador) => accionesValidas(datos, estado, jugador),
    // La MISMA función que usa la acción 'atacar' (combate.ts).
    preverCombate: (estado, atacante, objetivo) => calcularCombate(datos, estado, atacante, objetivo),
    sugerirInvestigacion: (estado, jugador) => sugerirInvestigacion(datos, estado, jugador),
    progresoVictorias: (estado) => progresoVictorias(datos, estado),
    puntos: (estado, jugador) => puntos(datos, estado, jugador),
  };
  return motor;
};
