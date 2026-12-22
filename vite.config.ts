import { defineConfig } from 'vitest/config';

// Una sola configuración para Vite (sitio) y Vitest (pruebas).
export default defineConfig({
  // Rutas relativas: el build funciona en cualquier carpeta o subruta, sin servidor propio.
  base: './',
  build: {
    outDir: 'dist',
    // Three.js solo ya pesa ~500 kB minificado (~130 kB comprimido): el aviso por defecto no aporta.
    chunkSizeWarningLimit: 800,
    // Por defecto Vite 8 compila para Safari/iOS 16.4 o más nuevo: sirve para el iPad.
  },
  // Los cargadores de modelos se importan tarde (import dinámico); sin esto, en dev la primera
  // carga tras agregarlos daba 504 hasta recargar.
  optimizeDeps: {
    include: ['three/examples/jsm/loaders/GLTFLoader.js', 'three/examples/jsm/libs/meshopt_decoder.module.js'],
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Las pruebas se corren con `npm test` (pasa por scripts/vitest.mjs; ver ahí por qué).
  },
});
