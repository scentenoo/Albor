// Escribe public/assets/assets.json con todos los .glb de public/assets/glb y las anclas
// (crudo/*.anclas.json) que dejó hornear.mjs. Uso: node lista.mjs (desde scripts/arte).
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
const glb = '../../public/assets/glb';
const modelos = {};
const anclas = {};
for (const f of readdirSync(glb).filter((n) => n.endsWith('.glb')).sort()) {
  const id = f.slice(0, -4);
  modelos[id] = `glb/${f}`;
  const a = `crudo/${id}.anclas.json`;
  if (existsSync(a)) anclas[id] = JSON.parse(readFileSync(a, 'utf8'));
}
const salida = {
  version: 2,
  comentario: 'id del modelo -> archivo (relativo a esta carpeta). Lo lee src/render/modelos.ts. Generado por scripts/arte/lista.mjs.',
  modelos,
  anclas,
};
writeFileSync('../../public/assets/assets.json', JSON.stringify(salida, null, 2) + '\n');
console.log(`assets.json: ${Object.keys(modelos).length} modelos, ${Object.keys(anclas).length} con anclas`);
