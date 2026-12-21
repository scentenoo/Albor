// fundar-ciudad (docs/contratos.md → "Fundar") (P-10: también en montaña).
import { bandaDe, casillaEn, crearCiudad, evento, terrenoDe } from '../comun.ts';
import { distancia, indiceDeHex } from '../hex.ts';
import { idsOrdenados, tiene, type Datos, type Estado } from '../util.ts';
import type { AccionFundarCiudad, EstadoJuego, Evento } from '../types.ts';

/** Bandas donde se puede fundar (decisión de Samir: montaña también). */
const BANDAS_FUNDAR: readonly string[] = ['llano', 'colina', 'montana'];

export function validarFundar(datos: Datos, estado: Estado, a: AccionFundarCiudad): string | null {
  if (!tiene(estado.unidades, a.unidad)) return 'Esa unidad no existe.';
  const u = estado.unidades[a.unidad]!;
  if (u.dueno !== a.jugador) return 'Esa unidad no es tuya.';
  if (!tiene(datos.unidades, u.tipo) || datos.unidades[u.tipo]!.puedeFundar !== true) return 'Esta unidad no puede fundar ciudades.';
  if (u.movimientosRestantes <= 0) return 'A esta unidad no le queda movimiento este turno.';
  const cas = casillaEn(estado, u.mundo, u.posicion);
  if (cas === null) return 'La unidad está fuera del mapa.';
  const t = terrenoDe(datos, cas);
  if (t === null || t.esAgua) return 'No se puede fundar en el agua.';
  const banda = bandaDe(t);
  if (banda === null || !BANDAS_FUNDAR.includes(banda)) return 'Aquí no se puede fundar (solo llano, colina o montaña).';
  if (cas.dueno !== null && cas.dueno !== a.jugador) return 'Esa casilla es territorio de otro jugador.';
  const minimo = datos.reglas.distanciaMinimaCiudades;
  for (const id of idsOrdenados(estado.ciudades)) {
    const c = estado.ciudades[id]!;
    if (c.mundo === u.mundo && distancia(c.posicion, u.posicion) < minimo) {
      return `Hay una ciudad demasiado cerca (${c.nombre}); hace falta distancia ${minimo} o más.`;
    }
  }
  const m = estado.mundos[u.mundo]!;
  for (const c of m.casillas) {
    if (c.asentamiento !== null && distancia(c.hex, u.posicion) < minimo) {
      return `Hay un asentamiento libre demasiado cerca (${c.asentamiento.nombre}); hace falta distancia ${minimo} o más.`;
    }
  }
  if (indiceDeHex(m, u.posicion) === null) return 'La unidad está fuera del mapa.';
  return null;
}

export function ejecutarFundar(datos: Datos, estado: EstadoJuego, a: AccionFundarCiudad, eventos: Evento[]): void {
  const u = estado.unidades[a.unidad]!;
  const ciudad = crearCiudad(datos, estado, a.jugador, u.mundo, u.posicion, {
    fundador: a.jugador,
    poblacion: datos.reglas.poblacionInicialCiudad,
    fraccionVida: 1,
  });
  delete estado.unidades[u.id]; // el colono se consume (≈ del d[clave])
  eventos.push(evento(estado, a.jugador, { mundo: ciudad.mundo, hex: ciudad.posicion }, { tipo: 'ciudad-fundada', ciudad: ciudad.id }));
}
