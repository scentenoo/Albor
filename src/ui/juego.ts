// Controlador de la partida en pantalla: convierte toques en acciones del motor y, cada vez que
// el estado cambia, vuelve a dibujar el mapa, la línea de recursos, la tarjeta y los avisos.
//
// Qué hace un toque en el mapa (en este orden):
//  1. Con una unidad propia elegida: casilla clara → moverse; casilla roja → previsión de combate.
//  2. Casilla con unidad propia → tarjeta de la unidad (otro toque ahí: la ciudad, si hay).
//  3. Casilla con ciudad propia → tarjeta de la ciudad.
//  4. Ciudad de un rival conocido → diplomacia (etapa 5).
//  5. Cualquier otra casilla vista → tarjeta de la casilla. Niebla 0 o fuera del mapa → cierra.
//
// Etapa 5: tras "Terminar turno" juegan los rivales (turnoRival.ts). Mientras tanto los avisos se
// juntan y al final sale un resumen de 3 líneas; luego los avisos que quedan, uno a la vez.
import { Vector3 } from 'three';
import { eventoVisiblePara } from '../engine/eventos.ts';
import { igualHex, indiceDeHex } from '../engine/hex.ts';
import type { Accion, EstadoJuego, Evento, IdCiudad, IdJugador, IdUnidad, Lugar, SoloLectura, VictoriaLograda } from '../engine/types.ts';
import type { Escena } from '../render/escena.ts';
import { jugadorPantalla } from '../render/jugadorPantalla.ts';
import type { MapaDibujado } from '../render/mapa3d.ts';
import { crearMiniaturas } from '../render/miniaturas.ts';
import { detalleUnidad } from '../render/piezas.ts';
import { crearAvisos } from './avisos.ts';
import { crearBotonTurno } from './botonTurno.ts';
import { contenidoCasilla, contenidoCiudad, contenidoPrevision, contenidoUnidad, opcionesUnidad, type Contexto } from './contenidos.ts';
import { crearEtiquetas } from './etiquetas.ts';
import { crearPantallaFin } from './fin.ts';
import { crearGuardadoAuto, type GuardadoAuto } from './guardado.ts';
import { crearPantallaInvestigacionPerezosa } from './investigacionPerezosa.ts';
import type { PantallaDiplomacia } from './diplomacia.ts';
import { alCambiar, enviar, motivoRechazo, motor, nuevaPartida, partidaActual, partidaSiHay, sortearSemilla, type Eleccion } from './partida.ts';
import type { PantallaProgreso } from './progreso.ts';
import { crearLineaRecursos } from './recursos.ts';
import { crearTarjeta } from './tarjeta.ts';
import { textoEvento, type TextoAviso } from './textos.ts';
import { cargarIA, crearTurnoRival } from './turnoRival.ts';

/** Qué está elegido ahora (unión discriminada por `tipo`, como en las acciones). */
type Seleccion =
  | { tipo: 'casilla'; indice: number }
  | { tipo: 'unidad'; id: IdUnidad }
  | { tipo: 'ciudad'; id: IdCiudad }
  | { tipo: 'prevision'; unidad: IdUnidad; indice: number };

export interface Juego {
  /** Llamar después de cada dibujo: mueve la tarjeta y los letreros con la cámara. */
  despuesDeDibujar(): void;
  /** Toque simple en el mapa, en píxeles del canvas. */
  tocar(x: number, y: number): void;
}

/** Cómo arranca el juego (etapa 6). */
export interface OpcionesJuego {
  /** Guardado automático encendido (apagado con parámetros de prueba en la dirección). */
  guardar: boolean;
  /** La partida viene del guardado ("Seguir partida"); `aviso` = el de cargarPartida (otros datos). */
  cargada: { aviso: string | null } | null;
}

