// Cierre del turno de un jugador, puntos, crónica y fin de la partida
// (docs/contratos.md → "Cierre del turno", "Fin de la partida al límite").
// Las funciones que reciben `EstadoJuego` modifican esa copia (la hizo aplicarAccion).
import { casillaMut, evento, movimientoMaximo, nivelDePoblacion } from './comun.ts';
import { cerrarRondaDiplomacia, rechazarPropuestasSinResponder } from './diplomacia.ts';
import { costoInvestigacion } from './investigacion.ts';
import { efectosDeJugador, RECURSOS_RENDIMIENTO, rendimientoCero, rendimientoCiudad, umbralCrecer, vidaMaxCiudad } from './rendimiento.ts';
import { idsOrdenados, redondear, tiene, type Datos, type Estado } from './util.ts';
import type { EstadisticasJugador, EstadoJuego, Evento, IdJugador, RegistroTurno } from './types.ts';

// ---------------------------------------------------------------------------
// Puntos y estadísticas
// ---------------------------------------------------------------------------

/** Casillas con dueño `jugador` en todos los mundos. */
function territorio(estado: Estado, jugador: IdJugador): number {
  let n = 0;
  for (const mundoId of Object.keys(estado.mundos)) {
    for (const c of estado.mundos[mundoId]!.casillas) if (c.dueno === jugador) n++;
  }
  return n;
}

export function puntos(datos: Datos, estado: Estado, jugador: IdJugador): number {
  if (!tiene(estado.jugadores, jugador)) return 0;
  const p = datos.reglas.puntos;
  let poblacion = 0;
  let etapas = 0;
  for (const id of idsOrdenados(estado.ciudades)) {
    const c = estado.ciudades[id]!;
    if (c.dueno !== jugador) continue;
    poblacion += c.poblacion;
    etapas += c.etapasHorizonte;
  }
  const tecnologias = estado.jugadores[jugador]!.tecnologiasConocidas.length;
  const victorias = estado.victorias.filter((v) => v.jugador === jugador).length;
  // Efecto 'puntos' (las cumbres, formato 4): se suma antes del Math.floor.
  let extra = 0;
  for (const e of efectosDeJugador(datos, estado.jugadores[jugador]!)) if (e.tipo === 'puntos') extra += e.extra;
  return Math.floor(
    poblacion * p.porPoblacion +
      tecnologias * p.porTecnologia +
      territorio(estado, jugador) * p.porCasilla +
      etapas * p.porEtapaHorizonte +
      victorias * p.porVictoria +
      extra,
  );
}

function estadisticas(datos: Datos, estado: Estado, jugador: IdJugador): EstadisticasJugador {
  const j = estado.jugadores[jugador]!;
  let poblacion = 0;
  let ciudades = 0;
  for (const id of idsOrdenados(estado.ciudades)) {
    const c = estado.ciudades[id]!;
    if (c.dueno !== jugador) continue;
    poblacion += c.poblacion;
    ciudades++;
  }
  // Se suma sin redondear y se redondea a 1 decimal al final (contrato: redondear(S × 10) / 10).
  let sumaFuerza = 0;
  for (const id of idsOrdenados(estado.unidades)) {
    const u = estado.unidades[id]!;
    if (u.dueno !== jugador || !tiene(datos.unidades, u.tipo)) continue;
    const def = datos.unidades[u.tipo]!;
    if (def.clase === 'civil' || def.clase === 'exploracion') continue;
    sumaFuerza += (def.fuerza * u.vida) / datos.reglas.vidaUnidad;
  }
  const fuerzaMilitar = redondear(sumaFuerza * 10) / 10;
  return {
    poblacion,
    ciencia: j.ultimoIngreso.ciencia,
    oro: j.ultimoIngreso.oro,
    cultura: j.ultimoIngreso.cultura,
    tesoro: j.oro,
    territorio: territorio(estado, jugador),
    fuerzaMilitar,
    ciudades,
    tecnologias: j.tecnologiasConocidas.length,
    puntos: puntos(datos, estado, jugador),
  };
}

export function registrarTurno(datos: Datos, estado: EstadoJuego): void {
  const porJugador: RegistroTurno['porJugador'] = {};
  for (const id of estado.ordenJugadores) porJugador[id] = estadisticas(datos, estado, id);
  estado.cronica.turnos.push({ turno: estado.turno, porJugador });
}

