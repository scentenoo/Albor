// El consejero: sugerirInvestigacion con la fórmula fija de docs/contratos.md → "El consejero".
// Puro y de solo lectura. Solo usa lo que el jugador puede saber: su propio territorio y unidades o
// ciudades ajenas con niebla 2 (nunca nada con niebla 0). No usa rng.
import { distancia } from './hex.ts';
import { costoInvestigacion, infoTecnologia, porcentajeInspiracion, tecnologiasDelArbol } from './investigacion.ts';
import { nivelNiebla } from './niebla.ts';
import { clavesAlfabeticas, idsOrdenados, tiene, type Datos, type Estado } from './util.ts';
import type { DefTecnologia, IdJugador, IdTecnologia, SoloLectura, SugerenciaInvestigacion } from './types.ts';

/** Un componente de la tabla que sumó puntos: su número (1–7), lo que aporta y su frase. */
interface Aporte {
  numero: number;
  puntos: number;
  frase: string;
}

/** Requisitos cerrados (requisitos de requisitos…) de una tecnología, sin ella misma. */
function requisitosCerrados(datos: Datos, id: IdTecnologia): Set<IdTecnologia> {
  // Set ≈ set() de Python. Solo se usa por dentro (no va al estado), así que no rompe el JSON.
  const vistos = new Set<IdTecnologia>();
  const pendientes = tiene(datos.tecnologias, id) ? [...datos.tecnologias[id]!.requisitos] : [];
  while (pendientes.length > 0) {
    const r = pendientes.pop()!;
    if (vistos.has(r) || !tiene(datos.tecnologias, r)) continue;
    vistos.add(r);
    pendientes.push(...datos.tecnologias[r]!.requisitos);
  }
  return vistos;
}

/**
 * Cuenta casillas con dueño X por clave (recurso o terreno) y elige la de más casillas
 * (empate: id alfabético). Devuelve el total n (para los puntos) y la elegida (su cuenta va en la frase).
 */
function contarPorClave(claves: readonly string[], cuenta: Record<string, number>): { n: number; elegida: string | null } {
  let n = 0;
  let elegida: string | null = null;
  for (const k of [...new Set(claves)].sort()) {
    const c = cuenta[k] ?? 0;
    n += c;
    if (c > 0 && (elegida === null || c > (cuenta[elegida] ?? 0))) elegida = k;
  }
  return { n, elegida };
}

