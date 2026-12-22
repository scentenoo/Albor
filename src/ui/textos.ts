// Textos en español para los avisos: qué pasó, dicho corto.
// Solo se avisa lo importante y lo que le concierne al jugador de la pantalla.
import { indiceDeHex } from '../engine/hex.ts';
import { porcentajeInspiracion } from '../engine/investigacion.ts';
import type { DatosJuego, EstadoJuego, Evento, IdJugador, Lugar, SoloLectura } from '../engine/types.ts';

type Datos = SoloLectura<DatosJuego>;
type Estado = SoloLectura<EstadoJuego>;

export type TonoAviso = 'info' | 'bueno' | 'malo';

export interface TextoAviso {
  texto: string;
  tono: TonoAviso;
  /** Si está, tocar el aviso centra la cámara ahí (p. ej. donde apareció una rama nueva). */
  lugar?: SoloLectura<Lugar>;
}

export function nombreUnidad(datos: Datos, tipo: string): string {
  return datos.unidades[tipo]?.nombre ?? tipo;
}

export function nombreTecnologia(datos: Datos, id: string): string {
  return datos.tecnologias[id]?.nombre ?? id;
}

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
      return mio ? { texto: `Aprendiste ${nombreTecnologia(datos, ev.tecnologia)}. Toca la ciencia para elegir otra`, tono: 'bueno' } : null;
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
      if (!propio) return null;
      const recibido = p.aDistancia ? '' : ` y recibiste ${p.danoRecibido}`;
      return { texto: `Hiciste ${p.danoHecho} de daño${recibido}`, tono: p.muereAtacante ? 'malo' : 'info' };
    }
    case 'unidad-destruida':
      return ev.dueno === yo
        ? { texto: `Perdiste tu ${nombreUnidad(datos, ev.tipoUnidad).toLowerCase()}`, tono: 'malo' }
        : { texto: `Derrotaste a un ${nombreUnidad(datos, ev.tipoUnidad).toLowerCase()}`, tono: 'bueno' };
    case 'unidad-subio-rango': {
      const u = despues.unidades[ev.unidad];
      if (u === undefined || u.dueno !== yo) return null;
      return { texto: `Tu ${nombreUnidad(datos, u.tipo).toLowerCase()} subió a rango ${ev.rango}`, tono: 'bueno' };
    }
    case 'ciudad-fundada':
      return mio ? { texto: `Fundaste ${nombreCiudad(despues, ev.ciudad)}`, tono: 'bueno' } : null;
    case 'asentamiento-sumado':
      // Formato 5: se toma entrando con una unidad.
      return despues.ciudades[ev.ciudad]?.dueno === yo ? { texto: `Tomaste ${nombreCiudad(despues, ev.ciudad)}`, tono: 'bueno' } : null;
    case 'ciudad-conectada':
      return mio
        ? { texto: `${nombreCiudad(despues, ev.ciudad)} ya está unida a la capital: +${datos.reglas.caminos.oroPorCiudadConectada} de oro`, tono: 'bueno' }
        : null;
    case 'ciudad-desconectada':
      return mio ? { texto: `${nombreCiudad(despues, ev.ciudad)} perdió su camino a la capital`, tono: 'malo' } : null;
    case 'ciudad-capturada':
      return despues.ciudades[ev.ciudad]?.dueno === yo
        ? { texto: `Capturaste ${nombreCiudad(despues, ev.ciudad)}`, tono: 'bueno' }
        : { texto: `Perdiste ${nombreCiudad(despues, ev.ciudad)}`, tono: 'malo' };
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
      return ev.eliminado === yo ? { texto: 'Tu pueblo se quedó sin ciudades ni unidades', tono: 'malo' } : null;
    // Lo que ya se ve en pantalla o no le dice nada al jugador: sin aviso.
    case 'turno-iniciado':
    case 'ingresos':
    case 'unidad-movida':
    case 'camino-construido': // el camino ya se ve en el mapa y el oro baja arriba
    case 'guerra-declarada':
    case 'paz-propuesta':
    case 'paz-firmada':
    case 'paz-rechazada':
    case 'victoria':
    case 'partida-terminada':
      return null;
    default: {
      const sinCaso: never = ev; // si la unión Evento crece, tsc avisa aquí
      void sinCaso;
      return null;
    }
  }
}