/**
 * Etapa 6 (M2): la foto del turno en curso solo si falta (la última foto no tiene este `turno`).
 * Así nunca hay dos fotos con el mismo `turno` y `turnos` queda en orden creciente.
 */
export function registrarTurnoSiFalta(datos: Datos, estado: EstadoJuego): void {
  const ultima = estado.cronica.turnos[estado.cronica.turnos.length - 1];
  if (ultima !== undefined && ultima.turno === estado.turno) return;
  registrarTurno(datos, estado);
}

// ---------------------------------------------------------------------------
// Fin de la partida
// ---------------------------------------------------------------------------

/**
 * Cierra la partida (límite de turnos, nadie queda en juego, humanos caídos o victoria con
 * seguirTrasVictoria = false). Etapa 6: primero la foto del turno en curso si falta (a media ronda).
 */
export function terminarPartida(datos: Datos, estado: EstadoJuego, eventos: Evento[]): void {
  const f = estado.final;
  if (f.estado === 'terminada') return;
  registrarTurnoSiFalta(datos, estado);
  if (f.estado === 'ganada') {
    estado.final = { estado: 'terminada', ganador: f.ganador, via: f.via, turno: f.turno };
  } else {
    // Gana quien tenga más puntos; empate → el primero en ordenJugadores (por eso `>` estricto).
    let ganador = estado.ordenJugadores[0]!;
    let mejor = puntos(datos, estado, ganador);
    for (const id of estado.ordenJugadores.slice(1)) {
      const p = puntos(datos, estado, id);
      if (p > mejor) {
        mejor = p;
        ganador = id;
      }
    }
    const victoria = { jugador: ganador, via: 'puntuacion' as const, turno: estado.turno };
    estado.victorias.push(victoria);
    eventos.push(evento(estado, ganador, null, { tipo: 'victoria', victoria: { ...victoria } }));
    estado.final = { estado: 'terminada', ganador, via: 'puntuacion', turno: estado.turno };
  }
  eventos.push(evento(estado, null, null, { tipo: 'partida-terminada', final: { ...estado.final } }));
}

/**
 * Marca `eliminado` a quien se quedó sin ciudades ni unidades (evento 'jugador-eliminado').
 * Si ya no queda nadie en juego, la partida termina como al límite.
 */
export function revisarEliminados(datos: Datos, estado: EstadoJuego, eventos: Evento[]): void {
  if (estado.final.estado === 'terminada') return;
  for (const id of estado.ordenJugadores) {
    const j = estado.jugadores[id]!;
    if (j.eliminado) continue;
    const tieneAlgo =
      Object.values(estado.ciudades).some((c) => c.dueno === id) || Object.values(estado.unidades).some((u) => u.dueno === id);
    if (tieneAlgo) continue;
    j.eliminado = true;
    eventos.push(evento(estado, id, null, { tipo: 'jugador-eliminado', eliminado: id }));
  }
  // terminarPartida toma la foto del turno si falta.
  if (estado.ordenJugadores.every((id) => estado.jugadores[id]!.eliminado)) terminarPartida(datos, estado, eventos);
}

// ---------------------------------------------------------------------------
// terminar-turno
// ---------------------------------------------------------------------------

