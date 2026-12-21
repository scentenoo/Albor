// El consejero, motor.sugerirInvestigacion (docs/contratos.md → "El consejero"). La fórmula del
// contrato está escrita APARTE aquí (sugerenciasEsperadas: un "oráculo") y se compara con el motor en
// casos armados y en estados de partidas al azar. También: nunca mira lo que tiene niebla 0.
import { describe, expect, it } from 'vitest';
import { distancia, indiceDeHex, vecinos } from '../src/engine/hex.ts';
import { costoInvestigacion, infoTecnologia, tecnologiasDelArbol } from '../src/engine/investigacion.ts';
import type { EstadoJuego, Hex, IdJugador, SoloLectura, SugerenciaInvestigacion } from '../src/engine/types.ts';
import { jugar } from './utiles/azar.ts';
import {
  casilla,
  configPueblos,
  congelar,
  copia,
  datos,
  hexCF,
  motor,
  pintar,
  ponerCiudad,
  ponerUnidad,
  redondear,
  reglas,
  requisitosCerrados,
  tableroLimpio,
} from './utiles/partidas.ts';

type Estado = SoloLectura<EstadoJuego>;
const PCT = redondear(reglas.descuentoInspiracion * 100);
const num = (id: string) => Number(id.replace(/^\D+/, ''));
const alfa = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** El de más casillas en `cuenta` (empate: id alfabético) y su número. */
function elMayor(cuenta: Map<string, number>): [string, number] | null {
  const lista = [...cuenta.entries()].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || alfa(a[0], b[0]));
  return lista[0] ?? null;
}

