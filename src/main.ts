// Punto de entrada: elige el pueblo (o lo toma de ?pueblo=), crea la partida, dibuja el mapa y conecta
// los gestos con el controlador del juego.
// Etapa 6: sin parámetros de prueba, primero mira la partida guardada ("Seguir partida", src/ui/inicio.ts).
import './ui/estilos.css';
import { varianteNiebla } from './render/aspecto.ts';
import { crearEscena } from './render/escena.ts';
import { crearMapa } from './render/mapa3d.ts';
import { crearContadorFps } from './ui/fps.ts';
import { escucharGestos } from './ui/gestos.ts';
import { guardadoPermitido, leerPartidaGuardada } from './ui/guardado.ts';
import { mostrarInicio } from './ui/inicio.ts';
import { crearJuego } from './ui/juego.ts';
import { cargar, dificultadDeUrl, eleccionDeUrl, enviar, motor, nuevaPartida, partidaActual, puebloDeUrl, rivalesDeUrl, tamanoDeUrl, type Eleccion } from './ui/partida.ts';
import type { EstadoJuego, SoloLectura } from './engine/types.ts';
import type { PantallaElegirPueblo } from './ui/elegirPueblo.ts';

/** Con qué partida arranca el mapa: una nueva (lo elegido) o la guardada ("Seguir partida"). */
type Arranque = { tipo: 'nueva'; eleccion: Eleccion } | { tipo: 'cargada'; estado: SoloLectura<EstadoJuego>; aviso: string | null };

// Lo que no hace falta para el primer dibujo va en archivos aparte (import dinámico): la pantalla de
// elegir pueblo (solo sin ?pueblo=), la vitrina de arte (?vitrina=) y el demo (?demo=mitad). Así el
// JS principal pesa menos en el iPad.

function iniciar(): void {
  // querySelector<T>: le dice a TypeScript qué tipo de elemento esperamos (puede ser null).
  const canvas = document.querySelector<HTMLCanvasElement>('#mapa');
  const capa = document.querySelector<HTMLElement>('#capa');
  if (canvas === null || capa === null) throw new Error('Faltan #mapa o #capa en index.html');

  const params = new URLSearchParams(window.location.search);
  let elegir: PantallaElegirPueblo | null = null;
  // Lo que viene marcado en el segundo paso (tamaño, rivales y dificultad): de la dirección o lo último elegido.
  const tamanoInicial = tamanoDeUrl(params);
  let ultima: Omit<Eleccion, 'pueblo'> = { tamano: tamanoInicial, rivales: rivalesDeUrl(params, tamanoInicial), dificultad: dificultadDeUrl(params) };
  /** Muestra las 3 tarjetas y luego rivales y dificultad; llama a `alElegir` (también para "Nueva partida"). */
  const pedirPueblo = (alElegir: (eleccion: Eleccion) => void, extra: readonly Node[] = []): void => {
    const recordar = (e: Eleccion): void => {
      ultima = { tamano: e.tamano, rivales: e.rivales, dificultad: e.dificultad };
      alElegir(e);
    };
    if (elegir !== null) {
      elegir.mostrar(recordar, ultima, extra);
      return;
    }
    import('./ui/elegirPueblo.ts')
      .then((m) => {
        elegir ??= m.crearPantallaElegirPueblo(capa, motor.datos);
        elegir.mostrar(recordar, ultima, extra);
      })
      .catch(mostrarError);
  };

  const desdeUrl = puebloDeUrl(params);
  // try/catch también dentro del toque: un error al abrir el mapa se ve en pantalla.
  const arrancarSeguro = (inicio: Arranque): void => {
    arrancar(canvas, capa, params, inicio, pedirPueblo).catch((error: unknown) => {
      mostrarError(error);
      console.error(error);
    });
  };
  // ?pueblo= salta la pantalla: tamaño, rivales y dificultad salen de ?tamano=, ?rivales= y ?dificultad=.
  const nueva = (eleccion: Eleccion): void => arrancarSeguro({ tipo: 'nueva', eleccion });
  if (desdeUrl !== null) nueva(eleccionDeUrl(params, desdeUrl));
  else if (!guardadoPermitido(params)) pedirPueblo(nueva); // con ?semilla= y otros de prueba: sin leer el guardado
  else {
    mostrarInicio(capa, motor, leerPartidaGuardada(motor.datos), {
      seguir: (estado, aviso) => arrancarSeguro({ tipo: 'cargada', estado, aviso }),
      nueva: (extra) => pedirPueblo(nueva, extra),
    });
  }
}

