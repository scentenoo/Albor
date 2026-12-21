// Punto de entrada: elige el pueblo (o lo toma de ?pueblo=), crea la partida, dibuja el mapa y conecta
// los gestos con el controlador del juego.
import './ui/estilos.css';
import { varianteNiebla } from './render/aspecto.ts';
import { crearEscena } from './render/escena.ts';
import { crearMapa } from './render/mapa3d.ts';
import { crearPantallaElegirPueblo } from './ui/elegirPueblo.ts';
import { crearContadorFps } from './ui/fps.ts';
import { escucharGestos } from './ui/gestos.ts';
import { crearJuego } from './ui/juego.ts';
import { motor, nuevaPartida, partidaActual, puebloDeUrl } from './ui/partida.ts';
import type { IdPueblo } from './engine/types.ts';

function iniciar(): void {
  // querySelector<T>: le dice a TypeScript qué tipo de elemento esperamos (puede ser null).
  const canvas = document.querySelector<HTMLCanvasElement>('#mapa');
  const capa = document.querySelector<HTMLElement>('#capa');
  if (canvas === null || capa === null) throw new Error('Faltan #mapa o #capa en index.html');

  const params = new URLSearchParams(window.location.search);
  const elegir = crearPantallaElegirPueblo(capa, motor.datos);
  /** Muestra las 3 tarjetas y llama a `alElegir` con el pueblo tocado (también para "Nueva partida"). */
  const pedirPueblo = (alElegir: (pueblo: IdPueblo) => void): void => elegir.mostrar(alElegir);

  const desdeUrl = puebloDeUrl(params);
  // try/catch también dentro del toque: un error al abrir el mapa se ve en pantalla.
  const arrancarSeguro = (pueblo: IdPueblo): void => {
    try {
      arrancar(canvas, capa, params, pueblo, pedirPueblo);
    } catch (error) {
      mostrarError(error);
      throw error;
    }
  };
  if (desdeUrl !== null) arrancarSeguro(desdeUrl);
  else pedirPueblo(arrancarSeguro);
}

/** Crea la partida con ese pueblo y arma mapa, UI y gestos (una sola vez por carga de página). */
function arrancar(
  canvas: HTMLCanvasElement,
  capa: HTMLElement,
  params: URLSearchParams,
  pueblo: IdPueblo,
  pedirPueblo: (alElegir: (pueblo: IdPueblo) => void) => void,
): void {
  const medirFps = params.get('fps') === '1';

  nuevaPartida(params, pueblo);
  const estado = partidaActual();

  // Parámetros para comparar en el iPad: ?dpr=1|1.5|2 fija el pixel ratio, ?aa=1|0 el suavizado,
  // ?niebla=1|2|3 el estilo de la niebla.
  const dpr = Number(params.get('dpr'));
  const pixelRatioFijo = dpr === 1 || dpr === 1.5 || dpr === 2 ? dpr : null;
  const aa = params.get('aa');
  const esc = crearEscena(canvas, {
    continuo: medirFps,
    pixelRatioFijo,
    suavizado: aa === '1' ? true : aa === '0' ? false : null,
  });
  const mapa = crearMapa(esc, estado, motor.datos, { niebla: varianteNiebla(params.get('niebla')) });
  esc.camara.configurar(mapa.limites(), mapa.centroInicio());
  if (params.get('vista') === 'mapa') {
    // ?vista=mapa: empieza con el mapa entero a la vista (el caso más caro, para medir fps).
    const { ancho, alto } = esc.tamano();
    esc.camara.acercar(ancho / 2, alto / 2, 0.01, ancho, alto);
  }

  const juego = crearJuego(capa, esc, mapa, params, pedirPueblo);

  const fps = medirFps ? crearContadorFps(capa) : null;
  esc.alDibujar = () => {
    if (fps !== null) {
      const info = esc.renderer.info.render; // se reinicia sola en cada render()
      fps.cuadro({
        llamadas: info.calls,
        triangulos: info.triangles,
        pixelRatio: esc.renderer.getPixelRatio(),
        suavizado: esc.renderer.getContext().getContextAttributes()?.antialias === true,
      });
    }
    juego.despuesDeDibujar(); // la tarjeta y los letreros siguen a su casilla aunque la cámara se mueva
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
    tocar: (x, y) => juego.tocar(x, y),
  });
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
