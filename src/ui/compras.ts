// Compras de una ciudad como cuadrícula de fichas: cada unidad o edificio es una ficha con su figura
// (miniatura del 3D), nombre, precio y lo más importante (fuerza y movimiento, o lo que rinde).
// Tocar una ficha abre su detalle abajo con "Comprar" (dos toques: no se compra sin querer).
// Las que no se pueden comprar se ven en gris con un motivo corto; al tocarlas, el detalle muestra el
// motivo exacto del motor (aplicarAccion rechaza sin cambiar nada).
// Lo que se puede comprar sale SIEMPRE de accionesValidas; los motivos cortos solo explican.
import { tienePuerto } from '../engine/caminos.ts';
import { costoCompra } from '../engine/rendimiento.ts';
import type { Accion, Ciudad, DefEdificio, DefUnidad, SoloLectura } from '../engine/types.ts';
import { boton, el } from './dom.ts';
import { esValida, type Contexto } from './contenidos.ts';
import { nombreTecnologia } from './textos.ts';

/** Una ficha ya calculada (unidad o edificio). */
interface Ficha {
  readonly que: 'unidad' | 'edificio';
  readonly id: string;
  readonly nombre: string;
  readonly precio: number;
  /** Línea chica bajo el nombre: "fuerza 2 · mov 2" o "+1 comida +1 oro". */
  readonly datos: string;
  readonly accion: Accion;
  readonly valida: boolean;
  /** Motivo corto si no se puede (null si se puede). */
  readonly motivoCorto: string | null;
  /** true si falta investigar algo: va al grupo "Más adelante". */
  readonly faltaTecnologia: boolean;
}

const NOMBRE_RENDIMIENTO: Record<string, string> = { comida: 'comida', oro: 'oro', ciencia: 'ciencia', cultura: 'cultura' };

function datosUnidad(def: SoloLectura<DefUnidad>): string {
  const fuerza = def.fuerzaDistancia !== undefined ? `fuerza ${def.fuerzaDistancia} a ${def.alcance ?? 1}` : `fuerza ${def.fuerza}`;
  return `${fuerza} · mov ${def.movimiento}`;
}

function datosEdificio(def: SoloLectura<DefEdificio>): string {
  const partes = Object.entries(def.rendimiento ?? {}).map(([k, v]) => `+${String(v)} ${NOMBRE_RENDIMIENTO[k] ?? k}`);
  for (const e of def.efectos ?? []) if (e.tipo === 'defensa-ciudad' && 'extra' in e) partes.push(`+${String(e.extra)} defensa`);
  if (def.puerto === true) partes.push('barcos');
  return partes.length > 0 ? partes.join(' ') : 'efecto especial';
}

/** Arma las fichas de la ciudad (todo lo que existe para este pueblo y no tiene ya). */
function calcularFichas(ctx: Contexto, c: SoloLectura<Ciudad>): Ficha[] {
  const { datos, estado, yo } = ctx;
  const jugador = estado.jugadores[yo];
  const pueblo = jugador?.pueblo;
  const conocidas = jugador?.tecnologiasConocidas ?? [];
  const oro = jugador?.oro ?? 0;
  const yaCompro = c.comprasEsteTurno >= datos.reglas.comprasPorCiudadPorTurno;
  const conPuerto = tienePuerto(datos, c);
  const faltaTec = (tec: string | undefined): boolean => tec !== undefined && !conocidas.includes(tec);

  /** Motivo corto para la ficha; el exacto lo da el motor al tocarla. */
  const corto = (valida: boolean, tec: string | undefined, precio: number, naval: boolean): string | null => {
    if (valida) return null;
    if (tec !== undefined && faltaTec(tec)) return `Requiere ${nombreTecnologia(datos, tec)}`;
    if (estado.jugadorActivo !== yo) return 'No es tu turno';
    if (yaCompro) return 'Ya compró hoy';
    if (naval && !conPuerto) return 'Necesita puerto';
    if (precio > oro) return `Faltan ${precio - oro} de oro`;
    return 'Toca para ver por qué';
  };

  const fichas: Ficha[] = [];
  for (const def of Object.values(datos.unidades)) {
    if (def.pueblo !== undefined && def.pueblo !== pueblo) continue;
    const accion: Accion = { tipo: 'comprar-unidad', jugador: yo, ciudad: c.id, tipoUnidad: def.id };
    const precio = costoCompra(datos, estado, yo, c.id, 'unidad', def.id) ?? def.costoOro;
    const valida = esValida(ctx.validas, accion);
    fichas.push({
      que: 'unidad',
      id: def.id,
      nombre: def.nombre,
      precio,
      datos: datosUnidad(def),
      accion,
      valida,
      motivoCorto: corto(valida, def.requiereTecnologia, precio, def.clase === 'naval'),
      faltaTecnologia: faltaTec(def.requiereTecnologia),
    });
  }
  for (const def of Object.values(datos.edificios)) {
    if (c.edificios.includes(def.id)) continue;
    if (def.pueblo !== undefined && def.pueblo !== pueblo) continue;
    if (def.especializacion !== undefined && def.especializacion !== c.especializacion) continue;
    const accion: Accion = { tipo: 'comprar-edificio', jugador: yo, ciudad: c.id, edificio: def.id };
    const precio = costoCompra(datos, estado, yo, c.id, 'edificio', def.id) ?? def.costoOro;
    const valida = esValida(ctx.validas, accion);
    fichas.push({
      que: 'edificio',
      id: def.id,
      nombre: def.nombre,
      precio,
      datos: datosEdificio(def),
      accion,
      valida,
      motivoCorto: corto(valida, def.requiereTecnologia, precio, false),
      faltaTecnologia: faltaTec(def.requiereTecnologia),
    });
  }
  return fichas;
}

