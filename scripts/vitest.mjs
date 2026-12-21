// Arranca Vitest desde la carpeta del proyecto con la letra de unidad en MAYÚSCULA.
//
// Por qué: en Windows, si la terminal está en "c:\dev\albor" (c minúscula), Vitest 5 carga
// su propio módulo dos veces (rutas "c:/..." y "C:/...") y TODAS las pruebas fallan con
// "Cannot read properties of undefined (reading 'config')". Desde "C:\dev\albor" no pasa.
// En Mac/Linux (y en Render) no cambia nada.
//
// Uso (lo llaman los scripts de package.json): node scripts/vitest.mjs run
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

let raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (/^[a-z]:/.test(raiz)) raiz = raiz[0].toUpperCase() + raiz.slice(1);

const cli = path.join(raiz, 'node_modules', 'vitest', 'vitest.mjs');
const r = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], { cwd: raiz, stdio: 'inherit' });
process.exit(r.status ?? 1);
