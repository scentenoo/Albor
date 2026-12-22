// Hornea un modelo glTF (dato no confiable: solo se LEE como datos) a un .glb simple:
// una sola malla, sin esqueleto ni animaciones, color por vértice (factor del material ×
// COLOR_0 × textura en el UV), escala fija (alto pedido), pivote en la base centrada (y = 0).
// Uso: node hornear.mjs entrada.(glb|gltf) salida.glb alto [giroGrados]
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const [entrada, salida, altoTxt, giroTxt] = process.argv.slice(2);
const altoPedido = Number(altoTxt);
const giro = ((Number(giroTxt ?? 0) || 0) * Math.PI) / 180;

// --- leer glTF -------------------------------------------------------------------------
let json;
let buffers = [];
const dir = path.dirname(entrada);
if (entrada.endsWith('.glb')) {
  const b = readFileSync(entrada);
  const l = b.readUInt32LE(12);
  json = JSON.parse(b.subarray(20, 20 + l).toString('utf8'));
  const off = 20 + l;
  const lb = b.readUInt32LE(off);
  buffers[0] = b.subarray(off + 8, off + 8 + lb);
} else {
  json = JSON.parse(readFileSync(entrada, 'utf8'));
  buffers = json.buffers.map((bf) => {
    if (bf.uri.startsWith('data:') || bf.uri.includes('..') || bf.uri.includes('/') || bf.uri.includes('\\')) throw new Error('uri rara: ' + bf.uri);
    return readFileSync(path.join(dir, bf.uri));
  });
}

