// Ayudas para nombres repetidos: "Brasa", "Brasa II", "Brasa III"…

/** Número romano (1 → "I", 4 → "IV", 12 → "XII"). Solo para sufijos de nombres. */
export function romano(n: number): string {
  const tabla: readonly (readonly [number, string])[] = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
    [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let resto = Math.max(1, Math.floor(n));
  let salida = '';
  for (const [valor, letras] of tabla) {
    while (resto >= valor) {
      salida += letras;
      resto -= valor;
    }
  }
  return salida;
}

/** `base` la primera vez (vuelta 0); "base II" en la vuelta 1, "base III" en la 2… */
export function conVuelta(base: string, vuelta: number): string {
  return vuelta <= 0 ? base : `${base} ${romano(vuelta + 1)}`;
}

/**
 * El nombre número `i` (desde 0) de una lista que se repite: con ["A", "B"] da
 * A, B, A II, B II, A III… Lanza Error si la lista está vacía.
 */
export function nombreDeLista(nombres: readonly string[], i: number): string {
  if (nombres.length === 0) throw new Error('La lista de nombres está vacía.');
  return conVuelta(nombres[i % nombres.length]!, Math.floor(i / nombres.length));
}
