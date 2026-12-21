// Pantalla de investigación (se abre al tocar la ciencia): la actual con su barra, las que se
// pueden empezar (de accionesValidas) con su costo y lo que desbloquean, y las ya aprendidas.
// Versión simple de la etapa 3; el árbol completo llega en la etapa 4.
import type { Accion, DatosJuego, DefTecnologia, EstadoJuego, IdJugador, SoloLectura } from '../engine/types.ts';
import { barra, boton, el, plural } from './dom.ts';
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
  hacer(accion: Accion): void;
}

/** "Desbloquea: Granero, Arquero". */
function textoDesbloquea(datos: SoloLectura<DatosJuego>, t: SoloLectura<DefTecnologia>): string {
  const partes = [
    ...(t.desbloquea.unidades ?? []).map((u) => nombreUnidad(datos, u)),
    ...(t.desbloquea.edificios ?? []).map((b) => datos.edificios[b]?.nombre ?? b),
    ...(t.desbloquea.mejoras ?? []).map((m) => datos.mejoras[m]?.nombre ?? m),
  ];
  return partes.length > 0 ? `Desbloquea: ${partes.join(', ')}` : '';
}

export function crearPantallaInvestigacion(raiz: HTMLElement, f: FuenteInvestigacion): PantallaInvestigacion {
  const fondo = el('div', 'pantalla');
  fondo.hidden = true;
  fondo.setAttribute('role', 'dialog');
  const hoja = el('div', 'pantalla-hoja');
  fondo.append(hoja);
  raiz.append(fondo);

  function dibujar(): void {
    const { datos } = f;
    const estado = f.estado();
    const j = estado.jugadores[f.yo()];
    if (j === undefined) return;
    const cerrarBtn = boton('Volver al mapa', null, true, cerrar, 'pantalla-cerrar');
    const cabeza = el('div', 'pantalla-cabeza');
    cabeza.append(el('h2', 'pantalla-titulo', 'Investigación'), cerrarBtn);
    const porTurno = j.ultimoIngreso.ciencia;
    const nodos: Node[] = [cabeza, el('div', 'pantalla-nota', `Ciencia en la barra: ${j.progresoInvestigacion} · +${porTurno} por turno. Cambiar de investigación no pierde nada.`)];

    const turnos = (costo: number): string => {
      const falta = Math.max(0, costo - j.progresoInvestigacion);
      if (falta === 0) return 'se completa al terminar el turno';
      if (porTurno <= 0) return 'sin ciencia por turno';
      return `unos ${plural(Math.ceil(falta / porTurno), 'turno', 'turnos')}`;
    };

    const actual = j.investigacionActual === null ? undefined : datos.tecnologias[j.investigacionActual];
    if (actual !== undefined) {
      const caja = el('div', 'tec tec-actual');
      caja.append(
        el('div', 'tec-nombre', `Investigando: ${actual.nombre}`),
        barra(j.progresoInvestigacion / actual.costo, `${Math.min(j.progresoInvestigacion, actual.costo)}/${actual.costo} · ${turnos(actual.costo)}`, 'barra-ciencia'),
        el('div', 'tec-detalle', textoDesbloquea(datos, actual)),
        el('div', 'tec-descripcion', actual.descripcion),
      );
      nodos.push(caja);
    } else {
      nodos.push(el('div', 'pantalla-aviso', 'Elige qué investigar: la ciencia se guarda mientras tanto.'));
    }

    // Investigables = las acciones 'investigar' válidas (el motor decide; aquí no se recalcula).
    const investigables = f
      .validas()
      .filter((a): a is Extract<Accion, { tipo: 'investigar' }> => a.tipo === 'investigar' && a.tecnologia !== j.investigacionActual);
    if (investigables.length > 0) nodos.push(el('h3', 'pantalla-seccion', 'Puedes investigar'));
    for (const a of investigables) {
      const t = datos.tecnologias[a.tecnologia];
      if (t === undefined) continue;
      const caja = el('div', 'tec');
      caja.append(
        el('div', 'tec-nombre', t.nombre),
        el('div', 'tec-detalle', `${t.costo} de ciencia · ${turnos(t.costo)}`),
        el('div', 'tec-detalle', textoDesbloquea(datos, t)),
        el('div', 'tec-descripcion', t.descripcion),
        boton(actual === undefined ? 'Investigar' : 'Cambiar a esta', null, true, () => f.hacer(a), 'boton-principal'),
      );
      nodos.push(caja);
    }
    if (investigables.length === 0 && actual === undefined) {
      nodos.push(el('div', 'pantalla-nota', 'No queda nada por investigar en esta era (llega más en la etapa 4).'));
    }

    if (j.tecnologiasConocidas.length > 0) {
      nodos.push(el('h3', 'pantalla-seccion', 'Ya sabes'));
      nodos.push(el('div', 'pantalla-nota', j.tecnologiasConocidas.map((t) => nombreTecnologia(datos, t)).join(' · ')));
    }
    nodos.push(el('div', 'pantalla-pie', `Semilla del mapa: ${estado.semilla}`));
    const desplazado = hoja.scrollTop;
    hoja.replaceChildren(...nodos);
    hoja.scrollTop = desplazado;
  }

  function abrir(): void {
    fondo.hidden = false;
    hoja.scrollTop = 0;
    dibujar();
  }
  function cerrar(): void {
    fondo.hidden = true;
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
