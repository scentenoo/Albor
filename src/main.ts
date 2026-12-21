// Punto de entrada: crea la partida, dibuja el mapa y conecta los gestos con el controlador del juego.
import './ui/estilos.css';
import { varianteNiebla } from './render/aspecto.ts';
import { crearEscena } from './render/escena.ts';
import { crearMapa } from './render/mapa3d.ts';
import { crearContadorFps } from './ui/fps.ts';
import { escucharGestos } from './ui/gestos.ts';
import { crearJuego } from './ui/juego.ts';
import { motor, nuevaPartida, partidaActual } from './ui/partida.ts';

function iniciar(): void {
  // querySelector<T>: le dice a TypeScript qué tipo de elemento esperamos (puede ser null).
  const canvas = document.querySelector<HTMLCanvasElement>('#mapa');
  const capa = document.querySelector<HTMLElement>('#capa');
  if (canvas === null || capa === null) throw new Error('Faltan #mapa o #capa en index.html');

  const params = new URLSearchParams(window.location.search);
  const medirFps = params.get('fps') === '1';

  nuevaPartida(params);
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

  const juego = crearJuego(capa, esc, mapa, params);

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

try {
  iniciar();
} catch (error) {
  // En el iPad no hay consola a mano: el error se muestra en pantalla.
  const aviso = document.createElement('div');
  aviso.className = 'aviso-error';
  aviso.textContent = `No pude abrir el mapa: ${error instanceof Error ? error.message : String(error)}`;
  document.body.append(aviso);
  throw error;
}
