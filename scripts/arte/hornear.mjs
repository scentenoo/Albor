// Hornea un modelo glTF (dato no confiable: solo se LEE como datos) a un .glb simple:
// una sola malla, sin esqueleto ni animaciones, color por vértice (factor del material ×
// COLOR_0 × textura en el UV), escala fija (alto pedido), pivote en la base centrada (y = 0).
//
// Uso: node hornear.mjs entrada.(glb|gltf) salida.glb alto [giroGrados] [opciones]
// Opciones (todas opcionales; se pueden repetir las que llevan lista):
//   --pose=Anim[@seg]       pose fija tomada de esa animación (por defecto, la de reposo del archivo)
//   --con=a,b               de las mallas SIN esqueleto (armas, escudos) solo deja estas
//   --sin=a,b               quita estas mallas (p. ej. el casco o la capa)
//   --mascara=c,f;c,f       celdas del atlas 8×4 (columna, fila) que llevan el color del jugador:
//                           esos vértices quedan grises y con alfa 1 en COLOR_0 (el juego los tiñe)
//   --en=nodo:archivo       pega las mallas de otro glTF en ese nodo (accesorio)
//   --palo=nodo:largo:radio:color[:corrimiento[:punta[:eje]]]  asta de código a lo largo de un eje del
//                           nodo (x, -x, y, -y, z, -z; por defecto y). Radio grande y largo chico = disco
//   --arco=nodo:radio:color[:ejeLargo[:ejeCurva]]  arco de código (por defecto y, z)
//   --caja=nodo:dx,dy,dz:ax,ay,az:color[:m]   caja de código cerca del nodo (ejes del modelo; m = máscara)
//   --agrandar=malla:factor agranda esa malla sin esqueleto desde su origen (armas más legibles)
//   --en=nodo:archivo:factor  igual que --en, agrandando el accesorio
//   --centro=nodo           centra x/z en ese nodo (p. ej. hips) en vez de en la caja
//   --ancla=nombre:nodo     guarda dónde quedó ese nodo (salida.anclas.json, unidades finales)
//   --solo-y=min            descarta triángulos que quedan por debajo de esa altura final (para cortar bases)
// Medidas de --palo/--arco/--caja en unidades FINALES (ya escaladas al alto pedido).
// "color" es hex sin # (p. ej. 6b4a2f).
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const posicionales = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const opciones = process.argv.slice(2).filter((a) => a.startsWith('--'));
const [entrada, salida, altoTxt, giroTxt] = posicionales;
const altoPedido = Number(altoTxt);
const giro = ((Number(giroTxt ?? 0) || 0) * Math.PI) / 180;
/** Todas las apariciones de --nombre=valor (como action='append' de argparse). */
const opcion = (nombre) => opciones.filter((o) => o.startsWith(`--${nombre}=`)).map((o) => o.slice(nombre.length + 3));
const lista = (nombre) => opcion(nombre).flatMap((v) => v.split(',')).filter(Boolean);

const CON = new Set(lista('con'));
const SIN = new Set(lista('sin'));
const AGRANDAR = new Map(opcion('agrandar').map((v) => { const [n, f] = v.split(':'); return [n, Number(f)]; }));
const CELDAS = new Set(opcion('mascara').flatMap((v) => v.split(';')).filter(Boolean));
const [poseNombre, poseSegTxt] = (opcion('pose')[0] ?? '').split('@');

// --- leer glTF -------------------------------------------------------------------------
const uriSegura = (uri) => {
  if (uri.startsWith('data:') || uri.includes('..') || uri.includes('/') || uri.includes('\\')) throw new Error('uri rara: ' + uri);
  return uri;
};
function cargar(archivo) {
  const dir = path.dirname(archivo);
  let json;
  let buffers = [];
  if (archivo.endsWith('.glb')) {
    const b = readFileSync(archivo);
    const l = b.readUInt32LE(12);
    json = JSON.parse(b.subarray(20, 20 + l).toString('utf8'));
    const off = 20 + l;
    const lb = b.readUInt32LE(off);
    buffers[0] = b.subarray(off + 8, off + 8 + lb);
  } else {
    json = JSON.parse(readFileSync(archivo, 'utf8'));
    buffers = json.buffers.map((bf) => readFileSync(path.join(dir, uriSegura(bf.uri))));
  }
  return { json, buffers, dir, texturas: new Map() };
}

