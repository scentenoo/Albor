// Pantalla del árbol de investigación (se abre al tocar la ciencia).
//  - Arriba: lo que se investiga ahora y el consejero con sus 3 sugerencias (un toque = elegir).
//  - Abajo: el árbol del jugador en una rejilla: eras en columnas (aldeas → engranajes) y las 3 capas
//    en bandas (tronco común, árbol propio, ramas de terreno). Cada tecnología es una ficha con su
//    estado de `infoTecnologia` (conocida, en curso, investigable, bloqueada, inspirada).
//  - Tocar una ficha abre su detalle abajo: qué pide, qué abre y el botón Investigar (si el motor lo
//    acepta, según accionesValidas) o el motivo por el que todavía no se puede.
// Las ramas de terreno que aún no aparecieron NO se muestran (P4-6): solo "Quedan N por descubrir".
import { eraDeJugador, infoTecnologia, porcentajeInspiracion, ramasOcultas, tecnologiasDelArbol } from '../engine/investigacion.ts';
import type {
  Accion,
  CapaTecnologia,
  DatosJuego,
  DefTecnologia,
  EstadoJuego,
  IdJugador,
  IdTecnologia,
  InfoTecnologia,
  Jugador,
  SoloLectura,
  SugerenciaInvestigacion,
} from '../engine/types.ts';
import { barra, boton, el, plural } from './dom.ts';
import { emblemaSvg } from './emblema.ts';
import { TEXTO_VIA } from './elegirPueblo.ts';
import { nombreTecnologia, nombreUnidad } from './textos.ts';

export interface PantallaInvestigacion {
  abrir(): void;
  cerrar(): void;
  abierta(): boolean;
  /** Vuelve a dibujar si está abierta (tras cada cambio de estado). */
  refrescar(): void;
}

export interface FuenteInvestigacion {
  datos: SoloLectura<DatosJuego>;
  estado(): SoloLectura<EstadoJuego>;
  yo(): IdJugador;
  validas(): readonly Accion[];
  /** Las 3 del consejero (motor.sugerirInvestigacion). */
  sugerencias(): readonly SugerenciaInvestigacion[];
  hacer(accion: Accion): void;
}

type Datos = SoloLectura<DatosJuego>;
type Tec = SoloLectura<DefTecnologia>;

const CAPAS: readonly CapaTecnologia[] = ['tronco', 'propia', 'terreno'];

/** Nombres de lo que abre una tecnología: unidades, edificios y mejoras. */
function nombresDesbloquea(datos: Datos, t: Tec): string[] {
  return [
    ...(t.desbloquea.unidades ?? []).map((u) => nombreUnidad(datos, u)),
    ...(t.desbloquea.edificios ?? []).map((b) => datos.edificios[b]?.nombre ?? b),
    ...(t.desbloquea.mejoras ?? []).map((m) => datos.mejoras[m]?.nombre ?? m),
  ];
}

/** "unos 3 turnos" para juntar `costo` con lo que hay en la barra y lo que entra por turno. */
function turnosPara(j: SoloLectura<Jugador>, costo: number): string {
  const falta = Math.max(0, costo - j.progresoInvestigacion);
  if (falta === 0) return 'se completa al terminar el turno';
  const porTurno = j.ultimoIngreso.ciencia;
  if (porTurno <= 0) return 'sin ciencia por turno';
  return `unos ${plural(Math.ceil(falta / porTurno), 'turno', 'turnos')}`;
}

/** Costo para mostrar: "84" o, si está inspirada, el base tachado y el real. */
function nodoCosto(info: InfoTecnologia): HTMLElement {
  const caja = el('span', 'ficha-costo');
  if (info.inspirada && info.costo !== info.costoBase) {
    caja.append(el('s', 'ficha-costo-base', String(info.costoBase)), document.createTextNode(' '));
  }
  caja.append(el('b', '', String(info.costo)), document.createTextNode(' de ciencia'));
  return caja;
}

/** Texto corto del estado para la ficha (el detalle da el motivo completo). */
const ETIQUETA_ESTADO: Record<InfoTecnologia['estado'], string> = {
  conocida: 'Aprendida',
  'en-curso': 'En curso',
  investigable: 'Se puede',
  bloqueada: 'Bloqueada',
  oculta: 'Oculta',
  ajena: 'De otro pueblo',
};