/** La tabla del contrato, componente por componente. */
export function sugerenciasEsperadas(e: Estado, x: IdJugador, todas = false): SugerenciaInvestigacion[] {
  const j = e.jugadores[x];
  if (j === undefined || j.eliminado) return [];
  const pueblo = datos.pueblos[j.pueblo]!;
  const cumbre = Object.hasOwn(datos.tecnologias, pueblo.cumbre) ? pueblo.cumbre : null;
  const camino = cumbre === null ? new Set<string>() : requisitosCerrados(cumbre);
  const suyas = Object.values(e.mundos).flatMap((m) => m.casillas.filter((c) => c.dueno === x));

  // Amenaza: menor distancia entre una ciudad de X y una unidad o ciudad de otro jugador no eliminado con niebla 2.
  const ciudadesX = Object.values(e.ciudades).filter((c) => c.dueno === x).sort((a, b) => num(a.id) - num(b.id));
  const rivales = [...Object.values(e.unidades), ...Object.values(e.ciudades)].filter((o) => {
    if (o.dueno === x || e.jugadores[o.dueno]?.eliminado !== false) return false;
    const m = e.mundos[o.mundo]!;
    return m.niebla[x]![indiceDeHex(m, o.posicion)!] === 2;
  });
  let d = Infinity;
  let ciudadAmenazada: string | null = null;
  for (const c of ciudadesX) {
    for (const o of rivales) {
      if (o.mundo !== c.mundo) continue;
      const k = distancia(c.posicion, o.posicion);
      if (k < d) { d = k; ciudadAmenazada = c.nombre; } // ciudades en orden de id: la primera con la menor d
    }
  }

  const puedeComprarUnidad = (id: string) => {
    const u = datos.unidades[id];
    if (u === undefined || (u.pueblo !== undefined && u.pueblo !== j.pueblo)) return false;
    return !Object.values(datos.unidades).some((o) => o.pueblo === j.pueblo && o.reemplaza === id);
  };
  const puedeComprarEdificio = (id: string) => datos.edificios[id] !== undefined && (datos.edificios[id]!.pueblo === undefined || datos.edificios[id]!.pueblo === j.pueblo);

  const candidatas = tecnologiasDelArbol(datos, j).filter((t) => ['investigable', 'en-curso'].includes(infoTecnologia(datos, e, x, t).estado));
  const salida = candidatas.map((t) => {
    const def = datos.tecnologias[t]!;
    const costo = costoInvestigacion(datos, j, t);
    const comp: { n: number; pts: number; frase: string }[] = [];
    if (t === cumbre) comp.push({ n: 1, pts: 40, frase: `Es tu cumbre: ${datos.tecnologias[cumbre]!.nombre}.` });
    if (camino.has(t)) comp.push({ n: 2, pts: 20, frase: `Acerca a ${datos.tecnologias[cumbre!]!.nombre}.` });
    if (j.inspiraciones.includes(t) && def.inspiracion !== undefined) comp.push({ n: 3, pts: 25, frase: `Cuesta ${PCT} % menos porque controlas ${datos.recursos[def.inspiracion]!.nombre}.` });
    // 4: recursos que aprovecha.
    const R = new Set<string>();
    for (const r of Object.values(datos.recursos)) if (r.mejora !== undefined && (def.desbloquea.mejoras ?? []).includes(r.mejora)) R.add(r.id);
    for (const u of def.desbloquea.unidades ?? []) if (datos.unidades[u]?.requiereRecurso) R.add(datos.unidades[u]!.requiereRecurso!);
    for (const b of def.desbloquea.edificios ?? []) if (datos.edificios[b]?.requiereRecurso) R.add(datos.edificios[b]!.requiereRecurso!);
    for (const ef of def.desbloquea.efectos ?? []) if (ef.tipo === 'rendimiento-recurso') R.add(ef.recurso);
    const porRecurso = new Map([...R].map((r) => [r, suyas.filter((c) => c.recurso === r).length]));
    const nR = [...porRecurso.values()].reduce((s, n) => s + n, 0);
    const mayorR = elMayor(porRecurso);
    if (nR >= 1 && mayorR !== null) comp.push({ n: 4, pts: Math.min(30, 6 * nR), frase: `Tienes ${mayorR[1]} casillas de ${datos.recursos[mayorR[0]]!.nombre} en tu territorio.` });
    // 5: terrenos que mejora.
    const T = new Set<string>();
    for (const ef of def.desbloquea.efectos ?? []) {
      if (ef.tipo === 'rendimiento-terreno') T.add(ef.terreno);
      if (ef.tipo === 'vision-extra' || ef.tipo === 'movimiento-terreno' || ef.tipo === 'defensa-terreno') ef.terrenos.forEach((x2) => T.add(x2));
    }
    const porTerreno = new Map([...T].map((t2) => [t2, suyas.filter((c) => c.terreno === t2).length]));
    const nT = [...porTerreno.values()].reduce((s, n) => s + n, 0);
    const mayorT = elMayor(porTerreno);
    if (nT >= 1 && mayorT !== null) comp.push({ n: 5, pts: Math.min(20, 2 * nT), frase: `Tienes ${mayorT[1]} casillas de ${datos.terrenos[mayorT[0]]!.nombre} en tu territorio.` });
    // 6: amenaza.
    const militar = (def.desbloquea.unidades ?? []).some((u) => !['civil', 'exploracion'].includes(datos.unidades[u]!.clase))
      || (def.desbloquea.efectos ?? []).some((ef) => ['defensa-ciudad', 'fuerza-unidades', 'defensa-terreno'].includes(ef.tipo));
    if (d <= 6 && militar) comp.push({ n: 6, pts: 15, frase: `Hay un rival a ${d} casillas de ${ciudadAmenazada!}.` });
    // 7: algo que este pueblo puede comprar.
    const abre = (def.desbloquea.unidades ?? []).find(puedeComprarUnidad) ?? (def.desbloquea.edificios ?? []).find(puedeComprarEdificio);
    if (abre !== undefined) comp.push({ n: 7, pts: 5, frase: `Abre ${(datos.unidades[abre] ?? datos.edificios[abre])!.nombre} para comprar.` });
    const puntaje = comp.reduce((s, c) => s + c.pts, 0) - Math.floor(costo / 20);
    const frases = comp.filter((c) => c.pts > 0).sort((a, b) => b.pts - a.pts || a.n - b.n).slice(0, 2).map((c) => c.frase);
    const motivo = frases.length > 0 ? frases.join(' ') : `Es de las más baratas a tu alcance (${costo} de ciencia).`;
    return { tecnologia: t, motivo, puntaje, costo };
  });
  salida.sort((a, b) => b.puntaje - a.puntaje || a.costo - b.costo || alfa(a.tecnologia, b.tecnologia));
  return salida.slice(0, todas ? salida.length : 3).map(({ tecnologia, motivo, puntaje }) => ({ tecnologia, motivo, puntaje }));
}

