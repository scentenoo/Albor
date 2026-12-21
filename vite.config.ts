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
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Caché en disco de módulos transformados (nueva en Vitest 5): sospechosa de la falla
    // intermitente "Cannot read properties of undefined (reading 'config')". Si vuelve a
    // aparecer con esto apagado, la causa es otra (ver bitácora).
    fsModuleCache: false,
  },
});
