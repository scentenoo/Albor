// Textos en español para los avisos: qué pasó, dicho corto.
// Solo se avisa lo importante y lo que le concierne al jugador de la pantalla.
import { indiceDeHex } from '../engine/hex.ts';
import { porcentajeInspiracion } from '../engine/investigacion.ts';
import type { DatosJuego, EstadoJuego, Evento, IdJugador, Lugar, NivelCamino, SoloLectura } from '../engine/types.ts';
import { claveAceptaPaz, entreComillas, frase, liderDe, NOMBRE_VIA, nombreJugador } from './rivales.ts';

type Datos = SoloLectura<DatosJuego>;
type Estado = SoloLectura<EstadoJuego>;

export type TonoAviso = 'info' | 'bueno' | 'malo';

export interface TextoAviso {
  texto: string;
  tono: TonoAviso;
  /** Si está, tocar el aviso centra la cámara ahí (p. ej. donde apareció una rama nueva). */
  lugar?: SoloLectura<Lugar>;
  /** Etapa 5: si está, tocar el aviso abre la diplomacia con ese pueblo. */
  diplomacia?: IdJugador;
}

export function nombreUnidad(datos: Datos, tipo: string): string {
  return datos.unidades[tipo]?.nombre ?? tipo;
}

export function nombreTecnologia(datos: Datos, id: string): string {
  return datos.tecnologias[id]?.nombre ?? id;
}

/** Nombre del camino en la tarjeta de la casilla (contratos.md, "Caminos por niveles"). */
export function nombreCamino(nivel: NivelCamino, rio: boolean): string {
  if (rio) return { tierra: 'Puente de madera', piedra: 'Puente de piedra', tren: 'Puente de hierro' }[nivel];
  return { tierra: 'Camino de tierra', piedra: 'Calzada de piedra', tren: 'Vía de tren' }[nivel];
}

/** Qué hace cada nivel, dicho corto (reglas.caminos.niveles: 6, 4 y 3 doceavos de punto). */
export function efectoCamino(nivel: NivelCamino): string {
  return { tierra: 'moverse cuesta la mitad', piedra: 'moverse cuesta un tercio', tren: 'hasta 8 casillas por turno' }[nivel];
}

/** Cómo quedan los caminos al aprender la tecnología de un nivel (para el aviso). */
const CAMINOS_AHORA: Record<NivelCamino, string> = { tierra: 'Ya puedes construir caminos de tierra', piedra: 'Tus caminos ahora son de piedra', tren: 'Tus caminos ahora son vías de tren' };

function nombreCiudad(estado: Estado, id: string): string {
  return estado.ciudades[id]?.nombre ?? 'una ciudad';
}

function nombreRecurso(datos: Datos, id: string): string {
  return datos.recursos[id]?.nombre ?? id;
}

/**
 * Qué se vio para que apareciera una rama ("viste Costa"): el terreno o el recurso de la casilla
 * `lugar` que cumple su `apareceCon`. Vacío si no se puede saber.
 */
function porQueAparecio(datos: Datos, estado: Estado, ev: SoloLectura<Evento>, tecnologia: string): string {
  const cond = datos.tecnologias[tecnologia]?.apareceCon;
  const lugar = ev.lugar;
  if (cond === undefined || lugar === null) return '';
  const m = estado.mundos[lugar.mundo];
  const i = m === undefined ? null : indiceDeHex(m, lugar.hex);
  const c = i === null ? undefined : m?.casillas[i];
  if (c === undefined) return '';
  if (cond.tipo === 'terreno-visto') return `viste ${(datos.terrenos[c.terreno]?.nombre ?? c.terreno).toLowerCase()}`;
  return c.recurso !== null ? `viste ${nombreRecurso(datos, c.recurso).toLowerCase()}` : '';
}

/**
 * Aviso para un evento, o null si no hace falta avisar. `antes` es el estado previo a la acción
 * (sirve para nombrar lo que ya no existe, como una unidad destruida).
 */