const COMPONENTES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function leerAccesor(ctx, i) {
  const { json, buffers } = ctx;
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
function leerPng(b) {
  let p = 8;
  let ancho = 0, alto = 0, tipo = 0;
  const datos = [];
  while (p < b.length) {
    const l = b.readUInt32BE(p);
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
function muestra(ctx, indiceTextura, u, v) {
  const { json, dir, texturas } = ctx;
  const tex = json.textures[indiceTextura];
  const img = json.images[tex.source];
  const clave = img.uri ?? 'vista' + img.bufferView;
  if (!texturas.has(clave)) {
    let bytes;
    if (img.uri !== undefined) bytes = readFileSync(path.join(dir, uriSegura(img.uri)));
    else {
      // Imagen dentro del .glb (bufferView): se copia ese trozo del buffer binario.
      const bv = json.bufferViews[img.bufferView];
      bytes = ctx.buffers[bv.buffer].subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
    }
    texturas.set(clave, leerPng(bytes));
  }
  const t = texturas.get(clave);
  const x = Math.min(t.ancho - 1, Math.max(0, Math.floor((u - Math.floor(u)) * t.ancho)));
  const y = Math.min(t.alto - 1, Math.max(0, Math.floor((v - Math.floor(v)) * t.alto)));
  const o = (y * t.ancho + x) * t.bpp;
  return [0, 1, 2].map((k) => srgbALineal(t.px[o + k] / 255));
}
/** ¿El UV cae en una celda marcada con --mascara? (atlas de KayKit: 8 columnas × 4 filas). */
/** Los accesorios de KayKit ("_color") pintan con el rojo del atlas del caballero: esas celdas. */
const CELDAS_ACCESORIO = new Set(['0,1', '2,2']);
const enMascara = (celdas, u, v) => celdas.size > 0 && celdas.has(`${Math.floor((u - Math.floor(u)) * 8)},${Math.floor((v - Math.floor(v)) * 4)}`);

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
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const aplicar = (m, v, w = 1) => [0, 1, 2].map((i) => m[i] * v[0] + m[4 + i] * v[1] + m[8 + i] * v[2] + m[12 + i] * w);

/** Pose: toma el valor de cada canal de la animación en `seg` (el fotograma clave anterior más cercano). */
function aplicarPose(ctx, nombre, seg) {
  const anim = (ctx.json.animations ?? []).find((a) => a.name === nombre);
  if (anim === undefined) throw new Error(`no existe la animación ${nombre}`);
  for (const canal of anim.channels) {
    const s = anim.samplers[canal.sampler];
    const tiempos = leerAccesor(ctx, s.input).map((f) => f[0]);
    let k = 0;
    while (k + 1 < tiempos.length && tiempos[k + 1] <= seg) k++;
    const valores = leerAccesor(ctx, s.output);
    // CUBICSPLINE guarda [tangente, valor, tangente] por fotograma.
    const v = s.interpolation === 'CUBICSPLINE' ? valores[k * 3 + 1] : valores[k];
    const nodo = ctx.json.nodes[canal.target.node];
    if (canal.target.path === 'rotation') nodo.rotation = v;
    else if (canal.target.path === 'translation') nodo.translation = v;
    else if (canal.target.path === 'scale') nodo.scale = v;
  }
}

function mundoDe(ctx, raiz = ID) {
  const mundo = new Map();
  const recorrer = (i, padre) => {
    const m = mul(padre, trs(ctx.json.nodes[i]));
    mundo.set(i, m);
    for (const h of ctx.json.nodes[i].children ?? []) recorrer(h, m);
  };
  for (const r of ctx.json.scenes[ctx.json.scene ?? 0].nodes) recorrer(r, raiz);
  return mundo;
}

// --- hornear ---------------------------------------------------------------------------------
// Triángulos sueltos (sin índice): cada uno con 3 posiciones, un color por vértice y su máscara.
const pos = [], col = [], msk = [];

/** Agrega las mallas de un glTF. `raiz` = matriz donde se pega (accesorio) o identidad. */
function agregarMallas(ctx, mundo, filtrar, factorTodo = 1, origenTodo = null, celdas = CELDAS) {
  const { json } = ctx;
  for (const [ni, m] of mundo) {
    const nodo = json.nodes[ni];
    if (nodo.mesh === undefined) continue;
    if (filtrar && !filtrar(nodo)) continue;
    let matJ = null;
    if (nodo.skin !== undefined) {
      const skin = json.skins[nodo.skin];
      const ibm = skin.inverseBindMatrices !== undefined ? leerAccesor(ctx, skin.inverseBindMatrices) : skin.joints.map(() => ID);
      matJ = skin.joints.map((j, k) => mul(mundo.get(j), ibm[k]));
    }
    for (const prim of json.meshes[nodo.mesh].primitives) {
      if ((prim.mode ?? 4) !== 4) continue;
      const P = leerAccesor(ctx, prim.attributes.POSITION);
      const C = prim.attributes.COLOR_0 !== undefined ? leerAccesor(ctx, prim.attributes.COLOR_0) : null;
      const UV = prim.attributes.TEXCOORD_0 !== undefined ? leerAccesor(ctx, prim.attributes.TEXCOORD_0) : null;
      const J = matJ && prim.attributes.JOINTS_0 !== undefined ? leerAccesor(ctx, prim.attributes.JOINTS_0) : null;
      const W = matJ && prim.attributes.WEIGHTS_0 !== undefined ? leerAccesor(ctx, prim.attributes.WEIGHTS_0) : null;
      const mat = json.materials?.[prim.material ?? -1];
      const factor = mat?.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1, 1];
      const texI = mat?.pbrMetallicRoughness?.baseColorTexture?.index;
      const vp = [], vc = [], vm = [];
      // Agrandar desde el origen del nodo (o desde donde se pegó el accesorio).
      const f = matJ ? 1 : (AGRANDAR.get(nodo.name) ?? 1) * factorTodo;
      const o = origenTodo ?? [m[12], m[13], m[14]];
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
        const q = aplicar(M, P[k]);
        vp.push(f === 1 ? q : q.map((x, i) => o[i] + (x - o[i]) * f));
        let c = [factor[0], factor[1], factor[2]];
        if (C) c = c.map((x, i) => x * C[k][i]);
        let mascara = 0;
        if (texI !== undefined && UV) {
          const t = muestra(ctx, texI, UV[k][0], UV[k][1]);
          c = c.map((x, i) => x * t[i]);
          if (enMascara(celdas, UV[k][0], UV[k][1])) {
            // Gris con el brillo del original: el juego lo multiplica por el color del jugador.
            const g = Math.min(1, Math.max(0.3, Math.max(...c) * 1.25));
            c = [g, g, g];
            mascara = 1;
          }
        }
        vc.push(c);
        vm.push(mascara);
      }
      const I = prim.indices !== undefined ? leerAccesor(ctx, prim.indices).map((f) => f[0]) : P.map((_, k) => k);
      for (const i of I) { pos.push(vp[i]); col.push(vc[i]); msk.push(vm[i]); }
    }
  }
}

const principal = cargar(entrada);
if (poseNombre) aplicarPose(principal, poseNombre, Number(poseSegTxt ?? 0) || 0);
const mundo = mundoDe(principal);
const nodoPorNombre = (nombre) => {
  const i = principal.json.nodes.findIndex((n) => n.name === nombre);
  if (i < 0) throw new Error(`no existe el nodo ${nombre}`);
  return mundo.get(i);
};
agregarMallas(principal, mundo, (nodo) => {
  if (SIN.has(nodo.name)) return false;
  if (nodo.skin !== undefined) return true;
  return CON.size === 0 || CON.has(nodo.name);
});
for (const v of opcion('en')) {
  const [nodo, archivo, factor] = v.split(':');
  const ctx = cargar(path.resolve(path.dirname(entrada), archivo));
  const m = nodoPorNombre(nodo);
  agregarMallas(ctx, mundoDe(ctx, m), undefined, Number(factor ?? 1) || 1, [m[12], m[13], m[14]], CELDAS.size > 0 ? CELDAS_ACCESORIO : CELDAS);
}
if (pos.length === 0) throw new Error('sin malla');

// Giro (para que todos miren a +z) y escala + pivote, calculados con la malla del modelo.
const cg = Math.cos(giro), sg = Math.sin(giro);
const girar = (v) => [v[0] * cg + v[2] * sg, v[1], -v[0] * sg + v[2] * cg];
const min0 = [0, 1, 2].map((i) => Math.min(...pos.map((p) => girar(p)[i])));
const max0 = [0, 1, 2].map((i) => Math.max(...pos.map((p) => girar(p)[i])));
const s = altoPedido / (max0[1] - min0[1]);
const centro = opcion('centro')[0];
const pc = centro !== undefined ? girar((() => { const m = nodoPorNombre(centro); return [m[12], m[13], m[14]]; })()) : null;
const cx = pc ? pc[0] : (min0[0] + max0[0]) / 2, cz = pc ? pc[2] : (min0[2] + max0[2]) / 2;
/** Punto del glTF → punto final (girado, escalado, con la base en y = 0). */
const final = (p) => { const g = girar(p); return [(g[0] - cx) * s, (g[1] - min0[1]) * s, (g[2] - cz) * s]; };
for (let k = 0; k < pos.length; k++) pos[k] = final(pos[k]);

// --- piezas de código pegadas a nodos ---------------------------------------------------------
const hexALineal = (h) => [0, 2, 4].map((i) => srgbALineal(parseInt(h.slice(i, i + 2), 16) / 255));
/** Ejes del nodo en el espacio final (sin escala): origen y vectores x, y, z unitarios. */
function marcoNodo(nombre) {
  const m = nodoPorNombre(nombre);
  const o = final([m[12], m[13], m[14]]);
  const eje = (c) => {
    const v = girar([m[c * 4], m[c * 4 + 1], m[c * 4 + 2]]);
    const l = Math.hypot(...v) || 1;
    return v.map((x) => x / l);
  };
  return { o, x: eje(0), y: eje(1), z: eje(2) };
}
/** Eje del marco por nombre ('-x' = x al revés). */
const ejeDe = (f, nombre = 'y') => { const v = f[nombre.replace('-', '')]; return nombre.startsWith('-') ? v.map((x) => -x) : v; };
/** Dos ejes perpendiculares a `e` (para la sección de un prisma). */
function perpendiculares(e) {
  const a = Math.abs(e[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const x = [e[1] * a[2] - e[2] * a[1], e[2] * a[0] - e[0] * a[2], e[0] * a[1] - e[1] * a[0]];
  const l = Math.hypot(...x);
  const ex = x.map((c) => c / l);
  return [ex, [e[1] * ex[2] - e[2] * ex[1], e[2] * ex[0] - e[0] * ex[2], e[0] * ex[1] - e[1] * ex[0]]];
}
/** Triángulos de un prisma (radio abajo r0, arriba r1) de `lados` caras a lo largo de `eje`. */
function prisma(o, ex, ey, ez, r0, r1, alto, lados, color, mascara = 0, desfase = 0) {
  const p = (a, r, h) => [0, 1, 2].map((i) => o[i] + ey[i] * h + (ex[i] * Math.cos(a + desfase) + ez[i] * Math.sin(a + desfase)) * r);
  const c = hexALineal(color);
  const tri = (a, b, d) => { pos.push(a, b, d); col.push(c, c, c); msk.push(mascara, mascara, mascara); };
  for (let k = 0; k < lados; k++) {
    const a0 = (k / lados) * Math.PI * 2, a1 = ((k + 1) / lados) * Math.PI * 2;
    const b0 = p(a0, r0, 0), b1 = p(a1, r0, 0), t0 = p(a0, r1, alto), t1 = p(a1, r1, alto);
    tri(b0, t1, b1); tri(b0, t0, t1);
    if (r1 > 0) tri(p(0, 0, alto), t1, t0);
    if (r0 > 0) tri(p(0, 0, 0), b0, b1);
  }
}
for (const v of opcion('palo')) {
  const [nodo, largo, radio, color, corrido, punta, eje] = v.split(':');
  const f = marcoNodo(nodo);
  const L = Number(largo), r = Number(radio), d = Number(corrido ?? 0) || 0;
  const ey = ejeDe(f, eje || 'y');
  const [ex, ez] = perpendiculares(ey);
  const o = [0, 1, 2].map((i) => f.o[i] + ey[i] * (d - L / 2));
  prisma(o, ex, ey, ez, r, r, L, r > 0.05 ? 10 : 5, color);
  if (punta) prisma([0, 1, 2].map((i) => o[i] + ey[i] * L), ex, ey, ez, r * 2.6, 0, r * 7, 4, punta);
}
for (const v of opcion('arco')) {
  const [nodo, radioTxt, color, ejeLargo, ejeCurva] = v.split(':');
  const f0 = marcoNodo(nodo);
  const ly = ejeDe(f0, ejeLargo || 'y'), lz = ejeDe(f0, ejeCurva || 'z');
  const f = { o: f0.o, y: ly, z: lz, x: [ly[1] * lz[2] - ly[2] * lz[1], ly[2] * lz[0] - ly[0] * lz[2], ly[0] * lz[1] - ly[1] * lz[0]] };
  const R = Number(radioTxt);
  // Media circunferencia en el plano Y-Z del nodo, hecha de 8 tramos.
  for (let k = 0; k < 8; k++) {
    const a0 = -Math.PI / 2 + (k / 8) * Math.PI, a1 = -Math.PI / 2 + ((k + 1) / 8) * Math.PI;
    const p0 = [0, 1, 2].map((i) => f.o[i] + f.y[i] * Math.sin(a0) * R - f.z[i] * Math.cos(a0) * R * 0.45);
    const p1 = [0, 1, 2].map((i) => f.o[i] + f.y[i] * Math.sin(a1) * R - f.z[i] * Math.cos(a1) * R * 0.45);
    const dir = p1.map((x, i) => x - p0[i]);
    const l = Math.hypot(...dir);
    const ey = dir.map((x) => x / l);
    const [ex, ez] = perpendiculares(ey);
    prisma(p0, ex, ey, ez, R * 0.07, R * 0.07, l, 4, color);
  }
}
for (const v of opcion('caja')) {
  const [nodo, d, a, color, m] = v.split(':');
  const f = marcoNodo(nodo);
  const [dx, dy, dz] = d.split(',').map(Number);
  const [ax, ay, az] = a.split(',').map(Number);
  const o = [f.o[0] + dx, f.o[1] + dy - ay / 2, f.o[2] + dz];
  // Prisma de 4 lados con las esquinas a 45°: con r = 1 y ejes de largo ax/√2 y az/√2 da una caja ax × az.
  prisma(o, [ax * Math.SQRT1_2, 0, 0], [0, 1, 0], [0, 0, az * Math.SQRT1_2], 1, 1, ay, 4, color, m === 'm' ? 1 : 0, Math.PI / 4);
}

// Cortar lo que queda por debajo (p. ej. la base de tierra de un edificio).
const soloY = opcion('solo-y')[0];
if (soloY !== undefined) {
  const y0 = Number(soloY);
  for (let k = pos.length - 3; k >= 0; k -= 3) {
    if (Math.max(pos[k][1], pos[k + 1][1], pos[k + 2][1]) <= y0 + 1e-4) { pos.splice(k, 3); col.splice(k, 3); msk.splice(k, 3); }
  }
  for (const p of pos) p[1] = Math.max(0, p[1] - y0);
}

// Pivote final: base en y = 0 y centro en x/z otra vez (las piezas de código pudieron salirse).
{
  const mn = [0, 1, 2].map((i) => Math.min(...pos.map((p) => p[i])));
  for (const p of pos) p[1] -= mn[1];
}

// Anclas: dónde quedó cada nodo pedido (para poner el detalle de cada pueblo sobre la cabeza).
const anclas = {};
if (process.env.EJES) for (const n of process.env.EJES.split(',')) { const f = marcoNodo(n); console.log(n, 'o', f.o.map((x) => x.toFixed(2)).join(' '), 'x', f.x.map((x) => x.toFixed(2)).join(' '), 'y', f.y.map((x) => x.toFixed(2)).join(' '), 'z', f.z.map((x) => x.toFixed(2)).join(' ')); }
for (const v of opcion('ancla')) {
  const [nombre, nodo] = v.split(':');
  anclas[nombre] = marcoNodo(nodo).o.map((x) => Number(x.toFixed(4)));
}
if (Object.keys(anclas).length > 0) writeFileSync(salida.replace(/\.glb$/, '.anclas.json'), JSON.stringify(anclas));

// --- escribir GLB (con índice: los vértices iguales se juntan) -------------------------------
const conMascara = msk.some((m) => m > 0);
const claves = new Map();
const vPos = [], vCol = [], idx = [];
for (let k = 0; k < pos.length; k++) {
  const c = col[k].map((x) => Math.min(1, Math.max(0, x)));
  const clave = [...pos[k].map((x) => x.toFixed(5)), ...c.map((x) => x.toFixed(4)), msk[k]].join(',');
  let i = claves.get(clave);
  if (i === undefined) {
    i = vPos.length;
    claves.set(clave, i);
    vPos.push(pos[k]);
    vCol.push(conMascara ? [...c, msk[k]] : c);
  }
  idx.push(i);
}
const nV = vPos.length;
const nc = conMascara ? 4 : 3;
const bPos = Buffer.alloc(nV * 12), bCol = Buffer.alloc(nV * nc * 4), bIdx = Buffer.alloc(idx.length * 4);
for (let k = 0; k < nV; k++) {
  for (let i = 0; i < 3; i++) bPos.writeFloatLE(vPos[k][i], k * 12 + i * 4);
  for (let i = 0; i < nc; i++) bCol.writeFloatLE(vCol[k][i], (k * nc + i) * 4);
}
idx.forEach((v, k) => bIdx.writeUInt32LE(v, k * 4));
// Sin normales: el material usa flatShading (calcula la normal de cada cara en la GPU).
const partes = [bPos, bCol, bIdx];
let off = 0;
const vistas = partes.map((p, i) => { const v = { buffer: 0, byteOffset: off, byteLength: p.length, ...(i < 2 ? { target: 34962 } : { target: 34963 }) }; off += p.length; return v; });
const pmin = [0, 1, 2].map((i) => Math.min(...vPos.map((p) => p[i])));
const pmax = [0, 1, 2].map((i) => Math.max(...vPos.map((p) => p[i])));
const salidaJson = {
  asset: { version: '2.0', generator: 'albor-hornear' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0, name: path.basename(salida, '.glb') }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0, COLOR_0: 1 }, indices: 2, material: 0 }] }],
  materials: [{ name: 'modelo', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 1 } }],
  accessors: [
    { bufferView: 0, componentType: 5126, count: nV, type: 'VEC3', min: pmin, max: pmax },
    { bufferView: 1, componentType: 5126, count: nV, type: conMascara ? 'VEC4' : 'VEC3' },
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
console.log(`${path.basename(salida)}: ${nV} vértices, ${idx.length / 3} triángulos, ancho ${(pmax[0] - pmin[0]).toFixed(3)} fondo ${(pmax[2] - pmin[2]).toFixed(3)} alto ${pmax[1].toFixed(3)}${conMascara ? ' (con máscara)' : ''}${Object.keys(anclas).length ? ' anclas ' + JSON.stringify(anclas) : ''}`);
