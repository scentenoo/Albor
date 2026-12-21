// Contador de cuadros por segundo, discreto, solo con ?fps=1 en la dirección.
// Con ?fps=1 la escena dibuja todos los cuadros (no solo al cambiar algo), así el número mide de verdad.
// Además muestra lo que cuesta cada cuadro: llamadas de dibujo, triángulos y el pixel ratio en uso.

/** Lo que el contador lee del renderer después de cada dibujo. */
export interface MedidaCuadro {
  /** Llamadas de dibujo (draw calls) del último cuadro. */
  llamadas: number;
  triangulos: number;
  /** Pixel ratio que se está usando (puede bajar solo si el iPad no llega a 60 fps). */
  pixelRatio: number;
  /** Si el contexto de WebGL tiene suavizado de bordes (MSAA). */
  suavizado: boolean;
}

export interface ContadorFps {
  /** Llamar una vez por cada cuadro dibujado. */
  cuadro(medida: MedidaCuadro): void;
}

export function crearContadorFps(raiz: HTMLElement): ContadorFps {
  const caja = document.createElement('div');
  caja.className = 'fps';
  caja.textContent = '— fps';
  raiz.append(caja);

  let cuadros = 0;
  let desde = performance.now(); // milisegundos con decimales, como time.perf_counter()*1000
  let peor = 0; // el cuadro más lento del último segundo (los tirones se notan más que el promedio)
  let anterior = desde;

  return {
    cuadro(medida) {
      const ahora = performance.now();
      peor = Math.max(peor, ahora - anterior);
      anterior = ahora;
      cuadros++;
      if (ahora - desde >= 1000) {
        const fps = (cuadros * 1000) / (ahora - desde);
        const miles = (medida.triangulos / 1000).toFixed(1);
        caja.textContent =
          `${fps.toFixed(0)} fps · peor ${peor.toFixed(0)} ms · ` +
          `${medida.llamadas} llamadas · ${miles} mil triáng. · dpr ${medida.pixelRatio} · aa ${medida.suavizado ? 'sí' : 'no'}`;
        cuadros = 0;
        peor = 0;
        desde = ahora;
      }
    },
  };
}
