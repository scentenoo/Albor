// expandir-frontera, especializar, investigar y sumar-asentamiento
// (docs/contratos.md → "Frontera, especialización, investigación, asentamientos").
import { casillaEn, crearCiudad, evento, tomarTerritorio, unidadEn } from '../comun.ts';
import { distancia } from '../hex.ts';
import { nivelNiebla } from '../niebla.ts';
import { esLugar, idsOrdenados, tiene, type Datos, type Estado } from '../util.ts';
import type {
  AccionEspecializar,
  AccionExpandirFrontera,
  AccionInvestigar,
  AccionSumarAsentamiento,
  EstadoJuego,
  Evento,
  RadioTerritorio,
} from '../types.ts';

// ---------------------------------------------------------------------------
// Frontera
// ---------------------------------------------------------------------------

/** Radio máximo del territorio (lo fija el tipo RadioTerritorio = 1 | 2 | 3). */
const RADIO_MAXIMO = 3;

export function validarExpandir(datos: Datos, estado: Estado, a: AccionExpandirFrontera): string | null {
  if (!tiene(estado.ciudades, a.ciudad)) return 'Esa ciudad no existe.';
  const c = estado.ciudades[a.ciudad]!;
  if (c.dueno !== a.jugador) return 'Esa ciudad no es tuya.';
  if (c.radioTerritorio >= RADIO_MAXIMO) return `${c.nombre} ya tiene el territorio más grande.`;
  const costo = datos.reglas.costoCulturaRadio[c.radioTerritorio + 1];
  if (costo === undefined) return 'Falta el costo de cultura de ese radio en las reglas.';
  const cultura = estado.jugadores[a.jugador]!.cultura;
  if (cultura < costo) return `No alcanza la cultura: cuesta ${costo} y tienes ${cultura}.`;
  return null;
}

export function ejecutarExpandir(datos: Datos, estado: EstadoJuego, a: AccionExpandirFrontera, eventos: Evento[]): void {
  const c = estado.ciudades[a.ciudad]!;
  const radio = (c.radioTerritorio + 1) as RadioTerritorio; // validado: radio < 3, así que el nuevo es 2 o 3
  estado.jugadores[a.jugador]!.cultura -= datos.reglas.costoCulturaRadio[radio]!;
  c.radioTerritorio = radio;
  tomarTerritorio(estado, c, radio);
  eventos.push(evento(estado, a.jugador, { mundo: c.mundo, hex: c.posicion }, { tipo: 'frontera-expandida', ciudad: c.id, radio }));
}

// ---------------------------------------------------------------------------
// Especializar
// ---------------------------------------------------------------------------

export function validarEspecializar(datos: Datos, estado: Estado, a: AccionEspecializar): string | null {
  if (!tiene(estado.ciudades, a.ciudad)) return 'Esa ciudad no existe.';
  const c = estado.ciudades[a.ciudad]!;
  if (c.dueno !== a.jugador) return 'Esa ciudad no es tuya.';
  if (c.especializacion !== null) return `${c.nombre} ya eligió su camino.`;
  const primerNivel = datos.reglas.nivelesEspecializacion[0];
  if (primerNivel === undefined || c.nivel < primerNivel) return `${c.nombre} se especializa al llegar a nivel ${primerNivel ?? '?'}.`;
  if (!tiene(datos.especializaciones, a.especializacion)) return `La especialización '${String(a.especializacion)}' no existe.`;
  return null;
}

export function ejecutarEspecializar(_datos: Datos, estado: EstadoJuego, a: AccionEspecializar, eventos: Evento[]): void {
  const c = estado.ciudades[a.ciudad]!;
  c.especializacion = a.especializacion;
  eventos.push(
    evento(estado, a.jugador, { mundo: c.mundo, hex: c.posicion }, { tipo: 'ciudad-especializada', ciudad: c.id, especializacion: a.especializacion }),
  );
}

// ---------------------------------------------------------------------------
// Investigar (etapa 3: solo tronco, sin aparición ni inspiración)
// ---------------------------------------------------------------------------

