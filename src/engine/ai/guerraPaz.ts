// Decisiones de guerra y paz de la IA (contrato, "Diplomacia" y "API de la IA"). Solo deciden:
// las acciones las arma accionesValidas y las aplica el motor.
//   - Avisar guerra a un vecino conocido si su fuerza cerca del frente ≥ ventajaParaAvisar × la
//     del otro (o para frenar al líder); declarar en un turno siguiente si sigue conviniendo.
//   - Aceptar la paz (P5-7): si su fuerza cerca del frente es menor que la del otro, o si lleva
//     guerra.turnosParaAceptarPaz turnos o más en guerra.
import { relacion } from '../diplomacia.ts';
import { distancia } from '../hex.ts';
import { IA } from './constantes.ts';
import { fuerzasFrente, type Vista } from './vista.ts';
import type { IdJugador } from '../types.ts';

export interface Decision {
  si: boolean;
  motivo: string;
  /** true si la razón es frenar al líder (puntúa con el factor 'frenar-lider'). */
  frenar: boolean;
}

function nombre(v: Vista, o: IdJugador): string {
  return v.e.jugadores[o]?.nombre ?? o;
}

/** Turnos que lleva en guerra con `o` (0 si no están en guerra). */
export function turnosEnGuerra(v: Vista, o: IdJugador): number {
  const r = relacion(v.e, v.yo, o);
  return r !== null && r.estado === 'guerra' ? v.e.turno - r.desdeTurno : 0;
}

/** ¿Tiene `o` alguna ciudad conocida a distancia ≤ distanciaVecino de una ciudad propia? */
function esVecino(v: Vista, o: IdJugador): boolean {
  return v.ciudadesAjenas.some((c) => c.dueno === o && v.misCiudades.some((mc) => distancia(mc.posicion, c.posicion) <= IA.distanciaVecino));
}

/** ¿Quiere ir a la guerra con `o`? (sirve para avisar y, un turno después, para declarar). */
export function quiereGuerra(v: Vista, lideres: readonly IdJugador[], o: IdJugador): Decision {
  const { mia, suya } = fuerzasFrente(v, o);
  if (lideres.includes(o)) {
    // Frenar al líder: con `coordina` toda IA que lo conoce va a la vez; si no, basta no ir perdiendo.
    if (v.dif.coordina) return { si: true, motivo: `Frenar a ${nombre(v, o)}, que está cerca de ganar (todos a la vez).`, frenar: true };
    if (mia >= IA.fuerzaMinimaGuerra / 2 && mia >= IA.ventajaFrenar * suya) {
      return { si: true, motivo: `Frenar a ${nombre(v, o)}, que está cerca de ganar.`, frenar: true };
    }
  }
  const no: Decision = { si: false, motivo: '', frenar: false };
  // Una guerra a la vez (salvo frenar al líder).
  if (v.guerras.some((g) => g !== o)) return no;
  const pesoAtacar = Math.max(0.1, v.pers.pesos.atacar);
  if (v.e.turno < IA.turnoMinimoGuerra / pesoAtacar) return no;
  if (!esVecino(v, o)) return no;
  if (mia < IA.fuerzaMinimaGuerra) return no;
  if (mia < v.pers.guerra.ventajaParaAvisar * suya) return no;
  return {
    si: true,
    motivo: `Fuerza cerca del frente ${mia.toFixed(1)} contra ${suya.toFixed(1)} de ${nombre(v, o)}.`,
    frenar: false,
  };
}

/** Regla P5-7 (la misma que usa la UI para elegir la frase): ¿acepta la paz que propone `o`? */
export function aceptaPaz(v: Vista, o: IdJugador): { acepta: boolean; motivo: string } {
  const { mia, suya } = fuerzasFrente(v, o);
  if (mia < suya) return { acepta: true, motivo: `Acepta la paz: va perdiendo (${mia.toFixed(1)} contra ${suya.toFixed(1)}).` };
  const n = turnosEnGuerra(v, o);
  if (n >= v.pers.guerra.turnosParaAceptarPaz) return { acepta: true, motivo: `Acepta la paz: ${n} turnos de guerra la cansaron.` };
  return { acepta: false, motivo: `Rechaza la paz: va ganando y lleva solo ${n} turnos de guerra.` };
}

/** ¿Propone la paz a `o`? (va perdiendo claramente o la guerra ya duró; nunca al líder que frena). */
export function quierePaz(v: Vista, lideres: readonly IdJugador[], o: IdJugador): Decision {
  const no: Decision = { si: false, motivo: '', frenar: false };
  if (lideres.includes(o)) return no;
  // Sin memoria entre turnos (la IA es una función del estado): propone cada IA.cadaCuantoPaz turnos de guerra.
  const n = turnosEnGuerra(v, o);
  if (n < 1 || n % IA.cadaCuantoPaz !== 1 % IA.cadaCuantoPaz) return no;
  const { mia, suya } = fuerzasFrente(v, o);
  if (mia < IA.fraccionPerdiendo * suya) return { si: true, motivo: `Propone la paz: va perdiendo (${mia.toFixed(1)} contra ${suya.toFixed(1)}).`, frenar: false };
  if (n >= v.pers.guerra.turnosParaAceptarPaz) return { si: true, motivo: `Propone la paz tras ${n} turnos de guerra.`, frenar: false };
  return no;
}