const COMPONENTES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function leerAccesor(i) {
  const a = json.accessors[i];
  const bv = json.bufferViews[a.bufferView];
  const buf = buffers[bv.buffer];
  const n = COMPONENTES[a.type];
  const tam = { 5126: 4, 5125: 4, 5123: 2, 5121: 1, 5122: 2, 5120: 1 }[a.componentType];
  const paso = bv.byteStride ?? n * tam;
  const base = (bv.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const out = [];
  for (let k = 0; k < a.count; k++) {
    const fila = [];
    for (let c = 0; c < n; c++) {
      const o = base + k * paso + c * tam;
      let v;
      switch (a.componentType) {
        case 5126: v = buf.readFloatLE(o); break;
        case 5125: v = buf.readUInt32LE(o); break;
        case 5123: v = buf.readUInt16LE(o); if (a.normalized) v /= 65535; break;
        case 5121: v = buf.readUInt8(o); if (a.normalized) v /= 255; break;
        case 5122: v = buf.readInt16LE(o); if (a.normalized) v = Math.max(-1, v / 32767); break;
        case 5120: v = buf.readInt8(o); if (a.normalized) v = Math.max(-1, v / 127); break;
      }
      fila.push(v);
    }
    out.push(fila);
  }
  return out;
}

// --- PNG mínimo (8 bits, RGB o RGBA, sin entrelazado) --------------------------------------
function leerPng(archivo) {
  const b = readFileSync(archivo);
  let p = 8;
  let ancho = 0, alto = 0, tipo = 0;
  const datos = [];
  while (p < b.length) {
    const l = b.readUInt32LE ? b.readUInt32BE(p) : 0;
    const t = b.subarray(p + 4, p + 8).toString('ascii');
    const c = b.subarray(p + 8, p + 8 + l);
    if (t === 'IHDR') {
      ancho = c.readUInt32BE(0); alto = c.readUInt32BE(4);
      if (c[8] !== 8 || c[12] !== 0) throw new Error('png no soportado');
      tipo = c[9];
    } else if (t === 'IDAT') datos.push(c);
    p += 12 + l;
  }
  const bpp = tipo === 6 ? 4 : tipo === 2 ? 3 : 0;
  if (bpp === 0) throw new Error('png tipo ' + tipo);
  const crudo = zlib.inflateSync(Buffer.concat(datos));
  const linea = ancho * bpp;
  const px = Buffer.alloc(linea * alto);
  for (let y = 0; y < alto; y++) {
    const f = crudo[y * (linea + 1)];
    for (let x = 0; x < linea; x++) {
      const raw = crudo[y * (linea + 1) + 1 + x];
      const a = x >= bpp ? px[y * linea + x - bpp] : 0;
      const up = y > 0 ? px[(y - 1) * linea + x] : 0;
      const ul = y > 0 && x >= bpp ? px[(y - 1) * linea + x - bpp] : 0;
      let v;
      if (f === 0) v = raw;
      else if (f === 1) v = raw + a;
      else if (f === 2) v = raw + up;
      else if (f === 3) v = raw + ((a + up) >> 1);
      else {
        const pa = Math.abs(up - ul), pb = Math.abs(a - ul), pc = Math.abs(a + up - 2 * ul);
        v = raw + (pa <= pb && pa <= pc ? a : pb <= pc ? up : ul);
      }
      px[y * linea + x] = v & 255;
    }
  }
  return { ancho, alto, bpp, px };
}
const srgbALineal = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const texturas = new Map();
function muestra(indiceTextura, u, v) {
  const tex = json.textures[indiceTextura];
  const img = json.images[tex.source];
  if (!texturas.has(img.uri)) {
    if (img.uri.includes('/') || img.uri.includes('\\') || img.uri.includes('..')) throw new Error('uri rara');
    texturas.set(img.uri, leerPng(path.join(dir, img.uri)));
  }
  const t = texturas.get(img.uri);
  const x = Math.min(t.ancho - 1, Math.max(0, Math.floor((u - Math.floor(u)) * t.ancho)));
  const y = Math.min(t.alto - 1, Math.max(0, Math.floor((v - Math.floor(v)) * t.alto)));
  const o = (y * t.ancho + x) * t.bpp;
  return [0, 1, 2].map((k) => srgbALineal(t.px[o + k] / 255));
}

// --- matrices (columna mayor, como glTF) ----------------------------------------------------
const mul = (a, b) => {
  const o = new Array(16).fill(0);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k];
  return o;
};
function trs(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale ?? [1, 1, 1];
  const [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}
const mundo = new Map();
function recorrer(i, padre) {
  const m = mul(padre, trs(json.nodes[i]));
  mundo.set(i, m);
  for (const h of json.nodes[i].children ?? []) recorrer(h, m);
}
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
for (const r of json.scenes[json.scene ?? 0].nodes) recorrer(r, ID);
const aplicar = (m, v, w = 1) => [0, 1, 2].map((i) => m[i] * v[0] + m[4 + i] * v[1] + m[8 + i] * v[2] + m[12 + i] * w);

// --- hornear ---------------------------------------------------------------------------------
const pos = [], nor = [], col = [], idx = [];
for (const [ni, m] of mundo) {
  const nodo = json.nodes[ni];
  if (nodo.mesh === undefined) continue;
  let matJ = null;
  if (nodo.skin !== undefined) {
    const skin = json.skins[nodo.skin];
    const ibm = skin.inverseBindMatrices !== undefined ? leerAccesor(skin.inverseBindMatrices) : skin.joints.map(() => ID);
    matJ = skin.joints.map((j, k) => mul(mundo.get(j), ibm[k]));
  }
  for (const prim of json.meshes[nodo.mesh].primitives) {
    if ((prim.mode ?? 4) !== 4) continue;
    const P = leerAccesor(prim.attributes.POSITION);
    const N = prim.attributes.NORMAL !== undefined ? leerAccesor(prim.attributes.NORMAL) : null;
    const C = prim.attributes.COLOR_0 !== undefined ? leerAccesor(prim.attributes.COLOR_0) : null;
    const UV = prim.attributes.TEXCOORD_0 !== undefined ? leerAccesor(prim.attributes.TEXCOORD_0) : null;
    const J = matJ && prim.attributes.JOINTS_0 !== undefined ? leerAccesor(prim.attributes.JOINTS_0) : null;
    const W = matJ && prim.attributes.WEIGHTS_0 !== undefined ? leerAccesor(prim.attributes.WEIGHTS_0) : null;
    const mat = json.materials?.[prim.material ?? -1];
    const factor = mat?.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1, 1];
    const texI = mat?.pbrMetallicRoughness?.baseColorTexture?.index;
    const base = pos.length;
    for (let k = 0; k < P.length; k++) {
      let M = m;
      if (J && W) {
        M = new Array(16).fill(0);
        for (let q = 0; q < 4; q++) {
          const w = W[k][q];
          if (w === 0) continue;
          const mj = matJ[J[k][q]];
          for (let e = 0; e < 16; e++) M[e] += w * mj[e];
        }
      }
      pos.push(aplicar(M, P[k]));
      const n = N ? aplicar(M, N[k], 0) : [0, 1, 0];
      const ln = Math.hypot(...n) || 1;
      nor.push(n.map((c) => c / ln));
      let c = [factor[0], factor[1], factor[2]];
      if (C) c = c.map((x, i) => x * C[k][i]);
      if (texI !== undefined && UV) {
        const t = muestra(texI, UV[k][0], UV[k][1]);
        c = c.map((x, i) => x * t[i]);
      }
      col.push(c);
    }
    const I = prim.indices !== undefined ? leerAccesor(prim.indices).map((f) => f[0]) : P.map((_, k) => k);
    for (const i of I) idx.push(base + i);
  }
}
if (pos.length === 0) throw new Error('sin malla');

