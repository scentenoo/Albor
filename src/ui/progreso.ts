// Panel "Camino a la victoria" (etapa 5, P5-10): se abre al tocar los puntos, arriba. Una barra por
// vía y por pueblo, en el orden de turno. Los pueblos que aún no conoces salen como "?" (no se
// delata cuánto llevan). Marca "cerca" cuando el motor dice que pasaron el umbral, y "ganada" si ya
// la lograron. Los números salen de motor.progresoVictorias; aquí solo se dibujan. Se carga aparte.
import { costoEtapaHorizonte, etapasHorizonteDe } from '../engine/victorias.ts';
import type { DatosJuego, EstadoJuego, IdJugador, ProgresoVictorias, SoloLectura, ViaVictoriaMVP } from '../engine/types.ts';
import { barra, boton, el } from './dom.ts';
import { emblemaSvg } from './emblema.ts';
import { NOMBRE_VIA } from './rivales.ts';

export interface FuenteProgreso {
  readonly datos: SoloLectura<DatosJuego>;
  estado(): SoloLectura<EstadoJuego>;
  yo(): IdJugador;
  progreso(): ProgresoVictorias;
}

export interface PantallaProgreso {
  abrir(): void;
  cerrar(): void;
  abierta(): boolean;
  refrescar(): void;
}

/** Qué pide cada vía, dicho corto para el jugador. */
function explicacion(datos: SoloLectura<DatosJuego>, estado: SoloLectura<EstadoJuego>, via: ViaVictoriaMVP): string {
  switch (via) {
    case 'dominio':
      return 'Controla todas las capitales con que empezó cada pueblo.';
    case 'ciencia': {
      const h = datos.reglas.horizonte;
      const meta = datos.reglasPorTamano[estado.tamano].etapasHorizonte;
      const tec = datos.tecnologias[h.tecnologiaRequerida]?.nombre ?? h.tecnologiaRequerida;
      return `${h.nombre}: ${meta} etapas compradas con oro en una Academia (pide ${tec}).`;
    }
    case 'puntuacion':
      return `Al llegar al turno ${estado.limiteTurnos}, gana quien tenga más puntos.`;
  }
}

export function crearPantallaProgreso(raiz: HTMLElement, f: FuenteProgreso): PantallaProgreso {
  const fondo = el('div', 'pantalla pantalla-progreso');
  fondo.hidden = true;
  fondo.setAttribute('role', 'dialog');
  const hoja = el('div', 'pantalla-hoja progreso-hoja');
  fondo.append(hoja);
  raiz.append(fondo);
  fondo.addEventListener('click', (e) => {
    if (e.target === fondo) cerrar();
  });

  function cerrar(): void {
    fondo.hidden = true;
  }

  function armar(): void {
    const { datos } = f;
    const estado = f.estado();
    const yo = f.yo();
    const progreso = f.progreso();
    const conocidos = new Set<IdJugador>([yo, ...(estado.jugadores[yo]?.conocidos ?? [])]);
    const nodos: Node[] = [el('h2', 'pantalla-titulo', 'Camino a la victoria'), el('div', 'pantalla-nota', `Turno ${estado.turno} de ${estado.limiteTurnos}. Los pueblos que aún no conoces salen como «?».`)];

    for (const via of estado.config.victoriasActivas) {
      const sec = el('section', 'progreso-via');
      sec.append(el('h3', 'tarjeta-seccion', NOMBRE_VIA[via]), el('div', 'progreso-explica', explicacion(datos, estado, via)));
      for (const id of estado.ordenJugadores) {
        const j = estado.jugadores[id];
        if (j === undefined) continue;
        const filaP = el('div', 'progreso-fila');
        if (!conocidos.has(id)) {
          filaP.append(el('span', 'emblema emblema-chico emblema-desconocido', '?'), el('span', 'progreso-nombre', 'Pueblo sin conocer'), barra(0, '?', 'progreso-barra progreso-oculta'));
          sec.append(filaP);
          continue;
        }
        const p = progreso[id]?.[via];
        const ganada = estado.victorias.some((v) => v.jugador === id && v.via === via);
        const nombre = el('span', 'progreso-nombre', id === yo ? `${j.nombre} (tú)` : j.nombre);
        if (j.eliminado) nombre.append(el('span', 'progreso-marca progreso-fuera', 'fuera'));
        else if (ganada) nombre.append(el('span', 'progreso-marca progreso-ganada', 'ganada'));
        else if (p?.cerca === true) nombre.append(el('span', 'progreso-marca progreso-cerca', 'cerca'));
        const b = barra(p?.fraccion ?? 0, p?.detalle ?? '—', 'progreso-barra');
        b.style.setProperty('--color-pueblo', j.color);
        filaP.append(emblemaSvg(datos.pueblos[j.pueblo]?.aspecto.emblema, j.color, 'emblema emblema-chico'), nombre, b);
        sec.append(filaP);
      }
      nodos.push(sec);
    }

    // Las etapas del Horizonte con su nombre propio (las tuyas marcadas).
    if (estado.config.victoriasActivas.includes('ciencia')) {
      const h = datos.reglas.horizonte;
      const meta = datos.reglasPorTamano[estado.tamano].etapasHorizonte;
      const mias = etapasHorizonteDe(estado, yo);
      const lista = el('ol', 'progreso-etapas');
      h.etapas.slice(0, meta).forEach((e, k) => {
        const li = el('li', k < mias ? 'progreso-etapa-hecha' : '');
        li.append(el('b', '', e.nombre), document.createTextNode(` · ${costoEtapaHorizonte(datos, estado.tamano, k) ?? '?'} de oro. ${e.descripcion}`));
        lista.append(li);
      });
      nodos.push(el('h3', 'tarjeta-seccion', `${h.nombre}: tus etapas`), lista);
    }
    nodos.push(boton('Volver al mapa', null, true, cerrar));
    hoja.replaceChildren(...nodos);
  }

  return {
    abrir() {
      armar();
      fondo.hidden = false;
      hoja.scrollTop = 0;
    },
    cerrar,
    abierta: () => !fondo.hidden,
    refrescar() {
      if (!fondo.hidden) armar();
    },
  };
}
