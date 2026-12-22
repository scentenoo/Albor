// Capturas del mapa con Playwright (regla 6 de .claude/rules/render.md), sin pantalla.
//
// Uso (PowerShell):  npm run capturas
//                    npm run capturas -- --salida C:\ruta\carpeta --solo chromium
// Levanta el servidor de Vite, abre 3 vistas (+1 con todo el mapa revelado) en Chromium
// (WebGL por software: --use-gl=swiftshader) y en WebKit (el motor de Safari), guarda un .png
// por vista y escribe en consola: llamadas de dibujo, triángulos y errores de consola.
// Termina con código 1 si alguna página tuvo errores.
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium, webkit } from '@playwright/test';
import { createServer } from 'vite';

// --- argumentos (como argparse, pero a mano) ---
const args = process.argv.slice(2);
const valor = (nombre, porDefecto) => {
  const k = args.indexOf(nombre);
  return k >= 0 && args[k + 1] !== undefined ? args[k + 1] : porDefecto;
};
const salida = path.resolve(valor('--salida', path.join(os.tmpdir(), 'albor-capturas')));
const solo = valor('--solo', null); // 'chromium' | 'webkit' | null (los dos)
const soloVistas = valor('--vistas', null)?.split(',') ?? null; // p. ej. --vistas d-ciudad,d-barcos
mkdirSync(salida, { recursive: true });

