// Lo que va dentro de las tarjetas: casilla, unidad, ciudad y previsión de combate.
// Nada se calcula a mano: lo que se puede hacer sale de `accionesValidas`, los precios de
// `costoCompra`, lo que rinde de `rendimientoCasilla`/`rendimientoCiudad` y el combate de
// `preverCombate`. Un botón apagado se puede tocar: el motor dice por qué no (aviso).
import { distancia, hexesEnRadio, igualHex, indiceDeHex } from '../engine/hex.ts';
import { costoCompra, rendimientoCasilla, rendimientoCiudad, vidaMaxCiudad } from '../engine/rendimiento.ts';
import type {
  Accion,
  Casilla,
  CategoriaRecurso,
  Ciudad,
  DatosJuego,
  Especializacion,
  EstadoJuego,
  EstadoNiebla,
  Hex,
  IdJugador,
  PrevisionCombatePosible,
  SoloLectura,
  Unidad,
  ViaSumarAsentamiento,
} from '../engine/types.ts';
import { barra, boton, chipsRendimiento, el, fila, plural, porcentaje } from './dom.ts';
import { nombreTecnologia, nombreUnidad } from './textos.ts';

/** Todo lo que necesita una tarjeta para armarse. */
export interface Contexto {
  readonly datos: SoloLectura<DatosJuego>;
  readonly estado: SoloLectura<EstadoJuego>;
  readonly yo: IdJugador;
  /** accionesValidas del jugador de la pantalla (vacío si no es su turno o terminó). */
  readonly validas: readonly Accion[];
  /** Manda la acción al motor; si la rechaza, se muestra el motivo. */
  hacer(accion: Accion): void;
}

/** Record con todas las categorías: si la unión crece, tsc avisa aquí. */
const TEXTO_CATEGORIA: Record<CategoriaRecurso, string> = {
  basico: 'Básico',
  estrategico: 'Estratégico',
  lujo: 'Lujo',
  'natural-unico': 'Único',
};

const VIAS: readonly ViaSumarAsentamiento[] = ['cultura', 'oro'];
const ESPECIALIZACIONES: readonly Especializacion[] = ['forja', 'academia'];

/** Igualdad profunda sin importar el orden de las claves (las acciones son JSON chico). */
function igual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => igual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

export function esValida(validas: readonly Accion[], accion: Accion): boolean {
  return validas.some((v) => v.tipo === accion.tipo && igual(v, accion));
}

// --- Casilla ---------------------------------------------------------------------------------

function seccion(titulo: string): HTMLElement {
  return el('h3', 'tarjeta-seccion', titulo);
}

/** Botones para sumar un asentamiento (por cultura o por oro). */
function botonesSumar(ctx: Contexto, mundo: string, hex: Hex): HTMLElement[] {
  const costos = ctx.datos.reglas.costoSumarAsentamiento;
  return VIAS.map((via) => {
    const accion: Accion = { tipo: 'sumar-asentamiento', jugador: ctx.yo, lugar: { mundo, hex: { q: hex.q, r: hex.r } }, via };
    const precio = via === 'cultura' ? `${costos.cultura} de cultura` : `${costos.oro} de oro`;
    return boton('Sumar asentamiento', precio, esValida(ctx.validas, accion), () => ctx.hacer(accion));
  });
}