/**
 * Figura de la ficha: la miniatura 3D. Mientras se dibuja (o si no se puede) se ve un círculo con
 * la inicial; cuando la imagen llega, la reemplaza.
 */
function figuraFicha(ctx: Contexto, f: Ficha): HTMLElement {
  const inicial = el('span', 'ficha-figura ficha-inicial', f.nombre.charAt(0));
  const imagen = (url: string): HTMLImageElement => {
    const img = el('img', 'ficha-figura');
    img.src = url;
    img.alt = '';
    img.draggable = false;
    return img;
  };
  // Si la tarjeta ya se cerró o rearmó, replaceWith sobre un nodo suelto no hace nada visible.
  const url = ctx.miniatura?.(f.que, f.id, (u) => inicial.replaceWith(imagen(u))) ?? null;
  return url !== null ? imagen(url) : inicial;
}

/**
 * Sección "Comprar" de la tarjeta de ciudad: dos cuadrículas (unidades y edificios) con lo que ya se
 * puede investigar, y un grupo plegado "Más adelante" con lo que pide tecnologías.
 */
export function cuadriculaCompras(ctx: Contexto, c: SoloLectura<Ciudad>): Node[] {
  const fichas = calcularFichas(ctx, c);
  const raiz = el('div', 'compras');
  const detalle = el('div', 'compra-detalle');
  detalle.hidden = true;
  let elegida: HTMLElement | null = null;

  function mostrarDetalle(f: Ficha, boton_: HTMLElement): void {
    elegida?.classList.remove('ficha-elegida');
    if (elegida === boton_) {
      // Segundo toque en la misma ficha: cierra el detalle.
      elegida = null;
      detalle.hidden = true;
      return;
    }
    elegida = boton_;
    boton_.classList.add('ficha-elegida');
    const def = f.que === 'unidad' ? ctx.datos.unidades[f.id] : ctx.datos.edificios[f.id];
    const nodos: Node[] = [el('div', 'compra-detalle-titulo', def?.nombre ?? f.id), el('div', 'compra-detalle-datos', f.datos)];
    if (f.valida) {
      nodos.push(boton(`Comprar ${f.nombre}`, `${f.precio} de oro`, true, () => ctx.hacer(f.accion), 'boton-principal'));
    } else {
      // El motivo exacto, del motor (no cambia nada: solo pregunta).
      nodos.push(el('div', 'compra-detalle-motivo', ctx.motivo(f.accion) ?? f.motivoCorto ?? 'No se puede ahora.'));
    }
    detalle.replaceChildren(...nodos);
    detalle.hidden = false;
    // Que el detalle quede a la vista dentro de la tarjeta (si es larga, se desplaza).
    detalle.scrollIntoView({ block: 'nearest' });
  }

  function cuadricula(lista: readonly Ficha[]): HTMLElement {
    const rejilla = el('div', 'fichas');
    for (const f of lista) {
      const b = el('button', `ficha${f.valida ? '' : ' ficha-apagada'}`);
      b.type = 'button';
      b.setAttribute('aria-disabled', f.valida ? 'false' : 'true');
      b.append(figuraFicha(ctx, f), el('span', 'ficha-nombre', f.nombre), el('span', 'ficha-precio', `${f.precio} oro`));
      b.append(el('span', 'ficha-datos', f.motivoCorto ?? f.datos));
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        mostrarDetalle(f, b);
      });
      rejilla.append(b);
    }
    return rejilla;
  }

  // Primero lo comprable, luego lo que no (dentro de cada grupo, el orden de los datos).
  const orden = (a: Ficha, b: Ficha): number => Number(b.valida) - Number(a.valida);
  const ahora = fichas.filter((f) => !f.faltaTecnologia).sort(orden);
  const despues = fichas.filter((f) => f.faltaTecnologia);
  const unidades = ahora.filter((f) => f.que === 'unidad');
  const edificios = ahora.filter((f) => f.que === 'edificio');
  if (unidades.length > 0) raiz.append(el('div', 'compras-grupo', 'Unidades'), cuadricula(unidades));
  if (edificios.length > 0) raiz.append(el('div', 'compras-grupo', 'Edificios'), cuadricula(edificios));
  raiz.append(detalle);
  if (despues.length > 0) {
    // Plegado: las miniaturas de lo que falta investigar se dibujan solo si se abre.
    const abrir = el('button', 'compras-mas', `Más adelante (${despues.length}) ▾`);
    abrir.type = 'button';
    abrir.addEventListener('click', (e) => {
      e.stopPropagation();
      abrir.replaceWith(el('div', 'compras-grupo', 'Más adelante: pide investigar'), cuadricula(despues));
      raiz.append(detalle); // el detalle queda al final, bajo la última cuadrícula
    });
    raiz.append(abrir);
  }
  return [raiz];
}