/** Las vistas de la regla 6. `fps=1` dibuja todos los cuadros y deja medidas en el canvas. */
const VISTAS = [
  // (a) el mapa entero como lo ve el jugador al empezar (casi todo con niebla)
  { nombre: 'a-mapa', url: '?pueblo=tarqa&tamano=mediano&vista=mapa&semilla=42&fps=1', ancho: 1280, alto: 800, escala: 1 },
  // (a') el mismo mapa con todo a la vista: el caso más caro para medir y para revisar terrenos
  { nombre: 'a-mapa-revelado', url: '?pueblo=tarqa&tamano=mediano&vista=mapa&semilla=42&revelar=1&fps=1', ancho: 1280, alto: 800, escala: 1 },
  // (b) primer plano: ciudad recién fundada con su guerrero al lado (Kauri)
  { nombre: 'b-ciudad', url: '?pueblo=kauri&semilla=42&demo=ciudad&vista=cerca&revelar=1&fps=1', ancho: 1280, alto: 800, escala: 1 },
  // (b') más lejos y con todo a la vista: recursos y fauna alrededor de la ciudad (Tarqa)
  { nombre: 'b-recursos', url: '?pueblo=tarqa&semilla=42&demo=ciudad&vista=media&revelar=1&fps=1', ancho: 1280, alto: 800, escala: 1 },
  // (c) proporción del iPad (4:3) con pixel ratio 2, como en Safari (Avelí)
  { nombre: 'c-ipad', url: '?pueblo=aveli&semilla=7&demo=ciudad&fps=1', ancho: 1024, alto: 768, escala: 2 },
  // (e) mitad de partida (?demo=mitad juega sola ~24 turnos con acciones legales), en proporción iPad
  //     con pixel ratio 2: la vista normal del juego, una más lejos y el peor caso con todo revelado.
  { nombre: 'e-mitad', url: '?pueblo=tarqa&tamano=mediano&semilla=42&demo=mitad&fps=1', ancho: 1024, alto: 768, escala: 2 },
  { nombre: 'e-mitad-lejos', url: '?pueblo=tarqa&tamano=mediano&semilla=42&demo=mitad&vista=lejos&fps=1', ancho: 1024, alto: 768, escala: 2 },
  { nombre: 'e-mitad-revelado', url: '?pueblo=tarqa&tamano=mediano&semilla=42&demo=mitad&revelar=1&fps=1', ancho: 1024, alto: 768, escala: 2 },
  // (d) vitrina de arte (src/ui/vitrina.ts, copia de muestra que no se juega):
  //     unidades de los 3 pueblos juntas, las 10 de tierra base, barcos y ciudades grandes con edificios
  { nombre: 'd-unidades', url: '?pueblo=tarqa&semilla=42&vitrina=unidades&revelar=1&vista=media&fps=1', ancho: 1280, alto: 800, escala: 1 },
  { nombre: 'd-base', url: '?pueblo=kauri&semilla=42&vitrina=base&revelar=1&vista=cerca&fps=1', ancho: 1280, alto: 800, escala: 1 },
  { nombre: 'd-barcos', url: '?pueblo=aveli&semilla=7&vitrina=barcos&revelar=1&vista=media&fps=1', ancho: 1280, alto: 800, escala: 1 },
  { nombre: 'd-ciudad', url: '?pueblo=tarqa&semilla=42&vitrina=ciudad&revelar=1&vista=cerca&fps=1', ancho: 1280, alto: 800, escala: 1 },
  { nombre: 'd-ciudades', url: '?pueblo=aveli&semilla=7&vitrina=ciudad&revelar=1&vista=media&fps=1', ancho: 1280, alto: 800, escala: 1 },
  // (f) etapa 4c: caminos que se unen con un puente sobre el río (vitrina) y la cuadrícula de compras
  //     de una ciudad recién fundada (se toca la ciudad, en el centro de la pantalla).
  { nombre: 'f-caminos', url: '?pueblo=tarqa&semilla=42&vitrina=caminos&revelar=1&vista=cerca&fps=1', ancho: 1280, alto: 800, escala: 1 },
  { nombre: 'f-caminos-ipad', url: '?pueblo=kauri&semilla=7&vitrina=caminos&revelar=1&fps=1', ancho: 1024, alto: 768, escala: 2 },
  { nombre: 'f-compras', url: '?pueblo=aveli&semilla=7&demo=ciudad&fps=1', ancho: 1024, alto: 768, escala: 2, toque: [0.5, 0.5], mirar: '.compras' },
  { nombre: 'f-compras-tarqa', url: '?pueblo=tarqa&semilla=42&demo=ciudad&fps=1', ancho: 1280, alto: 800, escala: 1, toque: [0.5, 0.5], mirar: '.ficha' },
  // (g) etapa 4d: las 7 mejoras que transforman la casilla (vitrina) y los caminos de los 3 niveles
  //     (tierra, piedra y tren: tres líneas de jugadores con distintas tecnologías).
  { nombre: 'g-mejoras', url: '?pueblo=tarqa&semilla=42&vitrina=mejoras&revelar=1&vista=media&fps=1', ancho: 1280, alto: 800, escala: 1 },
  { nombre: 'g-mejoras-cerca', url: '?pueblo=tarqa&semilla=42&vitrina=mejoras&revelar=1&vista=cerca&fps=1', ancho: 1280, alto: 800, escala: 1 },
  { nombre: 'g-mejoras-aveli', url: '?pueblo=aveli&semilla=7&vitrina=mejoras&revelar=1&vista=media&fps=1', ancho: 1024, alto: 768, escala: 2 },
  { nombre: 'g-niveles', url: '?pueblo=tarqa&semilla=42&vitrina=niveles&revelar=1&vista=cerca&fps=1', ancho: 1280, alto: 800, escala: 1 },
  { nombre: 'g-niveles-media', url: '?pueblo=kauri&semilla=7&vitrina=niveles&revelar=1&vista=media&fps=1', ancho: 1024, alto: 768, escala: 2 },
  // (h) etapa 5: elegir rivales y dificultad (pantalla de inicio, sin mapa todavía: se toca el primer
  //     pueblo), diplomacia y camino a la victoria a mitad de partida (?panel=), y el turno rival
  //     con su resumen (se toca "Terminar turno" y se espera a que jueguen los rivales).
  { nombre: 'h-rivales', url: '?semilla=42', ancho: 1024, alto: 768, escala: 2, sinMapa: true, clics: ['.pueblo'] },
  { nombre: 'h-diplomacia', url: '?pueblo=tarqa&semilla=42&demo=mitad&panel=diplomacia&fps=1', ancho: 1024, alto: 768, escala: 2 },
  { nombre: 'h-victorias', url: '?pueblo=tarqa&semilla=42&demo=mitad&panel=victorias&fps=1', ancho: 1024, alto: 768, escala: 2 },
  { nombre: 'h-resumen', url: '?pueblo=kauri&semilla=42&rivales=2&dificultad=normal&fps=1', ancho: 1024, alto: 768, escala: 2, clics: ['.boton-turno'], espera: 50 },
  { nombre: 'h-mitad-rivales', url: '?pueblo=aveli&tamano=mediano&semilla=42&demo=mitad&fps=1', ancho: 1024, alto: 768, escala: 2 },
  // (i) P7 etapa 5: 64 unidades de tierra de los 3 pueblos + 12 barcos + 4 ciudades a la vista en mediano
  //     (vitrina, sin ?revelar: la copia ya le da niebla 2 al jugador), vista normal del iPad y más lejos.
  { nombre: 'i-ejercito', url: '?pueblo=aveli&tamano=mediano&semilla=7&vitrina=ejercito&fps=1', ancho: 1024, alto: 768, escala: 2 },
  { nombre: 'i-ejercito-lejos', url: '?pueblo=aveli&tamano=mediano&semilla=7&vitrina=ejercito&vista=lejos&fps=1', ancho: 1024, alto: 768, escala: 2 },
  // (j) etapa 6: pantalla final con la gráfica de la crónica a mitad de partida (?panel=fin: "Así va
  //     la partida", solo tú y tus conocidos). La segunda cambia a Territorio y resalta el 2.º pueblo.
  { nombre: 'j-fin', url: '?pueblo=tarqa&tamano=mediano&semilla=42&demo=mitad&panel=fin&fps=1', ancho: 1024, alto: 768, escala: 2, mirar: '.grafica' },
  { nombre: 'j-fin-territorio', url: '?pueblo=kauri&semilla=42&demo=mitad&panel=fin&fps=1', ancho: 768, alto: 1024, escala: 2, clics: ['[data-variable="territorio"]', '.grafica-pueblo:nth-child(2)'], mirar: '.grafica' },
  // (k) etapa 6 ronda 2: guardado y crónica. Sin parámetros (el guardado solo funciona así): se elige
  //     pueblo, se empieza (se guarda), se recarga la página y sale "Seguir partida"; en la segunda se
  //     toca "Seguir" y vuelve el mapa. Luego la crónica de una partida terminada (?demo=final juega
  //     sola hasta el límite, mediano con 4 rivales: pueblos repetidos), arriba y en los momentos clave.
  { nombre: 'k-inicio-seguir', url: '', ancho: 1024, alto: 768, escala: 2, sinMapa: true, pasos: [{ clic: '.pueblo' }, { clic: '.rivales-empezar' }, { esperar: 'canvas[data-ready="1"]' }, { recargar: true }, { esperar: '.inicio-seguir' }] },
  { nombre: 'k-seguida', url: '', ancho: 1024, alto: 768, escala: 2, sinMapa: true, pasos: [{ clic: '.pueblo:nth-child(2)' }, { clic: '.rivales-empezar' }, { esperar: 'canvas[data-ready="1"]' }, { clic: '.boton-turno' }, { espera: 4000 }, { recargar: true }, { clic: '.inicio-seguir' }, { esperar: 'canvas[data-ready="1"]' }, { espera: 1500 }] },
  // Guardado roto (se escribe texto dañado en la ranura y se recarga): motivo del contrato y "Nueva partida" pregunta.
  { nombre: 'k-inicio-rechazada', url: '', ancho: 1024, alto: 768, escala: 2, sinMapa: true, pasos: [{ guardar: '{roto' }, { recargar: true }, { esperar: '.inicio-rechazo' }, { clic: '.inicio-boton-nueva' }] },
  { nombre: 'k-fin-final', url: '?pueblo=tarqa&tamano=mediano&semilla=42&demo=final&panel=fin&fps=1', ancho: 1024, alto: 768, escala: 2, listoMs: 120000 },
  { nombre: 'k-fin-momentos', url: '?pueblo=tarqa&tamano=mediano&semilla=42&demo=final&panel=fin&fps=1', ancho: 768, alto: 1024, escala: 2, listoMs: 120000, mirar: '.grafica-leyenda' },
].filter((v) => soloVistas === null || soloVistas.includes(v.nombre));