export function contenidoCasilla(ctx: Contexto, mundo: string, indice: number, niebla: Exclude<EstadoNiebla, 0>): Node[] {
  const { datos, estado } = ctx;
  const m = estado.mundos[mundo];
  const c: SoloLectura<Casilla> | undefined = m?.casillas[indice];
  if (m === undefined || c === undefined) return [];
  const salida: Node[] = [];
  const t = datos.terrenos[c.terreno];
  salida.push(el('h2', 'tarjeta-titulo', t?.nombre ?? c.terreno));
  if (niebla === 1) salida.push(el('div', 'tarjeta-nota', 'Visto antes'));

  // Desde la etapa 3 el rendimiento viene del motor (suma el río y, si hay dueño visible, sus efectos).
  const dueno = niebla === 2 && c.dueno !== null ? (estado.jugadores[c.dueno] ?? null) : null;
  salida.push(chipsRendimiento(rendimientoCasilla(datos, c, dueno)));
  if (t !== undefined) {
    salida.push(fila('Defensa', porcentaje(t.defensa)));
    salida.push(fila('Movimiento', t.transitable ? `cuesta ${t.costoMovimiento}` : 'no se puede entrar'));
  }
  if (c.rio) salida.push(fila('Río', '+1 comida'));
  if (c.recurso !== null) {
    const r = datos.recursos[c.recurso];
    salida.push(fila('Recurso', r !== undefined ? `${r.nombre} (${TEXTO_CATEGORIA[r.categoria]})` : c.recurso));
  }

  // Con niebla 1 no se muestra lo que puede haber cambiado desde que se vio.
  if (niebla === 2) {
    if (c.mejora !== null) salida.push(fila('Mejora', datos.mejoras[c.mejora]?.nombre ?? c.mejora));
    if (c.vestigio !== null) salida.push(fila('Vestigio', 'hay algo aquí'));
    if (dueno !== null) salida.push(fila('Territorio', dueno.id === ctx.yo ? 'tuyo' : dueno.nombre));
    const ciudad = Object.values(estado.ciudades).find((ci) => ci.mundo === mundo && igualHex(ci.posicion, c.hex));
    if (ciudad !== undefined) salida.push(fila('Ciudad', `${ciudad.nombre} · población ${ciudad.poblacion}`));
    const unidad = Object.values(estado.unidades).find((u) => u.mundo === mundo && igualHex(u.posicion, c.hex));
    if (unidad !== undefined && unidad.dueno !== ctx.yo) {
      salida.push(fila(nombreUnidad(datos, unidad.tipo), `vida ${unidad.vida}`));
    }
    if (c.asentamiento !== null) {
      salida.push(seccion(`Asentamiento ${c.asentamiento.nombre}`));
      salida.push(fila('Población', String(c.asentamiento.poblacion)));
      salida.push(fila('Vida', `${c.asentamiento.vida}/${datos.reglas.vidaAsentamiento}`));
      salida.push(
        el('div', 'tarjeta-nota', `Acerca una unidad (a ${datos.reglas.distanciaSumarAsentamiento} casilla) para sumarlo, o atácalo.`),
      );
      salida.push(...botonesSumar(ctx, mundo, c.hex));
    }
    // Mejoras en casillas propias (no en el centro de una ciudad).
    if (c.dueno === ctx.yo && ciudad === undefined && c.mejora === null) {
      const posibles = Object.values(datos.mejoras).filter((mej) => mej.terrenos.includes(c.terreno));
      if (posibles.length > 0) salida.push(seccion('Mejorar la casilla'));
      for (const mej of posibles) {
        const accion: Accion = { tipo: 'comprar-mejora', jugador: ctx.yo, lugar: { mundo, hex: { q: c.hex.q, r: c.hex.r } }, mejora: mej.id };
        const precio = costoCompra(datos, estado, ctx.yo, c.ciudadDuena, 'mejora', mej.id) ?? mej.costoOro;
        const extra = Object.entries(mej.rendimiento)
          .map(([k, v]) => `+${v} ${k}`)
          .join(', ');
        salida.push(boton(mej.nombre, `${precio} de oro · ${extra}`, esValida(ctx.validas, accion), () => ctx.hacer(accion)));
      }
    }
  }
  return salida;
}

// --- Unidad ----------------------------------------------------------------------------------

/** Destinos y objetivos de una unidad, tomados de accionesValidas (índices de casilla). */
export function opcionesUnidad(ctx: Contexto, u: SoloLectura<Unidad>): { mover: number[]; atacar: number[] } {
  const m = ctx.estado.mundos[u.mundo];
  const mover: number[] = [];
  const atacar: number[] = [];
  if (m === undefined) return { mover, atacar };
  for (const a of ctx.validas) {
    if (a.tipo === 'mover-unidad' && a.unidad === u.id) {
      const i = indiceDeHex(m, a.destino);
      if (i !== null) mover.push(i);
    } else if (a.tipo === 'atacar' && a.unidad === u.id) {
      const i = indiceDeHex(m, a.objetivo);
      if (i !== null) atacar.push(i);
    }
  }
  return { mover, atacar };
}

