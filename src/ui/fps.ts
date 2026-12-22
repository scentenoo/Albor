// Contador de cuadros por segundo, discreto, solo con ?fps=1 (o ?fps=max) en la dirección.
//
// Cómo leerlo (el juego NO dibuja siempre: solo cuando algo cambia, y el agua a 30 fps):
//   "arrastre 58 fps · peor 22 ms"  → lo que importa: los cuadros del último arrastre o pellizco
//                                     (se actualiza mientras el dedo se mueve y queda fijo al soltar).
//   "reposo 30 (olas)"              → sin tocar nada, el oleaje se dibuja a propósito a ~30 fps.
//                                     Que diga 30 aquí NO es lentitud.
//   "reposo quieto"                 → nada se mueve (?olas=0): no se dibuja.
//   "dpr 1.5 (bajó)"                → el pixel ratio automático bajó porque un arrastre no llegó a 55 fps.
// ?fps=max dibuja TODOS los cuadros aunque nada cambie ("continuo N fps"): mide cuánto aguanta.

/** Lo que el contador lee del renderer después de cada dibujo. */
export interface MedidaCuadro {
  /** Llamadas de dibujo (draw calls) del último cuadro. */
  llamadas: number;
  triangulos: number;
  /** Pixel ratio que se está usando (puede bajar solo si el iPad no llega a 60 fps). */
  pixelRatio: number;
  /** Si el pixel ratio automático ya bajó en esta partida. */
  bajoPixelRatio: boolean;
  /** Si el contexto de WebGL tiene suavizado de bordes (MSAA). */
  suavizado: boolean;
  /** Cuadro del oleaje (nada más cambió) o cuadro por cámara, selección o estado. */
  soloAnimacion: boolean;
}

export interface ContadorFps {
  /** Llamar una vez por cada cuadro dibujado. */
  cuadro(medida: MedidaCuadro): void;
}

/** Entre dos cuadros de un mismo arrastre no pasa más que esto (si pasa, empezó otro). */
const PAUSA_MAX_MS = 120;
/** Un arrastre se informa desde estos cuadros (un toque suelto dibuja 1 o 2 y no dice nada). */
const CUADROS_MIN = 10;

export function crearContadorFps(raiz: HTMLElement, continuo: boolean): ContadorFps {
  const caja = document.createElement('div');
  caja.className = 'fps';
  caja.textContent = '— fps';
  raiz.append(caja);

  // --- arrastre: tramo de cuadros "de cambio" seguidos ---
  let tramoDesde = 0; // momento del primer cuadro del tramo (ms, como time.perf_counter()*1000)
  let tramoUltimo = -Infinity;
  let tramoCuadros = 0;
  let tramoPeor = 0;
  let textoArrastre = 'arrastre —';
  // --- reposo: cuadros del oleaje en ventanas de 1 s ---
  let reposoDesde = performance.now();
  let reposoCuadros = 0;
  let ultimoReposo = -Infinity;
  let textoReposo = 'reposo —';
  // --- continuo (?fps=max): todos los cuadros, como antes ---
  let contDesde = performance.now();
  let contCuadros = 0;
  let contPeor = 0;
  let contAnterior = contDesde;
  let textoContinuo = 'continuo —';
  let ultimaEscritura = 0;
  let medidaFinal: MedidaCuadro | null = null;

  function escribir(m: MedidaCuadro, ahora: number): void {
    // Si hace rato que no llega ni un cuadro del oleaje, el mapa está quieto (no se dibuja).
    if (!continuo && ahora - ultimoReposo > 1500 && ahora - tramoUltimo > 1500) textoReposo = 'reposo quieto';
    const miles = (m.triangulos / 1000).toFixed(1);
    const medida = continuo ? textoContinuo : `${textoArrastre} | ${textoReposo}`;
    caja.textContent =
      `${medida} | ${m.llamadas} llamadas · ${miles} mil triáng. · ` +
      `dpr ${m.pixelRatio}${m.bajoPixelRatio ? ' (bajó)' : ''} · aa ${m.suavizado ? 'sí' : 'no'}`;
    ultimaEscritura = ahora;
  }

  // Sin cuadros nuevos (mapa quieto) el texto igual se pone al día cada segundo.
  window.setInterval(() => {
    if (medidaFinal !== null && performance.now() - ultimaEscritura > 1000) escribir(medidaFinal, performance.now());
  }, 1000);

  return {
    cuadro(m) {
      const ahora = performance.now();
      medidaFinal = m;
      if (continuo) {
        contPeor = Math.max(contPeor, ahora - contAnterior);
        contAnterior = ahora;
        contCuadros++;
        if (ahora - contDesde >= 1000) {
          textoContinuo = `continuo ${((contCuadros * 1000) / (ahora - contDesde)).toFixed(0)} fps · peor ${contPeor.toFixed(0)} ms`;
          contCuadros = 0;
          contPeor = 0;
          contDesde = ahora;
          escribir(m, ahora);
        }
        return;
      }
      if (m.soloAnimacion) {
        ultimoReposo = ahora;
        reposoCuadros++;
        if (ahora - reposoDesde >= 1000) {
          textoReposo = `reposo ${((reposoCuadros * 1000) / (ahora - reposoDesde)).toFixed(0)} (olas)`;
          reposoCuadros = 0;
          reposoDesde = ahora;
          escribir(m, ahora);
        }
        return;
      }
      // Cuadro de cambio: ¿sigue el mismo arrastre o empieza otro?
      if (ahora - tramoUltimo > PAUSA_MAX_MS) {
        tramoDesde = ahora;
        tramoCuadros = 0;
        tramoPeor = 0;
      } else {
        tramoPeor = Math.max(tramoPeor, ahora - tramoUltimo);
      }
      tramoUltimo = ahora;
      tramoCuadros++;
      // El reposo vuelve a contar desde cero cuando el dedo se suelta.
      reposoCuadros = 0;
      reposoDesde = ahora;
      if (tramoCuadros >= CUADROS_MIN && ahora - tramoDesde > 0) {
        const fps = ((tramoCuadros - 1) * 1000) / (ahora - tramoDesde);
        textoArrastre = `arrastre ${fps.toFixed(0)} fps · peor ${tramoPeor.toFixed(0)} ms`;
        if (ahora - ultimaEscritura >= 400) escribir(m, ahora);
      } else if (ahora - ultimaEscritura >= 1000) escribir(m, ahora);
    },
  };
}
