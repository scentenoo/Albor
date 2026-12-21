// Punto de entrada: carga los estilos y arranca la escena 3D sobre el canvas.
import './ui/estilos.css';
import { iniciarEscenaDemo } from './render/escenaDemo.ts';

// querySelector<HTMLCanvasElement>: le dice a TypeScript qué tipo de elemento esperamos (puede ser null).
const canvas = document.querySelector<HTMLCanvasElement>('#mapa');
if (canvas === null) {
  throw new Error('No encontré el <canvas id="mapa"> en index.html');
}
iniciarEscenaDemo(canvas);