export function textoEvento(datos: Datos, antes: Estado, despues: Estado, ev: SoloLectura<Evento>, yo: IdJugador): TextoAviso | null {
  const mio = ev.jugador === yo;
  switch (ev.tipo) {
    case 'ciudad-crecio':
      return mio ? { texto: `${nombreCiudad(despues, ev.ciudad)} creció: ${ev.poblacion} habitantes`, tono: 'bueno' } : null;
    case 'ciudad-subio-nivel':
      if (!mio) return null;
      return {
        texto: `${nombreCiudad(despues, ev.ciudad)} subió a nivel ${ev.nivel}${ev.puedeEspecializar ? '. Ya puede especializarse: tócala' : ''}`,
        tono: 'bueno',
      };
    case 'tecnologia-completada': {
      // La cumbre se anuncia a todos, con el nombre del pueblo (contrato, "Cumbre").
      if (datos.tecnologias[ev.tecnologia]?.esCumbre === true) {
        const quien = ev.jugador === null ? 'Un pueblo' : (despues.jugadores[ev.jugador]?.nombre ?? 'Un pueblo');
        return { texto: `${quien} completó su cumbre: ${nombreTecnologia(datos, ev.tecnologia)}`, tono: mio ? 'bueno' : 'info' };
      }
      if (!mio) return null;
      // Tecnología que sube el nivel de los caminos (etapa 4d): un solo aviso que lo dice.
      const nivelNuevo = datos.reglas.caminos.niveles.find((n) => n.tecnologia === ev.tecnologia);
      if (nivelNuevo !== undefined) return { texto: `Aprendiste ${nombreTecnologia(datos, ev.tecnologia)}. ${CAMINOS_AHORA[nivelNuevo.nivel]}`, tono: 'bueno' };
      return { texto: `Aprendiste ${nombreTecnologia(datos, ev.tecnologia)}. Toca la ciencia para elegir otra`, tono: 'bueno' };
    }
    case 'tecnologia-aparecida': {
      if (!mio) return null;
      const porque = porQueAparecio(datos, despues, ev, ev.tecnologia);
      const texto = `Apareció una rama nueva: ${nombreTecnologia(datos, ev.tecnologia)}${porque !== '' ? ` (${porque})` : ''}`;
      return ev.lugar !== null ? { texto: `${texto}. Toca para ver dónde`, tono: 'bueno', lugar: ev.lugar } : { texto, tono: 'bueno' };
    }
    case 'inspiracion': {
      if (!mio) return null;
      const texto = `Inspiración: ${nombreTecnologia(datos, ev.tecnologia)} cuesta ${porcentajeInspiracion(datos)} % menos gracias a ${nombreRecurso(datos, ev.recurso).toLowerCase()}`;
      return ev.lugar !== null ? { texto, tono: 'bueno', lugar: ev.lugar } : { texto, tono: 'bueno' };
    }
    case 'vestigio-encontrado':
      return mio ? { texto: `Vestigio: ${ev.premio}`, tono: 'bueno' } : null;
    case 'combate': {
      const p = ev.prevision;
      const propio = despues.unidades[ev.atacante]?.dueno === yo || antes.unidades[ev.atacante]?.dueno === yo;
      if (!propio) {
        // Etapa 5: un rival atacó una unidad o ciudad tuya.
        const o = p.objetivo;
        const dueno = o.clase === 'unidad' ? antes.unidades[o.unidad]?.dueno : antes.ciudades[o.ciudad]?.dueno;
        if (dueno !== yo) return null;
        const quien = nombreJugador(antes, antes.unidades[ev.atacante]?.dueno ?? null);
        const que = o.clase === 'unidad' ? `tu ${nombreUnidad(datos, antes.unidades[o.unidad]?.tipo ?? '').toLowerCase()}` : nombreCiudad(antes, o.ciudad);
        return { texto: `${quien} atacó ${que}: ${p.danoHecho} de daño`, tono: 'malo', ...(ev.lugar !== null ? { lugar: ev.lugar } : {}) };
      }
      const recibido = p.aDistancia ? '' : ` y recibiste ${p.danoRecibido}`;
      return { texto: `Hiciste ${p.danoHecho} de daño${recibido}`, tono: p.muereAtacante ? 'malo' : 'info' };
    }
    case 'unidad-destruida':
      if (ev.dueno === yo) return { texto: `Perdiste tu ${nombreUnidad(datos, ev.tipoUnidad).toLowerCase()}`, tono: 'malo' };
      // Etapa 5: "derrotaste" solo si fue en tu turno (si no, fue entre rivales).
      return antes.jugadorActivo === yo ? { texto: `Derrotaste a un ${nombreUnidad(datos, ev.tipoUnidad).toLowerCase()}`, tono: 'bueno' } : null;
    case 'unidad-subio-rango': {
      const u = despues.unidades[ev.unidad];
      if (u === undefined || u.dueno !== yo) return null;
      return { texto: `Tu ${nombreUnidad(datos, u.tipo).toLowerCase()} subió a rango ${ev.rango}`, tono: 'bueno' };
    }
    case 'ciudad-fundada':
      if (mio) return { texto: `Fundaste ${nombreCiudad(despues, ev.ciudad)}`, tono: 'bueno' };
      // Etapa 5: un rival fundó a la vista (solo llega aquí si eventoVisiblePara lo deja).
      return { texto: `${nombreJugador(despues, ev.jugador)} fundó ${nombreCiudad(despues, ev.ciudad)}`, tono: 'info' };
    case 'asentamiento-sumado':
      // Formato 5: se toma entrando con una unidad.
      return despues.ciudades[ev.ciudad]?.dueno === yo ? { texto: `Tomaste ${nombreCiudad(despues, ev.ciudad)}`, tono: 'bueno' } : null;
    case 'ciudad-conectada':
      return mio
        ? { texto: `${nombreCiudad(despues, ev.ciudad)} ya está unida a la capital: +${datos.reglas.caminos.oroPorCiudadConectada} de oro`, tono: 'bueno' }
        : null;
    case 'ciudad-desconectada':
      return mio ? { texto: `${nombreCiudad(despues, ev.ciudad)} perdió su camino a la capital`, tono: 'malo' } : null;
    case 'ciudad-capturada': {
      const nuevo = despues.ciudades[ev.ciudad]?.dueno ?? null;
      if (nuevo === yo) return { texto: `Capturaste ${nombreCiudad(despues, ev.ciudad)}`, tono: 'bueno' };
      if (ev.deJugador === yo) return { texto: `${nombreJugador(despues, nuevo)} te quitó ${nombreCiudad(despues, ev.ciudad)}`, tono: 'malo', ...(ev.lugar !== null ? { lugar: ev.lugar } : {}) };
      return { texto: `${nombreJugador(despues, nuevo)} tomó ${nombreCiudad(despues, ev.ciudad)} de ${nombreJugador(despues, ev.deJugador)}`, tono: 'info' };
    }
    case 'frontera-expandida':
      return mio ? { texto: `${nombreCiudad(despues, ev.ciudad)} amplió su frontera`, tono: 'info' } : null;
    case 'ciudad-especializada': {
      const esp = datos.especializaciones[ev.especializacion]?.nombre ?? ev.especializacion;
      return mio ? { texto: `${nombreCiudad(despues, ev.ciudad)} ahora es ${esp}`, tono: 'bueno' } : null;
    }
    case 'compra': {
      if (!mio) return null;
      const nombre =
        ev.que === 'unidad'
          ? nombreUnidad(datos, ev.id)
          : ev.que === 'edificio'
            ? (datos.edificios[ev.id]?.nombre ?? ev.id)
            : ev.que === 'mejora'
              ? (datos.mejoras[ev.id]?.nombre ?? ev.id)
              : 'una etapa';
      return { texto: `Compraste ${nombre} por ${ev.costo} de oro`, tono: 'info' };
    }
    case 'jugador-eliminado':
      return ev.eliminado === yo
        ? { texto: 'Tu pueblo se quedó sin ciudades ni unidades', tono: 'malo' }
        : { texto: `${nombreJugador(despues, ev.eliminado)} quedó fuera de la partida`, tono: 'info' };
    // --- Etapa 5: diplomacia y victorias (llegan solo si eventoVisiblePara los deja pasar) ---
    case 'guerra-avisada':
      if (ev.contra !== yo) return null;
      return { texto: `${nombreJugador(despues, ev.por)}${entreComillas(frase(datos, despues, ev.por, 'aviso', yo))}`, tono: 'malo', diplomacia: ev.por };
    case 'guerra-declarada':
      if (ev.por === yo) return { texto: `Declaraste la guerra a ${nombreJugador(despues, ev.contra)}`, tono: 'malo' };
      if (ev.contra === yo) {
        return { texto: `${nombreJugador(despues, ev.por)} te declaró la guerra${entreComillas(frase(datos, despues, ev.por, 'declara', yo))}`, tono: 'malo', diplomacia: ev.por };
      }
      return { texto: `${nombreJugador(despues, ev.por)} declaró la guerra a ${nombreJugador(despues, ev.contra)}`, tono: 'info' };
    case 'paz-propuesta':
      // La propuesta que te hacen la arma juego.ts (aviso con Aceptar / Rechazar).
      if (ev.por === yo) return { texto: `Propusiste la paz a ${nombreJugador(despues, ev.a)}. Responderá en su turno`, tono: 'info' };
      if (ev.a === yo) return { texto: `${nombreJugador(despues, ev.por)} te propone la paz${entreComillas(frase(datos, despues, ev.por, 'proponePaz', yo))}`, tono: 'bueno', diplomacia: ev.por };
      return null;
    case 'paz-firmada': {
      const [a = '', b = ''] = ev.entre; // SoloLectura lo ve como lista: "= ''" calma a tsc
      const otro = a === yo ? b : b === yo ? a : null;
      const tregua = datos.reglas.diplomacia.turnosTregua;
      if (otro === null) return { texto: `${nombreJugador(despues, a)} y ${nombreJugador(despues, b)} firmaron la paz`, tono: 'info' };
      // Si aceptó el rival (fue en su turno), habla su líder.
      const dijo = antes.jugadorActivo === otro ? entreComillas(frase(datos, despues, otro, claveAceptaPaz(datos, antes, otro, yo), yo)) : '';
      return { texto: `Paz con ${nombreJugador(despues, otro)}: ${tregua} turnos de tregua${dijo}`, tono: 'bueno', diplomacia: otro };
    }
    case 'paz-rechazada':
      if (ev.a === yo) {
        const dijo = ev.automatica ? '' : entreComillas(frase(datos, despues, ev.por, 'rechazaPaz', yo));
        return { texto: `${nombreJugador(despues, ev.por)} rechazó la paz${dijo}`, tono: 'malo', diplomacia: ev.por };
      }
      if (ev.por === yo && ev.automatica) return { texto: `No respondiste a ${nombreJugador(despues, ev.a)}: la paz quedó rechazada`, tono: 'info' };
      return null;
    case 'tregua-terminada': {
      const [a = '', b = ''] = ev.entre; // SoloLectura lo ve como lista: "= ''" calma a tsc
      const otro = a === yo ? b : b === yo ? a : null;
      if (otro !== null) return { texto: `Terminó la tregua con ${nombreJugador(despues, otro)}: vuelven a estar en paz`, tono: 'info' };
      return { texto: `Terminó la tregua entre ${nombreJugador(despues, a)} y ${nombreJugador(despues, b)}`, tono: 'info' };
    }
    case 'jugador-conocido': {
      if (ev.jugador !== yo) return null;
      const lider = liderDe(datos, despues, ev.otro);
      return {
        texto: `Conociste a ${nombreJugador(despues, ev.otro)} y a ${lider.nombre}${entreComillas(frase(datos, despues, ev.otro, 'saludo', yo))}`,
        tono: 'info',
        diplomacia: ev.otro,
      };
    }
    case 'cerca-de-ganar':
      if (ev.quien === yo) return { texto: `Estás cerca de ganar por ${NOMBRE_VIA[ev.via]} (${ev.progreso.detalle})`, tono: 'bueno' };
      return { texto: `${nombreJugador(despues, ev.quien)} está cerca de ganar por ${NOMBRE_VIA[ev.via]} (${ev.progreso.detalle})`, tono: 'malo' };
    case 'victoria': {
      // La primera victoria la anuncia juego.ts en grande; las siguientes son medallas.
      if (antes.final.estado === 'en-curso') return null;
      const v = ev.victoria;
      return { texto: `${v.jugador === yo ? 'Lograste' : `${nombreJugador(despues, v.jugador)} logró`} también la vía de ${NOMBRE_VIA[v.via]} (medalla)`, tono: v.jugador === yo ? 'bueno' : 'info' };
    }
    // Lo que ya se ve en pantalla o no le dice nada al jugador: sin aviso.
    case 'turno-iniciado':
    case 'ingresos':
    case 'unidad-movida':
    case 'camino-construido': // el camino ya se ve en el mapa y el oro baja arriba
    case 'partida-terminada':
      return null;
    default: {
      const sinCaso: never = ev; // si la unión Evento crece, tsc avisa aquí
      void sinCaso;
      return null;
    }
  }
}