export function sugerirInvestigacion(datos: Datos, estado: Estado, jugador: IdJugador): SugerenciaInvestigacion[] {
  if (!tiene(estado.jugadores, jugador)) return [];
  const j = estado.jugadores[jugador]!;
  if (j.eliminado) return [];
  const pueblo = tiene(datos.pueblos, j.pueblo) ? datos.pueblos[j.pueblo]! : null;

  // Candidatas: de su árbol, 'investigable' o 'en-curso'.
  const candidatas = tecnologiasDelArbol(datos, j).filter((id) => {
    const e = infoTecnologia(datos, estado, jugador, id).estado;
    return e === 'investigable' || e === 'en-curso';
  });
  if (candidatas.length === 0) return [];

  // Su territorio (siempre lo ve): casillas por recurso y por terreno.
  const porRecurso: Record<string, number> = {};
  const porTerreno: Record<string, number> = {};
  for (const mundoId of clavesAlfabeticas(estado.mundos)) {
    for (const c of estado.mundos[mundoId]!.casillas) {
      if (c.dueno !== jugador) continue;
      porTerreno[c.terreno] = (porTerreno[c.terreno] ?? 0) + 1;
      if (c.recurso !== null) porRecurso[c.recurso] = (porRecurso[c.recurso] ?? 0) + 1;
    }
  }

  // Cumbre y sus requisitos cerrados (si el pueblo tiene una cumbre real en los datos).
  const cumbre = pueblo !== null && tiene(datos.tecnologias, pueblo.cumbre) ? datos.tecnologias[pueblo.cumbre]! : null;
  const haciaCumbre = cumbre === null ? new Set<IdTecnologia>() : requisitosCerrados(datos, cumbre.id);

  // Amenaza: menor distancia entre una ciudad de X y una unidad o ciudad de otro jugador no
  // eliminado que X ve ahora (niebla 2). Empate: la primera ciudad de X por id, y luego lo ajeno por id.
  let amenaza: { d: number; ciudad: string } | null = null;
  const ajenos: { mundo: string; hex: { q: number; r: number } }[] = [];
  const otroVivo = (d: IdJugador): boolean => d !== jugador && tiene(estado.jugadores, d) && !estado.jugadores[d]!.eliminado;
  for (const id of idsOrdenados(estado.unidades)) {
    const u = estado.unidades[id]!;
    if (otroVivo(u.dueno)) ajenos.push({ mundo: u.mundo, hex: u.posicion });
  }
  for (const id of idsOrdenados(estado.ciudades)) {
    const c = estado.ciudades[id]!;
    if (otroVivo(c.dueno)) ajenos.push({ mundo: c.mundo, hex: c.posicion });
  }
  const visibles = ajenos.filter((a) => nivelNiebla(estado, jugador, a) === 2);
  for (const id of idsOrdenados(estado.ciudades)) {
    const c = estado.ciudades[id]!;
    if (c.dueno !== jugador) continue;
    for (const a of visibles) {
      if (a.mundo !== c.mundo) continue;
      const d = distancia(c.posicion, a.hex);
      if (amenaza === null || d < amenaza.d) amenaza = { d, ciudad: c.nombre };
    }
  }

  const nombreRecurso = (r: string): string => (tiene(datos.recursos, r) ? datos.recursos[r]!.nombre : r);
  const nombreTerreno = (t: string): string => (tiene(datos.terrenos, t) ? datos.terrenos[t]!.nombre : t);

  /** ¿Este pueblo puede comprar esa unidad? (existe, no es de otro pueblo, no la reemplaza una suya) */
  const puedeComprarUnidad = (id: string): boolean => {
    if (!tiene(datos.unidades, id)) return false;
    const def = datos.unidades[id]!;
    if (def.pueblo !== undefined && def.pueblo !== j.pueblo) return false;
    return !clavesAlfabeticas(datos.unidades).some((o) => datos.unidades[o]!.pueblo === j.pueblo && datos.unidades[o]!.reemplaza === id);
  };
  const puedeComprarEdificio = (id: string): boolean =>
    tiene(datos.edificios, id) && (datos.edificios[id]!.pueblo === undefined || datos.edificios[id]!.pueblo === j.pueblo);

  const pct = porcentajeInspiracion(datos);
  const filas = candidatas.map((id) => {
    const t: SoloLectura<DefTecnologia> = datos.tecnologias[id]!;
    const costo = costoInvestigacion(datos, j, id);
    const des = t.desbloquea;
    const efectos = des.efectos ?? [];
    const aportes: Aporte[] = [];

    // 1 y 2: cumbre.
    if (cumbre !== null && id === cumbre.id) aportes.push({ numero: 1, puntos: 40, frase: `Es tu cumbre: ${cumbre.nombre}.` });
    if (cumbre !== null && haciaCumbre.has(id)) aportes.push({ numero: 2, puntos: 20, frase: `Acerca a ${cumbre.nombre}.` });
    // 3: inspirada.
    if (j.inspiraciones.includes(id) && t.inspiracion !== undefined) {
      aportes.push({ numero: 3, puntos: 25, frase: `Cuesta ${pct} % menos porque controlas ${nombreRecurso(t.inspiracion)}.` });
    }
    // 4: recursos que aprovecha.
    const R: string[] = [];
    const mejoras = des.mejoras ?? [];
    for (const r of clavesAlfabeticas(datos.recursos)) {
      const m = datos.recursos[r]!.mejora;
      if (m !== undefined && mejoras.includes(m)) R.push(r);
    }
    for (const u of des.unidades ?? []) if (tiene(datos.unidades, u) && datos.unidades[u]!.requiereRecurso !== undefined) R.push(datos.unidades[u]!.requiereRecurso!);
    for (const b of des.edificios ?? []) if (tiene(datos.edificios, b) && datos.edificios[b]!.requiereRecurso !== undefined) R.push(datos.edificios[b]!.requiereRecurso!);
    for (const e of efectos) if (e.tipo === 'rendimiento-recurso') R.push(e.recurso);
    const rec = contarPorClave(R, porRecurso);
    if (rec.n >= 1 && rec.elegida !== null) {
      aportes.push({ numero: 4, puntos: Math.min(30, 6 * rec.n), frase: `Tienes ${porRecurso[rec.elegida] ?? 0} casillas de ${nombreRecurso(rec.elegida)} en tu territorio.` });
    }
    // 5: terrenos que mejora.
    const T: string[] = [];
    for (const e of efectos) {
      if (e.tipo === 'rendimiento-terreno') T.push(e.terreno);
      else if (e.tipo === 'vision-extra' || e.tipo === 'movimiento-terreno' || e.tipo === 'defensa-terreno') T.push(...e.terrenos);
    }
    const ter = contarPorClave(T, porTerreno);
    if (ter.n >= 1 && ter.elegida !== null) {
      aportes.push({ numero: 5, puntos: Math.min(20, 2 * ter.n), frase: `Tienes ${porTerreno[ter.elegida] ?? 0} casillas de ${nombreTerreno(ter.elegida)} en tu territorio.` });
    }
    // 6: amenaza.
    if (amenaza !== null && amenaza.d <= 6) {
      const militar = (des.unidades ?? []).some((u) => {
        const c = tiene(datos.unidades, u) ? datos.unidades[u]!.clase : null;
        return c !== null && c !== 'civil' && c !== 'exploracion';
      });
      const defensivo = efectos.some((e) => e.tipo === 'defensa-ciudad' || e.tipo === 'fuerza-unidades' || e.tipo === 'defensa-terreno');
      if (militar || defensivo) aportes.push({ numero: 6, puntos: 15, frase: `Hay un rival a ${amenaza.d} casillas de ${amenaza.ciudad}.` });
    }
    // 7: abre algo para comprar (primero unidades y luego edificios, en el orden de desbloquea).
    const unidadAbierta = (des.unidades ?? []).find(puedeComprarUnidad);
    const edificioAbierto = (des.edificios ?? []).find(puedeComprarEdificio);
    const primera =
      unidadAbierta !== undefined
        ? datos.unidades[unidadAbierta]!.nombre
        : edificioAbierto !== undefined
          ? datos.edificios[edificioAbierto]!.nombre
          : null;
    if (primera !== null) aportes.push({ numero: 7, puntos: 5, frase: `Abre ${primera} para comprar.` });

    // 8: costo.
    const puntaje = aportes.reduce((s, a) => s + a.puntos, 0) - Math.floor(costo / 20);
    // Motivo: de mayor a menor aporte (empate: componente menor), máximo 2 frases.
    const frases = [...aportes]
      .sort((a, b) => b.puntos - a.puntos || a.numero - b.numero)
      .slice(0, 2)
      .map((a) => a.frase);
    const motivo = frases.length > 0 ? frases.join(' ') : `Es de las más baratas a tu alcance (${costo} de ciencia).`;
    return { tecnologia: id, motivo, puntaje, costo };
  });

  // Orden: puntaje mayor, costo real menor, id alfabético. Las 3 primeras.
  filas.sort((a, b) => b.puntaje - a.puntaje || a.costo - b.costo || (a.tecnologia < b.tecnologia ? -1 : a.tecnologia > b.tecnologia ? 1 : 0));
  return filas.slice(0, 3).map((f) => ({ tecnologia: f.tecnologia, motivo: f.motivo, puntaje: f.puntaje }));
}