export function crearPantallaInvestigacion(raiz: HTMLElement, f: FuenteInvestigacion): PantallaInvestigacion {
  const fondo = el('div', 'pantalla pantalla-arbol');
  fondo.hidden = true;
  fondo.setAttribute('role', 'dialog');
  const hoja = el('div', 'pantalla-hoja arbol-hoja');
  const detalle = el('div', 'arbol-detalle');
  detalle.hidden = true;
  fondo.append(hoja, detalle);
  raiz.append(fondo);

  /** Tecnología con el detalle abierto (null = ninguna). */
  let elegida: IdTecnologia | null = null;
  // Tocar fuera de una ficha (en el fondo de la pantalla) cierra el detalle.
  hoja.addEventListener('click', () => {
    if (elegida !== null) {
      elegida = null;
      dibujar();
    }
  });
  detalle.addEventListener('click', (e) => e.stopPropagation());

  /** Acción `investigar` válida para esa tecnología (el motor decide; aquí no se recalcula). */
  function accionInvestigar(id: IdTecnologia): Accion | undefined {
    return f.validas().find((a) => a.tipo === 'investigar' && a.tecnologia === id);
  }

  function elegir(id: IdTecnologia): void {
    elegida = elegida === id ? null : id;
    dibujar();
  }

  function dibujar(): void {
    const { datos } = f;
    const estado = f.estado();
    const yo = f.yo();
    const j = estado.jugadores[yo];
    if (j === undefined) return;
    const pueblo = datos.pueblos[j.pueblo];
    const ids = tecnologiasDelArbol(datos, j);
    const infos = new Map<IdTecnologia, InfoTecnologia>(ids.map((id) => [id, infoTecnologia(datos, estado, yo, id)]));
    if (elegida !== null && !infos.has(elegida)) elegida = null;

    // --- Cabeza: título, era y cerrar ---
    const cabeza = el('div', 'pantalla-cabeza');
    const titulo = el('div', 'arbol-titulo');
    titulo.append(
      emblemaSvg(pueblo?.aspecto.emblema, j.color, 'emblema emblema-chico'),
      el('h2', 'pantalla-titulo', 'Investigación'),
      el('span', 'arbol-era', datos.eras.find((e) => e.id === eraDeJugador(datos, j))?.nombre ?? ''),
    );
    cabeza.append(titulo, boton('Volver al mapa', null, true, cerrar, 'pantalla-cerrar'));

    // --- Lo que se investiga ahora ---
    const ahora = el('div', 'arbol-ahora');
    const actual = j.investigacionActual === null ? undefined : infos.get(j.investigacionActual);
    if (actual !== undefined) {
      const nombre = nombreTecnologia(datos, actual.tecnologia);
      ahora.append(
        el('div', 'arbol-ahora-nombre', `Investigando: ${nombre}`),
        barra(
          j.progresoInvestigacion / Math.max(1, actual.costo),
          `${Math.min(j.progresoInvestigacion, actual.costo)}/${actual.costo} · ${turnosPara(j, actual.costo)}`,
          'barra-ciencia',
        ),
      );
    } else {
      ahora.append(el('div', 'pantalla-aviso', 'Elige qué investigar: la ciencia se guarda mientras tanto.'));
    }
    ahora.append(
      el('div', 'pantalla-nota', `+${j.ultimoIngreso.ciencia} de ciencia por turno · en la barra: ${j.progresoInvestigacion}. Cambiar no pierde nada.`),
    );

    // --- Consejero ---
    const consejero = el('div', 'consejero');
    const sugerencias = f.sugerencias();
    if (sugerencias.length > 0) {
      consejero.append(el('h3', 'pantalla-seccion', 'El consejero sugiere'));
      const fila = el('div', 'consejero-fila');
      for (const s of sugerencias) {
        const info = infos.get(s.tecnologia);
        const b = el('button', `consejo${info?.estado === 'en-curso' ? ' consejo-en-curso' : ''}`);
        b.type = 'button';
        const nombre = el('div', 'consejo-nombre', nombreTecnologia(datos, s.tecnologia));
        const pie = el('div', 'consejo-pie');
        if (info !== undefined) pie.append(nodoCosto(info), document.createTextNode(` · ${turnosPara(j, info.costo)}`));
        b.append(nombre, el('div', 'consejo-motivo', s.motivo), pie);
        b.append(el('span', 'consejo-boton', info?.estado === 'en-curso' ? 'Ya la investigas' : 'Elegir'));
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const a = accionInvestigar(s.tecnologia);
          if (a !== undefined) f.hacer(a);
          else elegir(s.tecnologia); // en curso (o ya no se puede): abre su detalle
        });
        fila.append(b);
      }
      consejero.append(fila);
    }

    // --- Rejilla: eras en columnas, capas en bandas ---
    const eras = [...datos.eras].sort((a, b) => a.orden - b.orden);
    const miEra = eraDeJugador(datos, j);
    const rejilla = el('div', 'arbol-rejilla');
    rejilla.style.setProperty('--eras', String(eras.length));
    for (const e of eras) {
      const cab = el('div', `arbol-col${e.id === miEra ? ' arbol-col-actual' : ''}`, e.nombre.replace(/^Era de (las |los )?/, ''));
      rejilla.append(cab);
    }
    // Requisitos (y "lo que abre") de la elegida: se marcan en la rejilla en vez de dibujar líneas.
    const tElegida = elegida === null ? undefined : datos.tecnologias[elegida];
    const requisitos = new Set(tElegida?.requisitos ?? []);
    const abre = new Set(ids.filter((id) => elegida !== null && (datos.tecnologias[id]?.requisitos.includes(elegida) ?? false)));

    for (const capa of CAPAS) {
      const deCapa = ids.filter((id) => datos.tecnologias[id]?.capa === capa);
      const titulo =
        capa === 'tronco' ? 'Tronco común' : capa === 'propia' ? `Árbol de ${pueblo?.nombre ?? j.nombre}` : 'Ramas de terreno';
      const banda = el('div', `arbol-banda arbol-banda-${capa}`);
      banda.append(el('span', 'arbol-banda-nombre', titulo));
      if (capa === 'terreno') {
        const n = ramasOcultas(datos, j);
        if (n > 0) banda.append(el('span', 'arbol-banda-nota', n === 1 ? 'Queda 1 rama por descubrir: explora' : `Quedan ${n} ramas por descubrir: explora`));
      }
      rejilla.append(banda);
      if (capa === 'terreno' && deCapa.length === 0) {
        rejilla.append(el('div', 'arbol-vacio', 'Todavía no apareció ninguna: aparecen al ver costa, montañas, selva o recursos nuevos.'));
        continue;
      }
      for (const e of eras) {
        const celda = el('div', 'arbol-celda');
        for (const id of deCapa) {
          const t = datos.tecnologias[id];
          const info = infos.get(id);
          if (t === undefined || info === undefined || t.era !== e.id) continue;
          celda.append(ficha(datos, j, t, info, requisitos.has(id), abre.has(id)));
        }
        rejilla.append(celda);
      }
    }

    // El desplazamiento se conserva al redibujar (si no, la rejilla saltaría arriba en cada toque).
    const arriba = hoja.scrollTop;
    const izquierda = hoja.querySelector('.arbol-rejilla')?.scrollLeft ?? 0;
    hoja.replaceChildren(cabeza, ahora, consejero, el('h3', 'pantalla-seccion', 'Tu árbol'), rejilla, el('div', 'pantalla-pie', `Semilla del mapa: ${estado.semilla}`));
    hoja.scrollTop = arriba;
    rejilla.scrollLeft = izquierda;

    dibujarDetalle(datos, j, tElegida, elegida === null ? undefined : infos.get(elegida), infos);
  }

  function ficha(datos: Datos, j: SoloLectura<Jugador>, t: Tec, info: InfoTecnologia, esRequisito: boolean, laAbre: boolean): HTMLElement {
    const clases = ['ficha', `ficha-${info.estado}`];
    if (t.esCumbre === true) clases.push('ficha-cumbre');
    if (info.inspirada) clases.push('ficha-inspirada');
    if (t.id === elegida) clases.push('ficha-elegida');
    if (esRequisito) clases.push('ficha-requisito');
    if (laAbre) clases.push('ficha-abre');
    const b = el('button', clases.join(' '));
    b.type = 'button';
    const arriba = el('div', 'ficha-arriba');
    arriba.append(el('span', 'ficha-nombre', t.nombre), el('span', 'ficha-estado', ETIQUETA_ESTADO[info.estado]));
    b.append(arriba);
    if (t.esCumbre === true) b.append(el('div', 'ficha-marca', 'Cumbre'));
    if (info.estado !== 'conocida') {
      const costo = el('div', 'ficha-linea');
      costo.append(nodoCosto(info));
      if (info.inspirada) costo.append(el('span', 'ficha-chip', `\u2212${porcentajeInspiracion(datos)} %`));
      b.append(costo);
    }
    if (info.estado === 'en-curso') {
      b.append(barra(j.progresoInvestigacion / Math.max(1, info.costo), `${Math.min(j.progresoInvestigacion, info.costo)}/${info.costo}`, 'barra-ciencia barra-chica'));
    }
    const abreNombres = nombresDesbloquea(datos, t);
    if (abreNombres.length > 0) b.append(el('div', 'ficha-abre-texto', abreNombres.join(', ')));
    if (esRequisito) b.append(el('div', 'ficha-relacion', 'La pide'));
    else if (laAbre) b.append(el('div', 'ficha-relacion', 'Viene después'));
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      elegir(t.id);
    });
    return b;
  }

  function dibujarDetalle(
    datos: Datos,
    j: SoloLectura<Jugador>,
    t: Tec | undefined,
    info: InfoTecnologia | undefined,
    infos: ReadonlyMap<IdTecnologia, InfoTecnologia>,
  ): void {
    if (t === undefined || info === undefined) {
      detalle.hidden = true;
      detalle.replaceChildren();
      return;
    }
    const nodos: Node[] = [];
    const cabeza = el('div', 'detalle-cabeza');
    const era = datos.eras.find((e) => e.id === t.era)?.nombre ?? t.era;
    const nombre = el('div', 'detalle-titulo');
    nombre.append(el('div', 'tec-nombre', t.nombre), el('div', 'tec-detalle', `${era}${t.esCumbre === true ? ' · cumbre de tu pueblo' : ''}`));
    const cerrarDetalle = el('button', 'detalle-cerrar', '\u00d7');
    cerrarDetalle.type = 'button';
    cerrarDetalle.setAttribute('aria-label', 'Cerrar detalle');
    cerrarDetalle.addEventListener('click', () => {
      elegida = null;
      dibujar();
    });
    cabeza.append(nombre, cerrarDetalle);
    nodos.push(cabeza);

    // Estado y costo.
    if (info.estado === 'conocida') {
      nodos.push(el('div', 'detalle-estado detalle-bien', 'Ya la aprendiste.'));
    } else {
      const costo = el('div', 'tec-detalle');
      costo.append(nodoCosto(info), document.createTextNode(` · ${turnosPara(j, info.costo)}`));
      nodos.push(costo);
      if (info.inspirada) {
        nodos.push(el('div', 'detalle-estado detalle-bien', `Inspirada: cuesta ${info.costoBase - info.costo} menos.`));
      } else if (t.inspiracion !== undefined) {
        nodos.push(el('div', 'tec-detalle', `Si controlas ${(datos.recursos[t.inspiracion]?.nombre ?? t.inspiracion).toLowerCase()}, cuesta ${porcentajeInspiracion(datos)} % menos.`));
      }
    }
    if (info.estado === 'bloqueada' && info.motivo !== null) nodos.push(el('div', 'detalle-estado detalle-falta', info.motivo));

    // Requisitos con ✓ / ✗.
    if (t.requisitos.length > 0) {
      const req = el('div', 'detalle-requisitos');
      req.append(el('span', 'tarjeta-etiqueta', 'Pide: '));
      t.requisitos.forEach((r, k) => {
        const sabe = j.tecnologiasConocidas.includes(r);
        if (k > 0) req.append(document.createTextNode(', '));
        req.append(el('span', sabe ? 'req-si' : 'req-no', `${sabe ? '\u2713' : '\u2717'} ${nombreTecnologia(datos, r)}`));
      });
      nodos.push(req);
    }
    if (t.requiereRecurso !== undefined) {
      const nombreR = datos.recursos[t.requiereRecurso]?.nombre ?? t.requiereRecurso;
      nodos.push(el('div', info.faltaRecurso === null ? 'tec-detalle' : 'tec-detalle req-no', `Hay que controlar ${nombreR.toLowerCase()} al elegirla.`));
    }
    const abreNombres = nombresDesbloquea(datos, t);
    if (abreNombres.length > 0) nodos.push(el('div', 'tec-detalle', `Abre: ${abreNombres.join(', ')}`));
    const siguientes = [...infos.keys()].filter((id) => datos.tecnologias[id]?.requisitos.includes(t.id) ?? false);
    if (siguientes.length > 0) nodos.push(el('div', 'tec-detalle', `Lleva a: ${siguientes.map((id) => nombreTecnologia(datos, id)).join(', ')}`));
    if (t.esCumbre === true && t.empujaVictoria !== undefined) nodos.push(el('div', 'tec-detalle', `La cumbre ${TEXTO_VIA[t.empujaVictoria]}.`));
    nodos.push(el('div', 'tec-descripcion', t.descripcion));

    // Botón: solo si el motor la aceptaría (accionesValidas).
    const accion = accionInvestigar(t.id);
    if (accion !== undefined) {
      nodos.push(boton(j.investigacionActual === null ? 'Investigar' : 'Cambiar a esta', null, true, () => f.hacer(accion), 'boton-principal'));
    } else if (info.estado === 'en-curso') {
      nodos.push(el('div', 'detalle-estado detalle-bien', 'La estás investigando.'));
    }
    detalle.replaceChildren(...nodos);
    detalle.hidden = false;
  }

  function abrir(): void {
    fondo.hidden = false;
    elegida = null;
    hoja.scrollTop = 0;
    dibujar();
  }
  function cerrar(): void {
    fondo.hidden = true;
    elegida = null;
  }

  return {
    abrir,
    cerrar,
    abierta: () => !fondo.hidden,
    refrescar: () => {
      if (!fondo.hidden) dibujar();
    },
  };
}