/** Ciudad c1 de j0 en (7, 8) con radio 1; devuelve sus 6 vecinas para poner recursos o terrenos. */
function conCiudad(jugadores: 1 | 2 = 1, pueblo = 'plantilla') {
  const e = tableroLimpio({ jugadores, guerra: false });
  e.jugadores['j0']!.pueblo = pueblo;
  const C = hexCF(e, 7, 8);
  ponerCiudad(e, 'c1', 'j0', C);
  return { e, C, v: vecinos(C) as Hex[] };
}
const sug = (e: Estado, x = 'j0') => motor.sugerirInvestigacion(e, x);
const de = (e: Estado, t: string) => sug(e).find((s) => s.tecnologia === t) ?? null;

describe('consejero: casos armados (y en cada uno, igual al oráculo)', () => {
  it('frase 4 con el n del nombrado: 2 de hierro + 1 de carbón → 18 puntos y "Tienes 2 casillas de Hierro…"', () => {
    const { e, v } = conCiudad();
    e.jugadores['j0']!.tecnologiasAparecidas.push('mineria');
    casilla(e, v[0]!).recurso = 'hierro';
    casilla(e, v[1]!).recurso = 'hierro';
    casilla(e, v[2]!).recurso = 'carbon';
    const m = de(e, 'mineria');
    expect(m).not.toBeNull();
    const costo = datos.tecnologias['mineria']!.costo;
    expect(m!.puntaje).toBe(Math.min(30, 6 * 3) - Math.floor(costo / 20)); // 18 − 0
    expect(m!.puntaje).toBe(18);
    expect(m!.motivo).toBe(`Tienes 2 casillas de ${datos.recursos['hierro']!.nombre} en tu territorio.`);
    expect(sug(e)).toEqual(sugerenciasEsperadas(e, 'j0'));
    // Empate en "el de más casillas": id alfabético (carbon < hierro).
    casilla(e, v[3]!).recurso = 'carbon';
    expect(de(e, 'mineria')!.motivo).toBe(`Tienes 2 casillas de ${datos.recursos['carbon']!.nombre} en tu territorio.`);
    expect(de(e, 'mineria')!.puntaje).toBe(24);
  });

  it('frase 5: terrenos que mejora (Terrazas de Tarqa con 3 colinas → 6 puntos)', () => {
    const { e, v } = conCiudad(1, 'tarqa');
    for (const h of v.slice(0, 3)) pintar(e, h, 'colinas');
    expect(sug(e)).toEqual(sugerenciasEsperadas(e, 'j0'));
    // Terrazas está en el camino a la cumbre (+20) y mejora colinas (min(20, 2 × 3) = 6); cuesta 10 → −0.
    const t = sugerenciasEsperadas(e, 'j0', true).find((x) => x.tecnologia === 'terrazas')!;
    const cumbre = datos.tecnologias[datos.pueblos['tarqa']!.cumbre]!.nombre;
    expect(t).toEqual({ tecnologia: 'terrazas', puntaje: 20 + 6 - Math.floor(datos.tecnologias['terrazas']!.costo / 20), motivo: `Acerca a ${cumbre}. Tienes 3 casillas de ${datos.terrenos['colinas']!.nombre} en tu territorio.` });
    // Si el motor la pone entre las 3, con lo mismo.
    const delMotor = de(e, 'terrazas');
    if (delMotor !== null) expect(delMotor).toEqual(t);
  });

  it('inspirada (+25) y cumbre (+40 y "Es tu cumbre: …" primero)', () => {
    const { e, v } = conCiudad(1, 'tarqa');
    const j = e.jugadores['j0']!;
    casilla(e, v[0]!).recurso = 'hierro';
    j.tecnologiasConocidas.push('mineria'); // la de origen de Tarqa (el tablero limpio viene de la plantilla)
    j.tecnologiasAparecidas.push('mineria', 'fundicion');
    j.inspiraciones = ['fundicion'];
    const f = sugerenciasEsperadas(e, 'j0');
    expect(sug(e)).toEqual(f);
    // (Puede no quedar entre las 3 primeras: se mira en la lista completa del oráculo.)
    const fund = sugerenciasEsperadas(e, 'j0', true).find((x) => x.tecnologia === 'fundicion');
    expect(fund?.motivo.startsWith(`Cuesta ${PCT} % menos porque controlas ${datos.recursos['hierro']!.nombre}.`)).toBe(true);
    // Todo el camino conocido: la cumbre es candidata y sale primera.
    const cumbre = datos.pueblos['tarqa']!.cumbre;
    // (Fundición también aprendida: inspirada sumaría más que la cumbre, 25 + 6 + 5 = 36 > 40 − 8.)
    j.tecnologiasConocidas = [...new Set([...j.tecnologiasConocidas, ...requisitosCerrados(cumbre), 'fundicion'])];
    const s = sug(e);
    expect(s).toEqual(sugerenciasEsperadas(e, 'j0'));
    expect(s[0]!.tecnologia).toBe(cumbre);
    expect(s[0]!.motivo.startsWith(`Es tu cumbre: ${datos.tecnologias[cumbre]!.nombre}.`)).toBe(true);
    // En curso también es candidata (la UI la marca).
    j.investigacionActual = cumbre;
    expect(sug(e)[0]!.tecnologia).toBe(cumbre);
  });

  it('"Acerca a {cumbre}." en lo que está en el camino', () => {
    const { e } = conCiudad(1, 'kauri');
    const s = sug(e);
    expect(s).toEqual(sugerenciasEsperadas(e, 'j0'));
    const camino = requisitosCerrados(datos.pueblos['kauri']!.cumbre);
    const delCamino = s.filter((x) => camino.has(x.tecnologia));
    expect(delCamino.length).toBeGreaterThan(0);
    for (const x of delCamino) expect(x.motivo).toContain(`Acerca a ${datos.tecnologias[datos.pueblos['kauri']!.cumbre]!.nombre}.`);
  });

  it('amenaza (+15) solo con el rival a la vista (niebla 2) y a ≤ 6; con niebla 1 o 0 no cuenta', () => {
    const { e, C } = conCiudad(2);
    const R = hexCF(e, 9, 8);
    expect(distancia(C, R)).toBe(2);
    ponerUnidad(e, 'u7', 'guerrero', 'j1', R);
    const vig = de(e, 'vigias-y-cercos');
    expect(sug(e)).toEqual(sugerenciasEsperadas(e, 'j0'));
    expect(vig?.motivo).toContain(`Hay un rival a 2 casillas de ${e.ciudades['c1']!.nombre}.`);
    for (const n of [1, 0] as const) {
      const f = copia(e);
      const m = f.mundos['origen']!;
      m.niebla['j0']![indiceDeHex(m, R)!] = n;
      expect(sug(f).some((x) => x.motivo.includes('rival'))).toBe(false);
      expect(sug(f)).toEqual(sugerenciasEsperadas(f, 'j0'));
    }
    // A 7 casillas ya no.
    const lejos = copia(e);
    lejos.unidades['u7']!.posicion = hexCF(e, 14, 8);
    expect(distancia(C, lejos.unidades['u7']!.posicion)).toBe(7);
    expect(sug(lejos).some((x) => x.motivo.includes('rival'))).toBe(false);
  });

  it('[] si el jugador no existe o está eliminado; funciona aunque no sea su turno', () => {
    const { e } = conCiudad(2);
    ponerUnidad(e, 'u7', 'guerrero', 'j1', hexCF(e, 12, 3));
    expect(sug(e, 'j9')).toEqual([]);
    expect(sug(e, 'j1').length).toBeGreaterThan(0);
    expect(sug(e, 'j1')).toEqual(sugerenciasEsperadas(e, 'j1'));
    const f = copia(e);
    f.jugadores['j1']!.eliminado = true;
    expect(sug(f, 'j1')).toEqual([]);
  });

  it('puro: no cambia el estado (va congelado) y da lo mismo dos veces', () => {
    const { e } = conCiudad();
    const fijo = congelar(copia(e));
    expect(sug(fijo)).toEqual(sug(fijo));
    expect(sug(fijo).length).toBeLessThanOrEqual(3);
  });
});

