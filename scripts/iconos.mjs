// Genera los íconos PNG de Albor sin dependencias: dibuja píxel a píxel y comprime con zlib de Node.
// Uso (PowerShell):  npm run iconos   → escribe public/iconos/*.png
// Motivo original: una casilla hexagonal de maqueta (tierra + pasto + un arbolito) frente a un sol
// que asoma al amanecer ("albor").
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const carpeta = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'iconos');

// ---------- Colores (r, g, b) ----------
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const CIELO_ARRIBA = hex(0x2a1d17);
const CIELO_ABAJO = hex(0xc8683a);
const SOL = hex(0xffc864);
const PASTO = hex(0x9bbf5a);
const TIERRA_CLARA = hex(0xa06a45);
const TIERRA_MEDIA = hex(0x8a5a3b);
const TIERRA_OSCURA = hex(0x6b432b);
const COPA = hex(0x4f7a3a);
const TRONCO = hex(0x5a3a26);

// ---------- Geometría en coordenadas 0..1 (y crece hacia abajo) ----------
function dentroPoligono(x, y, pts) {
  // Regla par-impar: cuenta cuántos lados cruza un rayo horizontal.
  let dentro = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}

// Casilla vista en perspectiva: hexágono de lado plano aplastado en vertical + caras laterales.
const CX = 0.5, CY = 0.6, RX = 0.36, RY = 0.18, ALTO = 0.14;
const vert = [0, 1, 2, 3, 4, 5].map((k) => {
  const a = (Math.PI / 3) * k;
  return [CX + RX * Math.cos(a), CY + RY * Math.sin(a)];
});
const bajar = ([x, y]) => [x, y + ALTO];
const caraTapa = vert;
// Vértices 0..3 son los de abajo (sin(a) >= 0): forman las tres caras visibles.
const caras = [
  { pts: [vert[0], vert[1], bajar(vert[1]), bajar(vert[0])], color: TIERRA_OSCURA },
  { pts: [vert[1], vert[2], bajar(vert[2]), bajar(vert[1])], color: TIERRA_MEDIA },
  { pts: [vert[2], vert[3], bajar(vert[3]), bajar(vert[2])], color: TIERRA_CLARA },
];
const copa = [[0.42, 0.33], [0.5, 0.6], [0.34, 0.6]].map(([x, y]) => [x, y - 0.03]);
const tronco = [[0.405, 0.56], [0.435, 0.56], [0.435, 0.62], [0.405, 0.62]];

function colorEn(x, y) {
  // Capas de atrás hacia adelante; la última que cubre el punto gana.
  const t = Math.min(1, Math.max(0, y / 0.75));
  let c = CIELO_ARRIBA.map((v, i) => v + (CIELO_ABAJO[i] - v) * t);
  if ((x - 0.62) ** 2 + (y - 0.5) ** 2 < 0.2 ** 2) c = SOL;
  for (const cara of caras) if (dentroPoligono(x, y, cara.pts)) c = cara.color;
  if (dentroPoligono(x, y, caraTapa)) c = PASTO;
  if (dentroPoligono(x, y, tronco)) c = TRONCO;
  if (dentroPoligono(x, y, copa)) c = COPA;
  return c;
}

// escala < 1 encoge el dibujo hacia el centro (para la zona segura de los íconos "maskable").
function dibujar(lado, escala = 1) {
  const SUB = 4; // 4×4 muestras por píxel = bordes suaves (antialias)
  const datos = Buffer.alloc(lado * (lado * 3 + 1));
  for (let py = 0; py < lado; py++) {
    const fila = py * (lado * 3 + 1);
    datos[fila] = 0; // filtro PNG "ninguno" al inicio de cada fila
    for (let px = 0; px < lado; px++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < SUB; sy++) {
        for (let sx = 0; sx < SUB; sx++) {
          const u = (px + (sx + 0.5) / SUB) / lado;
          const v = (py + (sy + 0.5) / SUB) / lado;
          const [cr, cg, cb] = colorEn(0.5 + (u - 0.5) / escala, 0.5 + (v - 0.5) / escala);
          r += cr; g += cg; b += cb;
        }
      }
      const n = SUB * SUB;
      const o = fila + 1 + px * 3;
      datos[o] = Math.round(r / n);
      datos[o + 1] = Math.round(g / n);
      datos[o + 2] = Math.round(b / n);
    }
  }
  return datos;
}

// ---------- Escritura PNG (formato: firma + bloques IHDR, IDAT, IEND con CRC32) ----------
const TABLA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = TABLA_CRC[(c ^ byte) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function bloque(tipo, contenido) {
  const largo = Buffer.alloc(4);
  largo.writeUInt32BE(contenido.length);
  const tipoYDatos = Buffer.concat([Buffer.from(tipo, 'ascii'), contenido]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(tipoYDatos));
  return Buffer.concat([largo, tipoYDatos, crc]);
}
function png(lado, escala) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(lado, 0);
  ihdr.writeUInt32BE(lado, 4);
  ihdr[8] = 8; // bits por canal
  ihdr[9] = 2; // color RGB (sin transparencia: iOS pone negro donde hay transparente)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloque('IHDR', ihdr),
    bloque('IDAT', deflateSync(dibujar(lado, escala), { level: 9 })),
    bloque('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(carpeta, { recursive: true });
const salidas = [
  ['apple-touch-icon.png', 180, 1],
  ['icono-192.png', 192, 1],
  ['icono-512.png', 512, 1],
  ['icono-512-maskable.png', 512, 0.8], // Android recorta hasta un círculo del 80 %
];
for (const [nombre, lado, escala] of salidas) {
  writeFileSync(join(carpeta, nombre), png(lado, escala));
  console.log(`escribí public/iconos/${nombre} (${lado}×${lado})`);
}