export function contenidoUnidad(ctx: Contexto, u: SoloLectura<Unidad>): Node[] {
  const { datos, estado } = ctx;
  const def = datos.unidades[u.tipo];
  const salida: Node[] = [];
  const titulo = el('h2', 'tarjeta-titulo', def?.nombre ?? u.tipo);
  if (u.rango > 0) titulo.append(el('span', 'tarjeta-rango', ` rango ${u.rango}`));
  salida.push(titulo);
  const vidaMax = datos.reglas.vidaUnidad;
  salida.push(barra(u.vida / vidaMax, `Vida ${u.vida}/${vidaMax}`, 'barra-vida'));
  if (def !== undefined) {
    salida.push(fila('Movimiento', u.haActuado ? 'ya actuó' : `${u.movimientosRestantes} de ${def.movimiento}`));
    salida.push(fila('Fuerza', String(def.fuerza)));
    if (def.fuerzaDistancia !== undefined) {
      salida.push(fila('A distancia', `${def.fuerzaDistancia} · alcance ${def.alcance ?? 1}`));
    }
  }
  const siguiente = datos.reglas.experienciaPorRango[u.rango + 1];
  salida.push(fila('Experiencia', siguiente === undefined ? String(u.experiencia) : `${u.experiencia}/${siguiente}`));

  if (u.dueno !== ctx.yo) return salida;

  const { mover, atacar } = opcionesUnidad(ctx, u);
  const pistas: string[] = [];
  if (mover.length > 0) pistas.push('toca una casilla clara para moverte');
  if (atacar.length > 0) pistas.push('una roja para atacar');
  if (pistas.length > 0) {
    const texto = pistas.join(', o ');
    salida.push(el('div', 'tarjeta-nota', texto.charAt(0).toUpperCase() + texto.slice(1) + '.'));
  } else if (!u.haActuado && u.movimientosRestantes === 0) {
    salida.push(el('div', 'tarjeta-nota', 'Sin movimiento hasta el próximo turno.'));
  }

  if (def?.puedeFundar === true) {
    const accion: Accion = { tipo: 'fundar-ciudad', jugador: ctx.yo, unidad: u.id };
    salida.push(boton('Fundar ciudad', 'aquí mismo', esValida(ctx.validas, accion), () => ctx.hacer(accion), 'boton-principal'));
  }
  // Asentamientos al alcance de esta unidad (y visibles): sumarlos sin pelear.
  const m = estado.mundos[u.mundo];
  if (m !== undefined) {
    for (const h of hexesEnRadio(u.posicion, datos.reglas.distanciaSumarAsentamiento)) {
      const i = indiceDeHex(m, h);
      if (i === null || (m.niebla[ctx.yo]?.[i] ?? 0) !== 2) continue;
      const cas = m.casillas[i];
      if (cas?.asentamiento == null || distancia(h, u.posicion) === 0) continue;
      salida.push(seccion(`Asentamiento ${cas.asentamiento.nombre}`));
      salida.push(...botonesSumar(ctx, u.mundo, h));
    }
  }
  return salida;
}

// --- Ciudad ----------------------------------------------------------------------------------

