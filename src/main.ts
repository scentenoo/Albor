// Punto de entrada: crea la partida, dibuja el mapa y conecta los gestos con la tarjeta.
import './ui/estilos.css';
import { Vector3 } from 'three';
import { varianteNiebla } from './render/aspecto.ts';
import { crearEscena } from './render/escena.ts';
import { jugadorPantalla } from './render/jugadorPantalla.ts';
import { crearMapa } from './render/mapa3d.ts';
import { crearContadorFps } from './ui/fps.ts';
import { escucharGestos } from './ui/gestos.ts';
import { motor, nuevaPartida, partidaActual } from './ui/partida.ts';
import { crearTarjeta } from './ui/tarjeta.ts';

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
  esc.camara.configurar(mapa.limites, mapa.centroInicio);
  if (params.get('vista') === 'mapa') {
    // ?vista=mapa: empieza con el mapa entero a la vista (el caso más caro, para medir fps).
    const { ancho, alto } = esc.tamano();
    esc.camara.acercar(ancho / 2, alto / 2, 0.01, ancho, alto);
  }

  // Semilla visible y discreta: sirve para repetir el mismo mapa con ?semilla=N.
  const marca = document.querySelector<HTMLElement>('#marca');
  if (marca !== null) marca.textContent = `Albor · semilla ${estado.semilla}`;

  let seleccion: number | null = null;
  const tarjeta = crearTarjeta(capa, motor.datos, () => {
    seleccion = null;
    mapa.seleccionar(null);
  });

  // Después de cada dibujo: la tarjeta sigue a su casilla aunque la cámara se mueva.
  const punto = new Vector3();
  const fps = medirFps ? crearContadorFps(capa) : null;
  function colocarTarjeta(): void {
    if (seleccion === null || !tarjeta.abierta()) return;
    punto.copy(mapa.puntoSobre(seleccion)).project(esc.camara.camara); // a coordenadas -1..1
    const { ancho, alto } = esc.tamano();
    tarjeta.colocar(((punto.x + 1) / 2) * ancho, ((1 - punto.y) / 2) * alto);
  }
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
    colocarTarjeta();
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
    tocar: (x, y) => {
      const actual = partidaActual();
      const indice = mapa.casillaEn(x, y);
      const mundo = actual.mundos[mapa.mundo];
      const yo = jugadorPantalla(actual);
      const niebla = indice === null ? 0 : (mundo?.niebla[yo.id]?.[indice] ?? 0);
      const casilla = indice === null ? undefined : mundo?.casillas[indice];
      // Niebla 0 o fuera del mapa: no se abre nada (y se cierra lo que hubiera).
      if (indice === null || casilla === undefined || niebla === 0) {
        tarjeta.cerrar();
        return;
      }
      seleccion = indice;
      mapa.seleccionar(indice);
      tarjeta.mostrar(casilla, niebla);
      colocarTarjeta(); // ya, para que no aparezca un instante en el lugar anterior
    },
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
