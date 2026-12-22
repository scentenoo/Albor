// La pantalla del árbol de investigación pesa (árbol radial, 61 íconos SVG): se carga aparte, con
// import dinámico, para que el JS del primer dibujo sea más chico. Se pide sola en segundo plano
// poco después de arrancar; si el jugador toca la ciencia antes, se abre apenas llega.
// (Un import dinámico es como importar dentro de una función en Python: el módulo llega después.)
import type { FuenteInvestigacion, PantallaInvestigacion } from './investigacion.ts';

/** Espera antes de pedir el módulo en segundo plano (el mapa ya se dibujó). */
const PRECARGA_MS = 1500;

export function crearPantallaInvestigacionPerezosa(capa: HTMLElement, fuente: FuenteInvestigacion): PantallaInvestigacion {
  let real: PantallaInvestigacion | null = null;
  let pedida = false;
  let abrirAlLlegar = false;
  const cargar = (): void => {
    if (pedida) return;
    pedida = true;
    void import('./investigacion.ts')
      .then((m) => {
        real = m.crearPantallaInvestigacion(capa, fuente);
        if (abrirAlLlegar) real.abrir();
      })
      .catch((e: unknown) => {
        // Sin red (p. ej. app sin conexión y archivo borrado): se puede volver a intentar al tocar.
        pedida = false;
        console.warn('[investigación] no pude cargar la pantalla:', e);
      });
  };
  setTimeout(cargar, PRECARGA_MS);
  return {
    abrir: () => {
      if (real !== null) real.abrir();
      else {
        abrirAlLlegar = true;
        cargar();
      }
    },
    cerrar: () => {
      abrirAlLlegar = false;
      real?.cerrar();
    },
    abierta: () => real?.abierta() ?? false,
    refrescar: () => real?.refrescar(),
  };
}