export function contenidoCiudad(ctx: Contexto, c: SoloLectura<Ciudad>): { nodos: Node[]; trabajadas: Hex[] } {
  const { datos, estado, yo } = ctx;
  const salida: Node[] = [];
  const titulo = el('h2', 'tarjeta-titulo', c.nombre);
  if (c.esCapitalOriginal) titulo.append(el('span', 'tarjeta-rango', ' capital'));
  salida.push(titulo);
  if (c.dueno !== yo) {
    salida.push(fila('Población', String(c.poblacion)));
    return { nodos: salida, trabajadas: [] };
  }

  const r = rendimientoCiudad(datos, estado, c.id);
  salida.push(fila('Población', `${c.poblacion} · nivel ${c.nivel}`));
  const umbral = c.comida + r.comidaFaltante;
  const crece = r.turnosParaCrecer === null ? 'no crece' : `crece en ${plural(r.turnosParaCrecer, 'turno', 'turnos')}`;
  salida.push(barra(umbral > 0 ? c.comida / umbral : 0, `Comida ${c.comida}/${umbral} · ${crece}`, 'barra-comida'));
  salida.push(el('div', 'tarjeta-nota', 'Rinde por turno:'));
  salida.push(chipsRendimiento(r.total, true));
  const vidaMax = vidaMaxCiudad(datos, c);
  if (c.vida < vidaMax) salida.push(barra(c.vida / vidaMax, `Vida ${c.vida}/${vidaMax}`, 'barra-vida'));
  if (c.edificios.length > 0) {
    salida.push(fila('Edificios', c.edificios.map((b) => datos.edificios[b]?.nombre ?? b).join(', ')));
  }

  // Especialización: se elige una vez, desde el nivel que piden las reglas.
  const nivelEsp = datos.reglas.nivelesEspecializacion[0] ?? Infinity;
  if (c.especializacion !== null) {
    salida.push(fila('Camino', datos.especializaciones[c.especializacion]?.nombre ?? c.especializacion));
  } else if (c.nivel >= nivelEsp) {
    salida.push(seccion('Elige su camino (para siempre)'));
    for (const esp of ESPECIALIZACIONES) {
      const def = datos.especializaciones[esp];
      const accion: Accion = { tipo: 'especializar', jugador: yo, ciudad: c.id, especializacion: esp };
      salida.push(boton(def?.nombre ?? esp, def?.descripcion ?? null, esValida(ctx.validas, accion), () => ctx.hacer(accion)));
    }
  }

  // Compras: todo lo que existe, apagado lo que hoy no se puede (al tocarlo dice por qué).
  const limite = datos.reglas.comprasPorCiudadPorTurno;
  const yaCompro = c.comprasEsteTurno >= limite;
  salida.push(seccion(yaCompro ? 'Comprar · ya compró hoy' : `Comprar · ${limite} por turno`));
  const pueblo = estado.jugadores[yo]?.pueblo;
  const conocidas = estado.jugadores[yo]?.tecnologiasConocidas ?? [];
  const requiere = (tec: string | undefined): string | null =>
    tec !== undefined && !conocidas.includes(tec) ? `requiere ${nombreTecnologia(datos, tec)}` : null;

  for (const def of Object.values(datos.unidades)) {
    if (def.pueblo !== undefined && def.pueblo !== pueblo) continue;
    const accion: Accion = { tipo: 'comprar-unidad', jugador: yo, ciudad: c.id, tipoUnidad: def.id };
    const precio = costoCompra(datos, estado, yo, c.id, 'unidad', def.id) ?? def.costoOro;
    const detalle = requiere(def.requiereTecnologia) ?? `${precio} de oro · fuerza ${def.fuerzaDistancia ?? def.fuerza}`;
    salida.push(boton(def.nombre, detalle, esValida(ctx.validas, accion), () => ctx.hacer(accion)));
  }
  for (const def of Object.values(datos.edificios)) {
    if (c.edificios.includes(def.id)) continue;
    if (def.pueblo !== undefined && def.pueblo !== pueblo) continue;
    if (def.especializacion !== undefined && def.especializacion !== c.especializacion) continue;
    const accion: Accion = { tipo: 'comprar-edificio', jugador: yo, ciudad: c.id, edificio: def.id };
    const precio = costoCompra(datos, estado, yo, c.id, 'edificio', def.id) ?? def.costoOro;
    const da = [
      ...Object.entries(def.rendimiento ?? {}).map(([k, v]) => `+${v} ${k}`),
      ...(def.efectos ?? []).filter((e) => e.tipo === 'defensa-ciudad').map((e) => ('extra' in e ? `+${String(e.extra)} defensa` : '')),
    ].join(', ');
    const detalle = requiere(def.requiereTecnologia) ?? `${precio} de oro${da !== '' ? ` · ${da}` : ''}`;
    salida.push(boton(def.nombre, detalle, esValida(ctx.validas, accion), () => ctx.hacer(accion)));
  }
  salida.push(el('div', 'tarjeta-nota', 'Mejoras: toca una casilla de tu territorio.'));

  // Frontera: sube el radio con cultura.
  if (c.radioTerritorio < 3) {
    const costo = datos.reglas.costoCulturaRadio[c.radioTerritorio + 1] ?? 0;
    const accion: Accion = { tipo: 'expandir-frontera', jugador: yo, ciudad: c.id };
    salida.push(seccion('Frontera'));
    salida.push(boton('Expandir frontera', `${costo} de cultura · radio ${c.radioTerritorio + 1}`, esValida(ctx.validas, accion), () => ctx.hacer(accion)));
  }
  return { nodos: salida, trabajadas: r.casillasTrabajadas };
}

