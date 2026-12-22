// Imprime en la consola el mapa que genera el motor con una semilla.
// Uso (PowerShell):  npm run mapa -- --semilla 42 --tamano mediano
// Node 26 corre este .ts directo: quita los tipos al cargar (por eso los imports llevan ".ts").
import { datos } from '../src/data/index.ts';
import { crearMotor } from '../src/engine/motor.ts';
import { indiceDeHex } from '../src/engine/hex.ts';
import type { ConfigPartida, TamanoMapa } from '../src/engine/types.ts';

// --- Argumentos: process.argv ≈ sys.argv (los dos primeros son node y el script) ---
function leerArgumentos(argv: readonly string[]): { semilla: number; tamano: TamanoMapa } {
  let semilla = 42;
  let tamano: TamanoMapa = 'pequeno';
  for (let i = 0; i < argv.length; i++) {
    const clave = argv[i];
    const valor = argv[i + 1];
    if (clave === '--semilla') {
      const n = Number(valor);
      if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) throw new Error(`--semilla debe ser un entero de 0 a 4294967295 (llegó "${valor}").`);
      semilla = n;
      i++;
    } else if (clave === '--tamano') {
      if (valor !== 'pequeno' && valor !== 'mediano') throw new Error(`--tamano debe ser pequeno o mediano (llegó "${valor}").`);
      tamano = valor;
      i++;
    } else {
      throw new Error(`Argumento desconocido: ${clave}. Uso: npm run mapa -- --semilla 42 --tamano pequeno`);
    }
  }
  return { semilla, tamano };
}

/** Quita tildes: "Océano" → "Oceano" (para elegir letras). */
function sinTildes(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Una letra distinta por terreno: la primera libre de su nombre; minúscula si es agua. */
function letrasDeTerrenos(): Record<string, string> {
  const usadas = new Set<string>();
  const letras: Record<string, string> = {};
  for (const id of Object.keys(datos.terrenos).sort()) {
    const t = datos.terrenos[id]!;
    const candidatas = (sinTildes(t.nombre) + id + 'XYZWQ').replace(/[^a-z]/gi, '');
    for (const c of candidatas) {
      const letra = t.esAgua ? c.toLowerCase() : c.toUpperCase();
      if (!usadas.has(letra)) {
        usadas.add(letra);
        letras[id] = letra;
        break;
      }
    }
  }
  return letras;
}

const { semilla, tamano } = leerArgumentos(process.argv.slice(2));
const motor = crearMotor(datos);
const rivales = datos.reglasPorTamano[tamano].rivales;
const pueblos = Object.keys(datos.pueblos).sort();
const config: ConfigPartida = {
  semilla,
  tamano,
  jugadores: Array.from({ length: 1 + rivales }, (_, k) => ({ pueblo: pueblos[k % pueblos.length]!, esHumano: k === 0, personalidad: null })),
  dificultad: 'facil',
  victoriasActivas: ['dominio', 'ciencia', 'puntuacion'],
  seguirTrasVictoria: true,
};
const estado = motor.crearPartida(config);
const mundo = estado.mundos['origen']!;
const letras = letrasDeTerrenos();

// Marca de inicio por índice de casilla: el número del jugador (j0 → 0).
const inicios = new Map<number, string>();
for (const id of estado.ordenJugadores) {
  const j = estado.jugadores[id]!;
  inicios.set(indiceDeHex(mundo, j.inicio.hex)!, id.slice(1));
}

// Cada casilla son 3 caracteres + 1 espacio: letra, marca (inicio/asentamiento/vestigio/recurso), río.
// Las filas impares (r impar) se corren 2 caracteres: media casilla, así se ve el panal.
const lineas: string[] = [];
for (let fila = 0; fila < mundo.alto; fila++) {
  let linea = fila % 2 === 1 ? '  ' : '';
  for (let col = 0; col < mundo.ancho; col++) {
    const i = fila * mundo.ancho + col;
    const c = mundo.casillas[i]!;
    const marca = inicios.get(i) ?? (c.asentamiento ? '#' : c.vestigio ? '?' : c.recurso ? '+' : ' ');
    linea += (letras[c.terreno] ?? '?') + marca + (c.rio ? '~' : ' ') + ' ';
  }
  lineas.push(linea.trimEnd());
}

const cuenta: Record<string, number> = {};
for (const c of mundo.casillas) cuenta[c.terreno] = (cuenta[c.terreno] ?? 0) + 1;
const recursos: Record<string, number> = {};
for (const c of mundo.casillas) if (c.recurso) recursos[c.recurso] = (recursos[c.recurso] ?? 0) + 1;

console.log(`Albor · mapa ${tamano} ${mundo.ancho}×${mundo.alto} · semilla ${semilla} · datos ${estado.versionDatos}`);
console.log('');
for (const l of lineas) console.log(l);
console.log('');
console.log('Leyenda (casilla = letra + marca + río):');
for (const id of Object.keys(letras).sort((a, b) => letras[a]!.localeCompare(letras[b]!))) {
  console.log(`  ${letras[id]}  ${datos.terrenos[id]!.nombre} (${cuenta[id] ?? 0})`);
}
console.log('  0-9 inicio del jugador · # asentamiento libre · ? vestigio · + recurso · ~ río');
console.log('');
console.log('Inicios:');
for (const id of estado.ordenJugadores) {
  const j = estado.jugadores[id]!;
  console.log(`  ${id} ${j.nombre} (${j.color}) en q=${j.inicio.hex.q} r=${j.inicio.hex.r}`);
}
const asentamientos = mundo.casillas.filter((c) => c.asentamiento).map((c) => `${c.asentamiento!.id} ${c.asentamiento!.nombre}`);
console.log(`Asentamientos: ${asentamientos.join(', ')}`);
console.log(`Vestigios: ${mundo.casillas.filter((c) => c.vestigio).map((c) => c.vestigio!.tipo).join(', ')}`);
console.log(`Ríos: ${mundo.casillas.filter((c) => c.rio).length} casillas`);
console.log(`Recursos: ${Object.keys(recursos).sort().map((r) => `${r} ${recursos[r]}`).join(', ') || 'ninguno'}`);