export function validarInvestigar(datos: Datos, estado: Estado, a: AccionInvestigar): string | null {
  if (!tiene(datos.tecnologias, a.tecnologia)) return `La tecnología '${String(a.tecnologia)}' no existe.`;
  const t = datos.tecnologias[a.tecnologia]!;
  const j = estado.jugadores[a.jugador]!;
  if (j.tecnologiasConocidas.includes(t.id)) return `Ya conoces ${t.nombre}.`;
  if (j.investigacionActual === t.id) return `Ya estás investigando ${t.nombre}.`;
  if (t.capa !== 'tronco') return `${t.nombre} todavía no se puede investigar (llega en la etapa 4).`;
  const falta = t.requisitos.find((r) => !j.tecnologiasConocidas.includes(r));
  if (falta !== undefined) return `Antes hace falta ${tiene(datos.tecnologias, falta) ? datos.tecnologias[falta]!.nombre : falta}.`;
  return null;
}

export function ejecutarInvestigar(_datos: Datos, estado: EstadoJuego, a: AccionInvestigar): void {
  // Cambiar no pierde nada (P-13): la barra de ciencia es una sola.
  estado.jugadores[a.jugador]!.investigacionActual = a.tecnologia;
}

// ---------------------------------------------------------------------------
// Sumar asentamiento (P-11)
// ---------------------------------------------------------------------------

export function validarSumar(datos: Datos, estado: Estado, a: AccionSumarAsentamiento): string | null {
  if (!esLugar(a.lugar)) return 'El lugar no es una casilla válida.';
  if (a.via !== 'cultura' && a.via !== 'oro') return 'Solo se suma con cultura o con oro.';
  const cas = casillaEn(estado, a.lugar.mundo, a.lugar.hex);
  if (cas === null) return 'Esa casilla está fuera del mapa.';
  if (cas.asentamiento === null) return 'No hay un asentamiento libre en esa casilla.';
  if (nivelNiebla(estado, a.jugador, a.lugar) !== 2) return 'No ves ese asentamiento.';
  const alcance = datos.reglas.distanciaSumarAsentamiento;
  const cerca = idsOrdenados(estado.unidades).some((id) => {
    const u = estado.unidades[id]!;
    return u.dueno === a.jugador && u.mundo === a.lugar.mundo && distancia(u.posicion, a.lugar.hex) <= alcance;
  });
  if (!cerca) return `Hace falta una unidad tuya a distancia ${alcance} o menos del asentamiento.`;
  const costo = datos.reglas.costoSumarAsentamiento[a.via];
  const j = estado.jugadores[a.jugador]!;
  const tengo = a.via === 'oro' ? j.oro : j.cultura;
  if (tengo < costo) return `No alcanza ${a.via === 'oro' ? 'el oro' : 'la cultura'}: cuesta ${costo} y tienes ${tengo}.`;
  // Resguardo: la casilla del asentamiento nunca tiene unidad (no se puede entrar), pero se revisa.
  if (unidadEn(estado, a.lugar.mundo, a.lugar.hex) !== null) return 'Hay una unidad en esa casilla.';
  return null;
}

export function ejecutarSumar(datos: Datos, estado: EstadoJuego, a: AccionSumarAsentamiento, eventos: Evento[]): void {
  const j = estado.jugadores[a.jugador]!;
  const costo = datos.reglas.costoSumarAsentamiento[a.via];
  if (a.via === 'oro') j.oro -= costo;
  else j.cultura -= costo;
  const asent = casillaEn(estado, a.lugar.mundo, a.lugar.hex)!.asentamiento!;
  const ciudad = crearCiudad(datos, estado, a.jugador, a.lugar.mundo, a.lugar.hex, {
    fundador: null,
    nombre: asent.nombre,
    poblacion: asent.poblacion,
    fraccionVida: 1,
  });
  eventos.push(evento(estado, a.jugador, a.lugar, { tipo: 'asentamiento-sumado', asentamiento: asent.id, ciudad: ciudad.id }));
}