// --- Previsión de combate --------------------------------------------------------------------

export function contenidoPrevision(
  ctx: Contexto,
  atacante: SoloLectura<Unidad>,
  p: PrevisionCombatePosible,
  alAtacar: () => void,
  alCancelar: () => void,
): Node[] {
  const { datos, estado } = ctx;
  const nombreA = nombreUnidad(datos, atacante.tipo);
  let nombreD = 'objetivo';
  let vidaMaxD = datos.reglas.vidaUnidad;
  const o = p.objetivo;
  if (o.clase === 'unidad') {
    const d = estado.unidades[o.unidad];
    nombreD = d === undefined ? 'unidad' : nombreUnidad(datos, d.tipo);
  } else if (o.clase === 'ciudad') {
    const c = estado.ciudades[o.ciudad];
    nombreD = c?.nombre ?? 'ciudad';
    vidaMaxD = c === undefined ? datos.reglas.vidaCiudadBase : vidaMaxCiudad(datos, c);
  } else {
    nombreD = `asentamiento`;
    vidaMaxD = datos.reglas.vidaAsentamiento;
    for (const m of Object.values(estado.mundos)) {
      const cas = m.casillas.find((x) => x.asentamiento?.id === o.asentamiento);
      if (cas?.asentamiento != null) nombreD = cas.asentamiento.nombre;
    }
  }
  const salida: Node[] = [el('h2', 'tarjeta-titulo', p.aDistancia ? 'Ataque a distancia' : 'Ataque')];
  const versus = el('div', 'versus');
  versus.append(
    el('div', 'versus-lado', `${nombreA}\n${p.fuerzaAtacante.toFixed(1)}`),
    el('div', 'versus-contra', 'contra'),
    el('div', 'versus-lado', `${nombreD}\n${p.fuerzaDefensor.toFixed(1)}`),
  );
  salida.push(versus);
  salida.push(fila('Haces', `${p.danoHecho} de daño`));
  salida.push(barra(p.vidaFinalDefensor / vidaMaxD, `${nombreD}: queda en ${p.vidaFinalDefensor}`, 'barra-vida'));
  salida.push(fila('Recibes', p.aDistancia ? 'nada (a distancia)' : `${p.danoRecibido} de daño`));
  salida.push(barra(p.vidaFinalAtacante / datos.reglas.vidaUnidad, `${nombreA}: queda en ${p.vidaFinalAtacante}`, 'barra-vida'));

  let resultado: string;
  if (p.muereAtacante) resultado = `Tu ${nombreA.toLowerCase()} muere.`;
  else if (p.muereDefensor && p.atacanteAvanza) resultado = o.clase === 'unidad' ? 'Ganas y avanzas a la casilla.' : `Ganas: ${nombreD} pasa a ser tuya.`;
  else if (p.muereDefensor) resultado = `Ganas: ${nombreD} cae.`;
  else resultado = 'Nadie cae todavía.';
  salida.push(el('div', `prevision-resultado ${p.muereAtacante ? 'malo' : p.muereDefensor ? 'bueno' : ''}`.trim(), resultado));
  salida.push(el('div', 'tarjeta-nota', 'Sin azar: esto es exactamente lo que pasará. Atacar gasta el movimiento.'));
  const botones = el('div', 'botones-fila');
  botones.append(boton('Cancelar', null, true, alCancelar), boton('Atacar', null, true, alAtacar, 'boton-peligro'));
  salida.push(botones);
  return salida;
}