/** Cierre del turno de `x`, en el orden exacto del contrato (pasos 0–6; el 7, niebla, lo hace aplicarAccion). */
export function terminarTurno(datos: Datos, estado: EstadoJuego, x: IdJugador, eventos: Evento[]): void {
  const jugador = estado.jugadores[x]!;
  const reglas = datos.reglas;
  const ingreso = rendimientoCero();

  // 0. Formato 6: propuestas de paz que X recibió y no respondió → rechazo automático.
  rechazarPropuestasSinResponder(estado, x, eventos);

  // 1. Ciudades de X por id numérico.
  for (const id of idsOrdenados(estado.ciudades)) {
    const c = estado.ciudades[id]!;
    if (c.dueno !== x) continue;
    const donde = { mundo: c.mundo, hex: c.posicion };
    // (a) Lo que rinde ahora (antes de crecer).
    const total = rendimientoCiudad(datos, estado, id).total;
    for (const k of RECURSOS_RENDIMIENTO) ingreso[k] += total[k];
    jugador.oro += total.oro;
    jugador.cultura += total.cultura;
    jugador.progresoInvestigacion += total.ciencia;
    c.comida += total.comida;
    // (b) Crecer, como mucho una vez por turno; lo que sobra queda.
    const umbral = umbralCrecer(datos, c.poblacion);
    if (c.comida >= umbral) {
      c.poblacion++;
      c.comida -= umbral;
      eventos.push(evento(estado, x, donde, { tipo: 'ciudad-crecio', ciudad: id, poblacion: c.poblacion }));
    }
    // (c) Nivel según población.
    const nivel = nivelDePoblacion(datos, c.poblacion);
    if (nivel > c.nivel) {
      c.nivel = nivel;
      const primerNivel = reglas.nivelesEspecializacion[0];
      const puedeEspecializar = primerNivel !== undefined && nivel >= primerNivel && c.especializacion === null;
      eventos.push(evento(estado, x, donde, { tipo: 'ciudad-subio-nivel', ciudad: id, nivel, puedeEspecializar }));
    } else {
      c.nivel = nivel;
    }
    // (d) Curar. (e) Compras a 0.
    c.vida = Math.min(vidaMaxCiudad(datos, c), c.vida + reglas.curacion.ciudad);
    c.comprasEsteTurno = 0;
  }

  // 2. Ingreso del turno (aunque sea todo 0).
  jugador.ultimoIngreso = ingreso;
  eventos.push(evento(estado, x, null, { tipo: 'ingresos', ingreso: { ...ingreso } }));

  // 3. Investigación: una por turno. Se compara y se resta el costo REAL (con inspiración).
  const actual = jugador.investigacionActual;
  if (actual !== null && tiene(datos.tecnologias, actual)) {
    const costo = costoInvestigacion(datos, jugador, actual);
    if (jugador.progresoInvestigacion >= costo) {
      jugador.tecnologiasConocidas.push(actual);
      jugador.progresoInvestigacion -= costo;
      jugador.investigacionActual = null;
      eventos.push(evento(estado, x, null, { tipo: 'tecnologia-completada', tecnologia: actual }));
    }
  }

  // 4. Unidades de X por id: curar si no se movió ni actuó (P-7); luego movimiento completo.
  // Movimiento máximo con 'movimiento-extra'; 'curacion-extra' se suma a lo que cura (mismo tope).
  let curaExtra = 0;
  for (const e of efectosDeJugador(datos, jugador)) if (e.tipo === 'curacion-extra') curaExtra += e.extra;
  for (const id of idsOrdenados(estado.unidades)) {
    const u = estado.unidades[id]!;
    if (u.dueno !== x) continue;
    const movimiento = movimientoMaximo(datos, estado, x, u.tipo);
    if (!u.haActuado && u.movimientosRestantes === movimiento) {
      const cas = casillaMut(estado, u.mundo, u.posicion);
      const base = cas !== null && cas.dueno === x ? reglas.curacion.unidadEnTerritorio : reglas.curacion.unidad;
      const cura = base + curaExtra;
      u.vida = Math.min(reglas.vidaUnidad, u.vida + cura);
    }
    u.movimientosRestantes = movimiento;
    u.haActuado = false;
  }

  // 5. Siguiente jugador (salta eliminados). "Dar la vuelta" = no queda nadie después de X en la ronda.
  const orden = estado.ordenJugadores;
  const posX = orden.indexOf(x);
  const vivo = (id: IdJugador): boolean => !estado.jugadores[id]!.eliminado;
  let siguiente = orden.slice(posX + 1).find(vivo);
  if (siguiente === undefined) {
    // (a) Formato 6: fin de treguas y de avisos vencidos (en el formato 5 este paso quedó libre).
    cerrarRondaDiplomacia(datos, estado, eventos);
    // (b) Foto del turno.
    registrarTurno(datos, estado);
    // (c) Fin al límite: no hay paso 6.
    if (estado.turno >= estado.limiteTurnos) {
      terminarPartida(datos, estado, eventos);
      return;
    }
    // (d) Turno nuevo.
    estado.turno++;
    siguiente = orden.find(vivo) ?? x;
  }

  // 6. Le toca al siguiente.
  estado.jugadorActivo = siguiente;
  eventos.push(evento(estado, siguiente, null, { tipo: 'turno-iniciado' }));
}