export function crearJuego(
  capa: HTMLElement,
  esc: Escena,
  mapa: MapaDibujado,
  params: URLSearchParams,
  /** Muestra la pantalla de elegir pueblo, rivales y dificultad (para "Nueva partida"). */
  pedirPueblo: (alElegir: (eleccion: Eleccion) => void) => void,
  opciones: OpcionesJuego = { guardar: false, cargada: null },
): Juego {
  const datos = motor.datos;
  let estado: SoloLectura<EstadoJuego> = partidaActual(); // copia de lectura de la partida actual
  let yo = jugadorPantalla(estado).id;
  let validas: readonly Accion[] = motor.accionesValidas(estado, yo);
  let sel: Seleccion | null = null;
  let reiniciando = false;

  const etiquetas = crearEtiquetas(capa);
  const recursos = crearLineaRecursos(
    capa,
    datos,
    () => {
      cerrarTarjeta();
      investigacion.abrir();
    },
    () => {
      cerrarTarjeta();
      abrirProgreso();
    },
  );
  const botonTurno = crearBotonTurno(capa, terminarTurno, siguienteUnidad);
  const tarjeta = crearTarjeta(capa, () => {
    sel = null;
    mapa.seleccionar(null);
    mapa.resaltar(null);
  });
  const avisos = crearAvisos(capa, () => colocarTarjeta());
  // Etapa 6: guardado automático (src/ui/guardado.ts). Si no se puede guardar, un aviso discreto por partida.
  const guardado: GuardadoAuto | null = opciones.guardar ? crearGuardadoAuto(partidaSiHay, (texto) => avisos.agregar(texto, 'malo')) : null;
  const investigacion = crearPantallaInvestigacionPerezosa(capa, {
    datos,
    estado: () => estado,
    yo: () => yo,
    validas: () => validas,
    sugerencias: () => motor.sugerirInvestigacion(estado, yo),
    hacer,
  });
  const fin = crearPantallaFin(capa, motor, () => {
    fin.cerrar();
    pedirPueblo((eleccion) => {
      reiniciando = true;
      nuevaPartida(params, eleccion, sortearSemilla());
    });
  });

  // --- Pantallas que se cargan aparte (import dinámico): diplomacia y camino a la victoria ----
  let diplomacia: PantallaDiplomacia | null = null;
  let progreso: PantallaProgreso | null = null;
  function abrirDiplomacia(rival: IdJugador): void {
    cerrarTarjeta();
    investigacion.cerrar();
    if (diplomacia !== null) return diplomacia.abrir(rival);
    import('./diplomacia.ts')
      .then((m) => {
        diplomacia ??= m.crearPantallaDiplomacia(capa, {
          datos,
          estado: () => estado,
          yo: () => yo,
          validas: () => validas,
          hacer,
          motivo: motivoRechazo,
          puntos: (j) => motor.puntos(estado, j),
        });
        diplomacia.abrir(rival);
      })
      .catch((e: unknown) => console.warn('[diplomacia] no pude cargar la pantalla:', e));
  }
  function abrirProgreso(): void {
    investigacion.cerrar();
    if (progreso !== null) return progreso.abrir();
    import('./progreso.ts')
      .then((m) => {
        progreso ??= m.crearPantallaProgreso(capa, { datos, estado: () => estado, yo: () => yo, progreso: () => motor.progresoVictorias(estado) });
        progreso.abrir();
      })
      .catch((e: unknown) => console.warn('[progreso] no pude cargar la pantalla:', e));
  }

  // --- Turno de los rivales ------------------------------------------------------------------
  /** true mientras se reproduce el turno rival: los avisos se juntan para el resumen. */
  let reproduciendo = false;
  /** Avisos juntados durante la reproducción, con la importancia de su evento. */
  let juntados: { aviso: TextoAviso; importancia: number; personal: boolean; ev: SoloLectura<Evento> }[] = [];
  /** Primera victoria vista durante la reproducción (se anuncia al terminar). */
  let victoriaPendiente: SoloLectura<VictoriaLograda> | null = null;
  const turnoRival = crearTurnoRival(capa, {
    datos,
    yo: () => yo,
    mirar: (lugar) => {
      if (lugar.mundo !== mapa.mundo) return;
      const i = indiceDe(lugar.hex);
      if (i === null) return;
      const c = mapa.centroDe(i);
      esc.camara.centrar(c.x, c.z);
    },
    alEmpezar: () => {
      reproduciendo = true;
      juntados = [];
      victoriaPendiente = null;
      cerrarTarjeta();
    },
    alTerminar: () => {
      reproduciendo = false;
      mostrarResumen();
    },
  });
  // La IA se pide en segundo plano poco después de arrancar (así el primer "Terminar turno" no espera).
  window.setTimeout(() => void cargarIA(), 2000);

  // Miniaturas 3D de la cuadrícula de compras: se dibujan una vez con el renderer del mapa (caché).
  const miniaturas = crearMiniaturas(esc.renderer);
  function miniatura(que: 'unidad' | 'edificio', id: string, alListo: (url: string) => void): string | null {
    const j = estado.jugadores[yo];
    const color = j?.color ?? '#ffffff';
    if (que === 'edificio') return miniaturas.edificio(id, color, alListo);
    const def = datos.unidades[id];
    if (def === undefined) return null;
    return miniaturas.unidad(def, detalleUnidad(datos.pueblos[j?.pueblo ?? '']?.aspecto.detalleUnidad), color, alListo);
  }

  function contexto(): Contexto {
    return { datos, estado, yo, validas, hacer, motivo: motivoRechazo, miniatura };
  }

  /** Manda la acción; si el motor la rechaza, el motivo va a un aviso. Devuelve si se hizo. */
  function hacer(accion: Accion): boolean {
    const r = enviar(accion); // si sale bien, el oyente de abajo ya redibujó todo
    if (!r.ok) {
      avisos.urgente(r.motivo);
      return false;
    }
    // Después de algunas acciones conviene elegir otra cosa.
    if (accion.tipo === 'fundar-ciudad') {
      const nueva = r.eventos.find((e) => e.tipo === 'ciudad-fundada');
      sel = nueva !== undefined && nueva.tipo === 'ciudad-fundada' ? { tipo: 'ciudad', id: nueva.ciudad } : null;
    } else if (accion.tipo === 'atacar') {
      sel = estado.unidades[accion.unidad] !== undefined ? { tipo: 'unidad', id: accion.unidad } : null;
    } else if (accion.tipo === 'mover-unidad') {
      // Formato 5: entrar a un asentamiento libre lo toma; se abre la ciudad nueva.
      const toma = r.eventos.find((e) => e.tipo === 'asentamiento-sumado');
      if (toma !== undefined && toma.tipo === 'asentamiento-sumado') sel = { tipo: 'ciudad', id: toma.ciudad };
    } else if (accion.tipo === 'investigar') {
      investigacion.cerrar();
    }
    refrescarSeleccion();
    if (accion.tipo === 'terminar-turno') jugarRivalesSiToca();
    return true;
  }

  /** Si ahora le toca a un rival (no humano) y la partida sigue, se reproduce su turno. */
  function jugarRivalesSiToca(): void {
    const activo = estado.jugadores[estado.jugadorActivo];
    if (activo === undefined || activo.esHumano || estado.final.estado === 'terminada' || turnoRival.enCurso()) return;
    void turnoRival.jugar();
  }

  /** Qué tanto importa un evento para el resumen del turno rival (0 = no va al resumen). */
  function importancia(ev: SoloLectura<Evento>): number {
    switch (ev.tipo) {
      case 'victoria':
        return 100;
      case 'partida-terminada':
        return 95;
      case 'ciudad-capturada':
        return ev.deJugador === yo ? 90 : 70;
      case 'guerra-declarada':
        return 85;
      case 'paz-firmada':
        return 80;
      case 'cerca-de-ganar':
        return 75;
      case 'tecnologia-completada':
        return datos.tecnologias[ev.tecnologia]?.esCumbre === true ? 65 : 0;
      case 'guerra-avisada':
        return 60;
      case 'paz-propuesta':
        return 58;
      case 'paz-rechazada':
        return 55;
      case 'jugador-eliminado':
        return 54;
      case 'tregua-terminada':
        return 50;
      case 'ciudad-fundada':
        return ev.jugador === yo ? 0 : 45;
      case 'combate':
        return 40;
      case 'unidad-destruida':
        return ev.dueno === yo ? 38 : 0;
      case 'jugador-conocido':
        return 30;
      default:
        return 0;
    }
  }

  /** Pone un aviso (con sus extras: centrar la cámara, abrir la diplomacia o responder la paz). */
  function ponerAviso(t: TextoAviso, ev: SoloLectura<Evento>): void {
    if (ev.tipo === 'paz-propuesta' && ev.a === yo) {
      const de = ev.por;
      avisos.preguntar(t.texto, t.tono, [
        { texto: 'Rechazar', alTocar: () => void hacer({ tipo: 'responder-paz', jugador: yo, de, acepta: false }) },
        { texto: 'Aceptar la paz', principal: true, alTocar: () => void hacer({ tipo: 'responder-paz', jugador: yo, de, acepta: true }) },
      ]);
      return;
    }
    const lugar = t.lugar;
    const rival = t.diplomacia;
    const alTocar = rival !== undefined ? () => abrirDiplomacia(rival) : lugar !== undefined ? () => mirarA(lugar) : undefined;
    avisos.agregar(t.texto, t.tono, alTocar);
  }

  /** Al terminar el turno rival: resumen de 3 líneas y después los avisos que faltan, uno a la vez. */
  function mostrarResumen(): void {
    if (estado.final.estado === 'terminada') {
      juntados = []; // ya está la pantalla del final: sin avisos detrás
      return;
    }
    avisos.limpiar(); // lo que quedaba en la fila de antes del turno rival ya es viejo: primero el resumen
    const orden = juntados.map((x, k) => ({ ...x, k })).sort((a, b) => b.importancia - a.importancia || a.k - b.k);
    const top = orden.filter((x) => x.importancia > 0).slice(0, 3);
    const lineas = top.map((x) => `· ${x.aviso.texto}`);
    const titulo = `Tu turno (${estado.turno} de ${estado.limiteTurnos})`;
    if (lineas.length > 0) avisos.preguntar([titulo, ...lineas].join('\n'), 'info', [{ texto: 'A jugar', principal: true, alTocar: () => {} }]);
    else avisos.agregar(`${titulo}. Sin novedades a la vista`, 'info');
    // Lo que no entró al resumen y te toca a ti (o es importante), en orden de llegada.
    const enResumen = new Set(top.map((x) => x.k));
    for (const x of juntados.map((y, k) => ({ ...y, k }))) {
      const pregunta = x.ev.tipo === 'paz-propuesta' && x.ev.a === yo;
      if (pregunta || (!enResumen.has(x.k) && (x.personal || x.importancia > 0))) ponerAviso(x.aviso, x.ev);
    }
    juntados = [];
    pedirInvestigacion();
    if (victoriaPendiente !== null && !fin.abierta()) fin.anunciar(estado, yo, victoriaPendiente);
    victoriaPendiente = null;
  }

  // --- Cuando cambia el estado ---------------------------------------------------------------

  function alCambiarEstado(nuevo: SoloLectura<EstadoJuego>, eventos: readonly SoloLectura<Evento>[]): void {
    const anterior = estado;
    estado = nuevo;
    yo = jugadorPantalla(estado).id;
    validas = motor.accionesValidas(estado, yo);
    // Cuándo se guarda (contrato): partida nueva, al empezar tu turno (ya jugaron los rivales) y al terminar.
    const empiezaMiTurno = estado.jugadorActivo === yo && (anterior.jugadorActivo !== yo || anterior.turno !== estado.turno);
    const recienTerminada = anterior.final.estado !== 'terminada' && estado.final.estado === 'terminada';
    if (reiniciando) guardado?.nuevaPartida();
    if (guardado !== null && (reiniciando || empiezaMiTurno || recienTerminada)) guardado.guardar(estado);
    if (reiniciando) {
      reiniciando = false;
      sel = null;
      avisos.limpiar();
      mapa.reiniciar(estado);
      esc.camara.configurar(mapa.limites(), mapa.centroInicio());
      bienvenida();
    } else {
      mapa.actualizar(estado);
    }
    refrescarPantalla();
    // Solo lo que este jugador debe saber (contrato, "Eventos públicos y avisos").
    const visibles = eventos.filter((ev) => eventoVisiblePara(datos, estado, ev, yo));
    for (const ev of visibles) {
      const t = textoEvento(datos, anterior, estado, ev, yo);
      if (t === null) continue;
      if (reproduciendo) juntados.push({ aviso: t, importancia: importancia(ev), personal: ev.jugador === yo, ev });
      else ponerAviso(t, ev);
    }
    if (!reproduciendo && visibles.some((e) => e.tipo === 'turno-iniciado')) pedirInvestigacion();
    // Primera victoria (P5-9): aviso grande con "Ver final" / "Seguir jugando".
    const victoria = anterior.final.estado === 'en-curso' ? visibles.find((e) => e.tipo === 'victoria') : undefined;
    if (victoria !== undefined && victoria.tipo === 'victoria' && estado.final.estado === 'ganada') {
      if (reproduciendo) victoriaPendiente = victoria.victoria;
      else {
        cerrarTarjeta();
        fin.anunciar(estado, yo, victoria.victoria);
      }
    }
    if (visibles.some((e) => e.tipo === 'partida-terminada')) {
      cerrarTarjeta();
      investigacion.cerrar();
      diplomacia?.cerrar();
      progreso?.cerrar();
      avisos.limpiar(); // el final se lee solo, sin avisos encima
      victoriaPendiente = null;
      fin.mostrar(estado, yo);
    }
  }

  /** Todo lo que se dibuja fuera del 3D: recursos, botón, letreros, tarjeta, investigación. */
  function refrescarPantalla(): void {
    const j = estado.jugadores[yo];
    if (j !== undefined) {
      // Marca en los puntos si alguien que conoces (o tú) ya anunció que está cerca de ganar.
      const alerta = [yo, ...j.conocidos].some((id) => (estado.jugadores[id]?.cercaDeGanar.length ?? 0) > 0);
      recursos.actualizar(j, estado.turno, estado.limiteTurnos, motor.puntos(estado, yo), alerta);
    }
    const terminada = estado.final.estado === 'terminada';
    botonTurno.actualizar(pendientes().length, estado.jugadorActivo === yo, terminada);
    const m = estado.mundos[mapa.mundo];
    etiquetas.poner(
      Object.values(estado.ciudades)
        .filter((c) => c.mundo === mapa.mundo)
        .flatMap((c) => {
          const i = m === undefined ? null : indiceDeHex(m, c.posicion);
          if (i === null || (m?.niebla[yo]?.[i] ?? 0) !== 2) return [];
          return [{ indice: i, texto: `${c.nombre} · ${c.poblacion}`, propio: c.dueno === yo }];
        }),
    );
    refrescarSeleccion();
    investigacion.refrescar();
    diplomacia?.refrescar();
    progreso?.refrescar();
    esc.pedirDibujo();
  }

  /** Centra la cámara en un lugar del mapa (si es del mundo dibujado) y cierra lo que tape. */
  function mirarA(lugar: SoloLectura<Lugar>): void {
    if (lugar.mundo !== mapa.mundo) return;
    const i = indiceDe(lugar.hex);
    if (i === null) return;
    investigacion.cerrar();
    const c = mapa.centroDe(i);
    esc.camara.centrar(c.x, c.z);
    sel = { tipo: 'casilla', indice: i };
    refrescarSeleccion();
  }

  function pedirInvestigacion(): void {
    const j = estado.jugadores[yo];
    if (j !== undefined && j.investigacionActual === null && validas.some((a) => a.tipo === 'investigar')) {
      avisos.agregar('Elige qué investigar: toca la ciencia, arriba', 'info');
    }
  }

  /** Centra la cámara en tu capital si la tienes a la vista; si no, queda en tu inicio. */
  function centrarEnCapital(): void {
    const j = estado.jugadores[yo];
    const capital = j?.capitalOriginal === null || j === undefined ? undefined : estado.ciudades[j.capitalOriginal];
    const propia = capital?.dueno === yo ? capital : Object.values(estado.ciudades).find((c) => c.dueno === yo);
    if (propia === undefined || propia.mundo !== mapa.mundo) return;
    const i = indiceDe(propia.posicion);
    if (i === null) return;
    const c = mapa.centroDe(i);
    esc.camara.centrar(c.x, c.z);
  }

  function bienvenida(): void {
    avisos.agregar(`Turno 1 de ${estado.limiteTurnos}. Toca dos veces tu colono y funda tu primera ciudad`, 'info');
    pedirInvestigacion();
  }

  // --- Selección y tarjeta -------------------------------------------------------------------

  function indiceDe(h: { q: number; r: number }): number | null {
    const m = estado.mundos[mapa.mundo];
    return m === undefined ? null : indiceDeHex(m, h);
  }

  function nieblaEn(i: number): 0 | 1 | 2 {
    return estado.mundos[mapa.mundo]?.niebla[yo]?.[i] ?? 0;
  }

  /** Casilla donde va la tarjeta y el anillo de la selección actual. */
  let indiceTarjeta: number | null = null;
  // Unidad propia: el primer toque solo la elige y marca a dónde puede ir (la tarjeta taparía
  // casillas vecinas); un segundo toque sobre ella abre la tarjeta con info y acciones.
  let tarjetaDeUnidad = false;

  function cerrarTarjeta(): void {
    sel = null;
    tarjetaDeUnidad = false;
    tarjeta.cerrar();
    mapa.seleccionar(null);
    mapa.resaltar(null);
    indiceTarjeta = null;
  }

  /** Arma la tarjeta y los resaltes de la selección actual con el estado de ahora. */
  function refrescarSeleccion(): void {
    const ctx = contexto();
    const s = sel;
    if (s === null) {
      cerrarTarjeta();
      return;
    }
    switch (s.tipo) {
      case 'unidad': {
        const u = estado.unidades[s.id];
        const i = u === undefined ? null : indiceDe(u.posicion);
        if (u === undefined || i === null || nieblaEn(i) !== 2) return cerrarTarjeta();
        const op = u.dueno === yo ? opcionesUnidad(ctx, u) : { mover: [], atacar: [], tomar: [] };
        if (u.dueno === yo && !tarjetaDeUnidad) {
          // Solo selección y resaltes, sin tarjeta.
          indiceTarjeta = null;
          tarjeta.cerrar();
          mapa.seleccionar(i);
          mapa.resaltar({ mover: op.mover, atacar: op.atacar, tomar: op.tomar, trabajadas: [] });
          return;
        }
        mostrarEn(i, contenidoUnidad(ctx, u), { mover: op.mover, atacar: op.atacar, tomar: op.tomar, trabajadas: [] });
        return;
      }
      case 'ciudad': {
        const c = estado.ciudades[s.id];
        const i = c === undefined ? null : indiceDe(c.posicion);
        if (c === undefined || i === null || nieblaEn(i) !== 2) return cerrarTarjeta();
        const { nodos, trabajadas } = contenidoCiudad(ctx, c);
        const idx = trabajadas.map((h) => indiceDe(h)).filter((x): x is number => x !== null && x !== i);
        mostrarEn(i, nodos, { mover: [], atacar: [], trabajadas: idx });
        return;
      }
      case 'casilla': {
        const n = nieblaEn(s.indice);
        if (n === 0) return cerrarTarjeta();
        mostrarEn(s.indice, contenidoCasilla(ctx, mapa.mundo, s.indice, n), null);
        return;
      }
      case 'prevision': {
        const u = estado.unidades[s.unidad];
        const m = estado.mundos[mapa.mundo];
        const objetivo = m?.casillas[s.indice]?.hex;
        if (u === undefined || objetivo === undefined) return cerrarTarjeta();
        const p = motor.preverCombate(estado, s.unidad, objetivo);
        if (!p.posible) {
          avisos.urgente(p.motivo);
          sel = { tipo: 'unidad', id: s.unidad };
          return refrescarSeleccion();
        }
        const accion: Accion = { tipo: 'atacar', jugador: yo, unidad: s.unidad, objetivo: { q: objetivo.q, r: objetivo.r } };
        const nodos = contenidoPrevision(
          ctx,
          u,
          p,
          () => {
            hacer(accion);
          },
          () => {
            sel = { tipo: 'unidad', id: s.unidad };
            refrescarSeleccion();
          },
        );
        mostrarEn(s.indice, nodos, { mover: [], atacar: [s.indice], trabajadas: [] });
        return;
      }
    }
  }

  function mostrarEn(indice: number, nodos: Node[], resaltes: Parameters<MapaDibujado['resaltar']>[0]): void {
    indiceTarjeta = indice;
    tarjeta.mostrar(nodos);
    mapa.seleccionar(indice);
    mapa.resaltar(resaltes);
    colocarTarjeta();
  }

  const punto = new Vector3();
  function colocarTarjeta(): void {
    if (indiceTarjeta === null || !tarjeta.abierta()) return;
    punto.copy(mapa.puntoSobre(indiceTarjeta)).project(esc.camara.camara); // a coordenadas -1..1
    const { ancho, alto } = esc.tamano();
    tarjeta.colocar(((punto.x + 1) / 2) * ancho, ((1 - punto.y) / 2) * alto);
  }

  // --- Toques --------------------------------------------------------------------------------

  function tocar(x: number, y: number): void {
    const i = mapa.casillaEn(x, y);
    if (i === null || nieblaEn(i) === 0) return cerrarTarjeta();
    const m = estado.mundos[mapa.mundo];
    const casilla = m?.casillas[i];
    if (m === undefined || casilla === undefined) return cerrarTarjeta();

    // 1. Unidad propia elegida: mover o atacar según lo que el motor dice que se puede.
    const elegida = sel?.tipo === 'unidad' || sel?.tipo === 'prevision' ? estado.unidades[sel.tipo === 'unidad' ? sel.id : sel.unidad] : undefined;
    if (elegida !== undefined && elegida.dueno === yo) {
      const op = opcionesUnidad(contexto(), elegida);
      if (op.atacar.includes(i)) {
        sel = { tipo: 'prevision', unidad: elegida.id, indice: i };
        return refrescarSeleccion();
      }
      if (op.mover.includes(i) || op.tomar.includes(i)) {
        hacer({ tipo: 'mover-unidad', jugador: yo, unidad: elegida.id, destino: { q: casilla.hex.q, r: casilla.hex.r } });
        return;
      }
    }

    const visible = nieblaEn(i) === 2;
    const unidad = visible ? Object.values(estado.unidades).find((u) => u.mundo === mapa.mundo && igualHex(u.posicion, casilla.hex)) : undefined;
    const ciudad = visible ? Object.values(estado.ciudades).find((c) => c.mundo === mapa.mundo && igualHex(c.posicion, casilla.hex)) : undefined;

    // 2. Unidad propia: 1.er toque la elige (sin tarjeta), 2.º abre su tarjeta,
    //    3.º pasa a la ciudad o a la casilla de debajo.
    const yaElegida = unidad !== undefined && sel?.tipo === 'unidad' && sel.id === unidad.id;
    if (unidad !== undefined && unidad.dueno === yo && !yaElegida) {
      sel = { tipo: 'unidad', id: unidad.id };
      tarjetaDeUnidad = false;
    } else if (unidad !== undefined && unidad.dueno === yo && yaElegida && !tarjetaDeUnidad) {
      tarjetaDeUnidad = true;
    } else if (ciudad !== undefined && ciudad.dueno === yo && !(sel?.tipo === 'ciudad' && sel.id === ciudad.id)) {
      // 3. Ciudad propia.
      sel = { tipo: 'ciudad', id: ciudad.id };
    } else if (ciudad !== undefined && ciudad.dueno !== yo && (estado.jugadores[yo]?.conocidos.includes(ciudad.dueno) ?? false)) {
      // 4. Ciudad de un rival conocido: diplomacia con su dueño (P5-4).
      abrirDiplomacia(ciudad.dueno);
      return;
    } else if (sel?.tipo === 'casilla' && sel.indice === i) {
      // Tocar de nuevo la misma casilla: cierra (o vuelve a la unidad si hay).
      sel = unidad !== undefined && unidad.dueno === yo ? { tipo: 'unidad', id: unidad.id } : null;
    } else {
      // 5. Casilla (muestra también lo ajeno: asentamiento, unidad o ciudad de otro).
      sel = { tipo: 'casilla', indice: i };
    }
    refrescarSeleccion();
  }

  // --- Turno ---------------------------------------------------------------------------------

  /** Unidades propias que aún pueden moverse, atacar o fundar (según accionesValidas). */
  function pendientes(): IdUnidad[] {
    const ids: IdUnidad[] = [];
    for (const a of validas) {
      if ((a.tipo === 'mover-unidad' || a.tipo === 'atacar' || a.tipo === 'fundar-ciudad') && !ids.includes(a.unidad)) ids.push(a.unidad);
    }
    // Mismo orden que el motor (por número de id).
    return ids.sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  }

  function siguienteUnidad(): void {
    const lista = pendientes();
    if (lista.length === 0) return;
    const actual = sel?.tipo === 'unidad' ? lista.indexOf(sel.id) : -1;
    const id = lista[(actual + 1) % lista.length]!;
    const u = estado.unidades[id];
    if (u === undefined) return;
    sel = { tipo: 'unidad', id };
    tarjetaDeUnidad = false;
    const i = indiceDe(u.posicion);
    if (i !== null) {
      const c = mapa.centroDe(i);
      esc.camara.centrar(c.x, c.z);
    }
    refrescarSeleccion();
  }

  function terminarTurno(): void {
    if (estado.final.estado === 'terminada') {
      fin.mostrar(estado, yo);
      return;
    }
    cerrarTarjeta();
    hacer({ tipo: 'terminar-turno', jugador: yo });
  }

  // --- Arranque ------------------------------------------------------------------------------

  alCambiar(alCambiarEstado);
  refrescarPantalla();
  if (opciones.cargada === null) {
    guardado?.guardar(estado); // partida nueva: se guarda enseguida (pisa la anterior)
    bienvenida();
  } else {
    // Seguir partida: cámara en la capital (o en el inicio) y un aviso de dónde quedaste.
    centrarEnCapital();
    avisos.agregar(`Seguimos: turno ${estado.turno} de ${estado.limiteTurnos}`, 'info');
    if (opciones.cargada.aviso !== null) avisos.agregar(opciones.cargada.aviso, 'malo');
    pedirInvestigacion();
    if (estado.final.estado === 'terminada') fin.mostrar(estado, yo);
  }
  // Si el primero en jugar es un rival (no pasa hoy: el humano va primero), juega ya.
  jugarRivalesSiToca();
  // ?panel=diplomacia|victorias (para capturas y pruebas a ojo): abre esa pantalla al empezar. La
  // diplomacia se abre con el primer rival conocido (o el primero, si aún no conoces a nadie).
  const panel = params.get('panel');
  if (panel === 'victorias') abrirProgreso();
  // ?panel=fin: la pantalla final con la crónica ("Así va la partida" si aún no termina).
  if (panel === 'fin') fin.mostrar(estado, yo);
  if (panel === 'diplomacia') {
    const rival = estado.jugadores[yo]?.conocidos[0] ?? estado.ordenJugadores.find((id) => id !== yo);
    if (rival !== undefined) abrirDiplomacia(rival);
  }

  return {
    tocar,
    despuesDeDibujar() {
      colocarTarjeta();
      const { ancho, alto } = esc.tamano();
      etiquetas.colocar(esc.camara.camara, ancho, alto, (i) => mapa.puntoSobre(i, 1.4)); // por encima de la bandera de la capital
    },
  };
}