const NAVEGADORES = [
  { nombre: 'chromium', tipo: chromium, args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] },
  { nombre: 'webkit', tipo: webkit, args: [] },
].filter((n) => solo === null || n.nombre === solo);

const servidor = await createServer({ server: { port: 5199, strictPort: false }, logLevel: 'error' });
await servidor.listen();
const base = servidor.resolvedUrls?.local[0] ?? 'http://localhost:5199/';

let conErrores = false;
const informe = [];
try {
  for (const nav of NAVEGADORES) {
    let navegador;
    try {
      navegador = await nav.tipo.launch({ args: nav.args });
    } catch (e) {
      console.log(`[${nav.nombre}] no pude abrirlo: ${String(e).split('\n')[0]}`);
      continue;
    }
    for (const v of VISTAS) {
      const ctx = await navegador.newContext({ viewport: { width: v.ancho, height: v.alto }, deviceScaleFactor: v.escala, hasTouch: true });
      const pagina = await ctx.newPage();
      const errores = [];
      pagina.on('console', (m) => {
        if (m.type() === 'error') errores.push(m.text());
      });
      pagina.on('pageerror', (e) => errores.push(String(e)));
      await pagina.goto(base + v.url);
      let listo = true;
      let modelos = 'sin mapa';
      if (v.sinMapa === true) {
        // Pantalla de inicio: no hay mapa hasta elegir; basta con que aparezcan las tarjetas.
        listo = await pagina.waitForSelector('.pueblo', { timeout: 30000 }).then(() => true, () => false);
      } else {
        try {
          await pagina.waitForSelector('canvas[data-ready="1"]', { timeout: v.listoMs ?? 30000 });
        } catch {
          listo = false;
        }
        // Los modelos .glb llegan después del primer cuadro: se espera la señal (o 10 s).
        modelos = await pagina.waitForSelector('canvas[data-modelos]', { timeout: 10000 }).then(() => pagina.evaluate(() => document.querySelector('canvas')?.dataset.modelos ?? '?'), () => 'sin señal');
      }
      await pagina.waitForTimeout(1500); // que pasen varios cuadros (y el contador de fps se llene)
      // Toques en elementos (selector CSS), en orden, como el dedo: p. ej. un pueblo o "Terminar turno".
      for (const sel of v.clics ?? []) {
        await pagina.click(sel, { timeout: 10000 }).catch((e) => errores.push(`no pude tocar ${sel}: ${String(e).split('\n')[0]}`));
        await pagina.waitForTimeout(400);
      }
      if (v.espera !== undefined) await pagina.waitForTimeout(v.espera);
      // Pasos en orden (etapa 6): tocar, esperar un elemento, esperar un rato o recargar la página
      // (la recarga conserva el guardado del navegador, como cerrar y abrir Safari).
      for (const p of v.pasos ?? []) {
        if (p.clic !== undefined) {
          await pagina.click(p.clic, { timeout: 15000 }).catch((e) => errores.push(`no pude tocar ${p.clic}: ${String(e).split('\n')[0]}`));
          await pagina.waitForTimeout(400);
        }
        if (p.esperar !== undefined) {
          const ok = await pagina.waitForSelector(p.esperar, { timeout: 30000 }).then(() => true, () => false);
          if (!ok) errores.push(`no apareció ${p.esperar}`);
        }
        if (p.espera !== undefined) await pagina.waitForTimeout(p.espera);
        // Escribe texto en la ranura del guardado (para probar un guardado dañado).
        if (p.guardar !== undefined) await pagina.evaluate((t) => window.localStorage.setItem('albor:partida-auto', t), p.guardar);
        if (p.recargar === true) await pagina.reload();
      }
      if (v.toque !== undefined) {
        // Un toque en la pantalla (fracción del ancho y alto), como el dedo: abre la tarjeta de ahí.
        await pagina.mouse.click(v.ancho * v.toque[0], v.alto * v.toque[1]);
        await pagina.waitForTimeout(600);
      }
      // Desplaza hasta un elemento (p. ej. la tarjeta de compras o la gráfica de la pantalla final).
      if (v.mirar !== undefined) {
        await pagina.evaluate((sel) => document.querySelector(sel)?.scrollIntoView({ block: 'start' }), v.mirar);
        await pagina.waitForTimeout(300);
      }
      const medidas = await pagina.evaluate(() => {
        const c = document.querySelector('canvas');
        const caja = document.querySelector('.fps');
        return { llamadas: c?.dataset.llamadas ?? '?', triangulos: c?.dataset.triangulos ?? '?', fps: caja?.textContent ?? '' };
      });
      const archivo = path.join(salida, `${nav.nombre}-${v.nombre}.png`);
      await pagina.screenshot({ path: archivo });
      const linea = `[${nav.nombre}] ${v.nombre}: listo=${listo} modelos=${modelos} llamadas=${medidas.llamadas} triangulos=${medidas.triangulos} errores=${errores.length} → ${archivo}`;
      console.log(linea);
      for (const e of errores) console.log(`    error: ${e}`);
      informe.push({ navegador: nav.nombre, vista: v.nombre, listo, modelos, ...medidas, errores, archivo });
      if (errores.length > 0 || !listo) conErrores = true;
      await ctx.close();
    }
    await navegador.close();
  }
} finally {
  await servidor.close();
}
writeFileSync(path.join(salida, 'informe.json'), JSON.stringify(informe, null, 2));
process.exit(conErrores ? 1 : 0);