// Giro (para que todos miren a +x) y escala + pivote.
const cg = Math.cos(giro), sg = Math.sin(giro);
const girar = (v) => [v[0] * cg + v[2] * sg, v[1], -v[0] * sg + v[2] * cg];
for (let k = 0; k < pos.length; k++) { pos[k] = girar(pos[k]); nor[k] = girar(nor[k]); }
const min = [0, 1, 2].map((i) => Math.min(...pos.map((p) => p[i])));
const max = [0, 1, 2].map((i) => Math.max(...pos.map((p) => p[i])));
const s = altoPedido / (max[1] - min[1]);
const cx = (min[0] + max[0]) / 2, cz = (min[2] + max[2]) / 2;
for (const p of pos) { p[0] = (p[0] - cx) * s; p[1] = (p[1] - min[1]) * s; p[2] = (p[2] - cz) * s; }

// --- escribir GLB ----------------------------------------------------------------------------
const nV = pos.length;
const bPos = Buffer.alloc(nV * 12), bNor = Buffer.alloc(nV * 12), bCol = Buffer.alloc(nV * 12), bIdx = Buffer.alloc(idx.length * 4);
for (let k = 0; k < nV; k++) for (let i = 0; i < 3; i++) {
  bPos.writeFloatLE(pos[k][i], k * 12 + i * 4);
  bNor.writeFloatLE(nor[k][i], k * 12 + i * 4);
  bCol.writeFloatLE(Math.min(1, Math.max(0, col[k][i])), k * 12 + i * 4);
}
idx.forEach((v, k) => bIdx.writeUInt32LE(v, k * 4));
// Sin normales: el material usa flatShading (calcula la normal de cada cara en la GPU).
const partes = [bPos, bCol, bIdx];
let off = 0;
const vistas = partes.map((p, i) => { const v = { buffer: 0, byteOffset: off, byteLength: p.length, ...(i < 2 ? { target: 34962 } : { target: 34963 }) }; off += p.length; return v; });
const pmin = [0, 1, 2].map((i) => Math.min(...pos.map((p) => p[i])));
const pmax = [0, 1, 2].map((i) => Math.max(...pos.map((p) => p[i])));
const salidaJson = {
  asset: { version: '2.0', generator: 'albor-hornear' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0, name: path.basename(salida, '.glb') }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0, COLOR_0: 1 }, indices: 2, material: 0 }] }],
  materials: [{ name: 'modelo', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 1 } }],
  accessors: [
    { bufferView: 0, componentType: 5126, count: nV, type: 'VEC3', min: pmin, max: pmax },
    { bufferView: 1, componentType: 5126, count: nV, type: 'VEC3' },
    { bufferView: 2, componentType: 5125, count: idx.length, type: 'SCALAR' },
  ],
  bufferViews: vistas,
  buffers: [{ byteLength: off }],
};
let js = Buffer.from(JSON.stringify(salidaJson));
js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
const bin = Buffer.concat(partes);
const cab = Buffer.alloc(12);
cab.write('glTF', 0); cab.writeUInt32LE(2, 4); cab.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
const c1 = Buffer.alloc(8); c1.writeUInt32LE(js.length, 0); c1.write('JSON', 4);
const c2 = Buffer.alloc(8); c2.writeUInt32LE(bin.length, 0); c2.write('BIN\0', 4);
writeFileSync(salida, Buffer.concat([cab, c1, js, c2, bin]));
console.log(`${path.basename(salida)}: ${nV} vértices, ${idx.length / 3} triángulos, ancho ${(pmax[0] - pmin[0]).toFixed(3)} fondo ${(pmax[2] - pmin[2]).toFixed(3)} alto ${pmax[1].toFixed(3)}`);