/** Crea la partida con ese pueblo y arma mapa, UI y gestos (una sola vez por carga de página). */
async function arrancar(
  canvas: HTMLCanvasElement,
  capa: HTMLElement,
  params: URLSearchParams,
  inicio: Arranque,
  pedirPueblo: (alElegir: (eleccion: Eleccion) => void) => void,
): Promise<void> {
  // ?fps=1: contador con el dibujo normal del juego (arrastre y reposo por separado, ver ui/fps.ts).
  // ?fps=max: además dibuja todos los cuadros aunque nada cambie (mide cuánto aguanta el iPad).
  const medirFps = params.get('fps') === '1' || params.get('fps') === 'max';
  const fpsContinuo = params.get('fps') === 'max';

  if (inicio.tipo === 'nueva') nuevaPartida(params, inicio.eleccion);
  else cargar(inicio.estado);
  // ?demo=ciudad (para capturas y pruebas a ojo): el colono funda la capital al empezar.
  // Es una acción normal mandada al motor, igual que tocar "Fundar".
  if (params.get('demo') === 'ciudad') fundarConColono();
  // ?demo=mitad: juega sola ~24 turnos con acciones legales (mitad de partida, para medir fps).
  if (params.get('demo') === 'mitad') (await import('./ui/demoMitad.ts')).jugarHastaMitad();
  // ?demo=final: igual, pero hasta que termina la partida (capturas de la crónica final).
  if (params.get('demo') === 'final') (await import('./ui/demoMitad.ts')).jugarHastaFinal();
  // ?vitrina=unidades|base|barcos|ciudad|caminos|niveles|mejoras|ejercito: copia de muestra SOLO para mirar el
  // arte (no se juega).
  const modVitrina = params.has('vitrina') ? await import('./ui/vitrina.ts') : null;
  const vitrina = modVitrina?.vitrinaDeUrl(params) ?? null;
  const estado = modVitrina !== null && vitrina !== null ? modVitrina.armarVitrina(partidaActual(), motor.datos, vitrina) : partidaActual();

  // Parámetros para comparar en el iPad: ?dpr=1|1.5|2 fija el pixel ratio, ?aa=1|0 el suavizado,
  // ?niebla=1|2|3 el estilo de la niebla.
  const dpr = Number(params.get('dpr'));
  const pixelRatioFijo = dpr === 1 || dpr === 1.5 || dpr === 2 ? dpr : null;
  const aa = params.get('aa');
  const esc = crearEscena(canvas, {
    continuo: fpsContinuo,
    pixelRatioFijo,
    suavizado: aa === '1' ? true : aa === '0' ? false : null,
    // ?sombras=0: sin sombras reales del sol (quedan las manchas bajo las piezas), para comparar fps.
    sombras: params.get('sombras') !== '0',
  });
  const mapa = crearMapa(esc, estado, motor.datos, {
    niebla: varianteNiebla(params.get('niebla')),
    // ?revelar=1: dibuja todo el mapa como visible (solo para revisar el arte y medir; no cambia el estado).
    revelar: params.get('revelar') === '1',
    // ?olas=0 apaga el oleaje (y con él el redibujo continuo del agua).
    olas: params.get('olas') !== '0',
  });
  esc.camara.configurar(mapa.limites(), mapa.centroInicio());
  const vista = params.get('vista');
  if (vista === 'mapa' || vista === 'cerca' || vista === 'media' || vista === 'lejos') {
    // ?vista=mapa: el mapa entero a la vista (el caso más caro, para medir fps).
    // ?vista=cerca: lo más cerca posible del inicio (primer plano para capturas).
    // ?vista=media: unas 5 casillas alrededor del inicio (recursos y fauna de cerca).
    // ?vista=lejos: el doble de lejos que al empezar (un jugador mirando su región).
    const { ancho, alto } = esc.tamano();
    const factor = { mapa: 0.01, media: 1.6, cerca: 2, lejos: 0.5 }[vista];
    esc.camara.acercar(ancho / 2, alto / 2, factor, ancho, alto);
  }

  // En la vitrina no hay juego: solo se mira (arrastrar y pellizcar siguen moviendo la cámara).
  // El guardado se apaga con parámetros de prueba (?pueblo, ?semilla, ?demo…) y en la vitrina (no hay juego).
  const juego =
    vitrina === null
      ? crearJuego(capa, esc, mapa, params, pedirPueblo, {
          guardar: guardadoPermitido(params),
          cargada: inicio.tipo === 'cargada' ? { aviso: inicio.aviso } : null,
        })
      : null;

  const fps = medirFps ? crearContadorFps(capa, fpsContinuo) : null;
  const pixelRatioInicial = esc.renderer.getPixelRatio();
  esc.alDibujar = (soloAnimacion) => {
    if (fps !== null) {
      const info = esc.renderer.info.render; // se reinicia sola en cada render()
      // Para scripts/capturas.mjs: lo que costó el último cuadro, legible desde Playwright.
      canvas.dataset['llamadas'] = String(info.calls);
      canvas.dataset['triangulos'] = String(info.triangles);
      fps.cuadro({
        llamadas: info.calls,
        triangulos: info.triangles,
        pixelRatio: esc.renderer.getPixelRatio(),
        bajoPixelRatio: esc.renderer.getPixelRatio() < pixelRatioInicial,
        soloAnimacion,
        suavizado: esc.renderer.getContext().getContextAttributes()?.antialias === true,
      });
    }
    juego?.despuesDeDibujar(); // la tarjeta y los letreros siguen a su casilla aunque la cámara se mueva
  };

  escucharGestos(canvas, {
    arrastrar: (x0, y0, x1, y1) => {
      const { ancho, alto } = esc.tamano();
      esc.camara.arrastrar(x0, y0, x1, y1, ancho, alto);
    },
    acercar: (x, y, factor) => {
      const { ancho, alto } = esc.tamano();
      esc.camara.acercar(x, y, factor, ancho, alto);
    },
    tocar: (x, y) => juego?.tocar(x, y),
  });
}

/** ?demo=ciudad: funda con la primera unidad que puede fundar (si el motor no acepta, sigue igual). */
function fundarConColono(): void {
  const e = partidaActual();
  const unidad = Object.values(e.unidades).find(
    (u) => u.dueno === e.jugadorActivo && motor.datos.unidades[u.tipo]?.puedeFundar === true,
  );
  if (unidad !== undefined) enviar({ tipo: 'fundar-ciudad', jugador: e.jugadorActivo, unidad: unidad.id });
}

/** En el iPad no hay consola a mano: el error se muestra en pantalla. */
function mostrarError(error: unknown): void {
  const aviso = document.createElement('div');
  aviso.className = 'aviso-error';
  aviso.textContent = `No pude abrir el mapa: ${error instanceof Error ? error.message : String(error)}`;
  document.body.append(aviso);
}

try {
  iniciar();
} catch (error) {
  mostrarError(error);
  throw error;
}
