// Textos en español para los avisos: qué pasó, dicho corto.
// Solo se avisa lo importante y lo que le concierne al jugador de la pantalla.
import type { DatosJuego, EstadoJuego, Evento, IdJugador, SoloLectura } from '../engine/types.ts';

type Datos = SoloLectura<DatosJuego>;
type Estado = SoloLectura<EstadoJuego>;

export type TonoAviso = 'info' | 'bueno' | 'malo';

export interface TextoAviso {
  texto: string;
  tono: TonoAviso;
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
    case 'tecnologia-completada':
      return mio ? { texto: `Aprendiste ${nombreTecnologia(datos, ev.tecnologia)}. Toca la ciencia para elegir otra`, tono: 'bueno' } : null;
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
      return despues.ciudades[ev.ciudad]?.dueno === yo
        ? { texto: `${nombreCiudad(despues, ev.ciudad)} se unió a tu pueblo`, tono: 'bueno' }
        : null;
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
    case 'tecnologia-aparecida':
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
