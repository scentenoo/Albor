// Prueba de humo: confirma que Vitest corre y que el contrato (types.ts) se puede importar.
// `describe` agrupa pruebas (como una clase de unittest); `it` es una prueba; `expect` es el assert.
import { describe, expect, it } from 'vitest';
// `import type` solo trae tipos: desaparece al correr. Si `npx tsc --noEmit` pasa, el contrato compila.
import type { EstadoJuego } from '../src/engine/types.ts';

describe('humo', () => {
  it('Vitest corre', () => {
    expect(1 + 1).toBe(2);
  });

  it('el contrato EstadoJuego se puede usar como tipo', () => {
    // Una función con el tipo en su firma: tsc revisa que EstadoJuego exista y sea válido.
    const nada = (estado: EstadoJuego | null): boolean => estado === null;
    expect(nada(null)).toBe(true);
  });
});