describe('consejero en partidas al azar (los 3 pueblos)', () => {
  it.each([
    { pueblos: ['tarqa', 'kauri'], semilla: 4 },
    { pueblos: ['aveli', 'tarqa'], semilla: 5 },
    { pueblos: ['kauri', 'aveli'], semilla: 6 },
  ])('$pueblos: cada 15 pasos, para cada jugador, = oráculo; y no cambia al tocar lo que tiene niebla 0', ({ pueblos, semilla }) => {
    const inicio = motor.crearPartida({ ...configPueblos(semilla, 'pequeno', pueblos), victoriasActivas: ['puntuacion'] });
    let revisados = 0;
    const { problemas } = jugar(inicio, {
      semilla: 200 + semilla,
      alPaso: ({ despues, numero }) => {
        if (numero % 15 !== 0) return [];
        const p: string[] = [];
        for (const x of despues.ordenJugadores) {
          revisados++;
          const s = motor.sugerirInvestigacion(despues, x);
          const esperado = sugerenciasEsperadas(despues, x);
          if (JSON.stringify(s) !== JSON.stringify(esperado)) p.push(`${x}: motor ${JSON.stringify(s)} ≠ contrato ${JSON.stringify(esperado)}`);
          // Lo nunca visto (niebla 0) cambiado a propósito, y lo ajeno que no se ve ahora (niebla < 2) borrado.
          const otro = copia(despues);
          const m = otro.mundos['origen']!;
          m.casillas.forEach((c, i) => {
            if (m.niebla[x]![i] === 0) Object.assign(c, { terreno: 'colinas', recurso: 'hierro', rio: true });
          });
          for (const [id, u] of Object.entries(otro.unidades)) if (u.dueno !== x && m.niebla[x]![indiceDeHex(m, u.posicion)!] !== 2) delete otro.unidades[id];
          if (JSON.stringify(motor.sugerirInvestigacion(otro, x)) !== JSON.stringify(s)) p.push(`${x}: cambia con lo que no ve`);
          if (s.length === 0 && infoAlguna(despues, x)) p.push(`${x}: vacío con candidatas`);
        }
        return p;
      },
    });
    expect(problemas).toEqual([]);
    expect(revisados).toBeGreaterThan(20);
  });
});

/** ¿Tiene al menos una tecnología investigable o en curso? */
function infoAlguna(e: Estado, x: string): boolean {
  return tecnologiasDelArbol(datos, e.jugadores[x]!).some((t) => ['investigable', 'en-curso'].includes(infoTecnologia(datos, e, x, t).estado));
}
