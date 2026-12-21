// Utilidades para las pruebas que leen código fuente como texto (reglas-motor, reglas-render).
// No termina en .test.ts, así que Vitest no lo corre solo; lo importan las pruebas.

/**
 * Quita comentarios (// y /* *\/) respetando cadenas: un "//" dentro de 'http://x' no es comentario.
 * Si `quitarCadenas` es true, también vacía el contenido de las cadenas ('document' -> '').
 * Mantiene los saltos de línea para no mover números de línea.
 * Limitación conocida: no reconoce expresiones regulares literales (/.../); en el motor no se esperan.
 */
export function limpiarCodigo(codigo: string, quitarCadenas: boolean): string {
  let salida = '';
  let i = 0;
  while (i < codigo.length) {
    const c = codigo[i]!; // `!` = "sé que no es undefined" (noUncheckedIndexedAccess)
    const sig = codigo[i + 1];
    if (c === '/' && sig === '/') {
      while (i < codigo.length && codigo[i] !== '\n') i++;
    } else if (c === '/' && sig === '*') {
      i += 2;
      while (i < codigo.length && !(codigo[i] === '*' && codigo[i + 1] === '/')) {
        if (codigo[i] === '\n') salida += '\n';
        i++;
      }
      i += 2;
      salida += ' ';
    } else if (c === '"' || c === "'" || c === '`') {
      salida += c;
      i++;
      while (i < codigo.length && codigo[i] !== c) {
        if (codigo[i] === '\\') {
          if (!quitarCadenas) salida += codigo[i]! + (codigo[i + 1] ?? '');
          i += 2;
          continue;
        }
        if (!quitarCadenas || codigo[i] === '\n') salida += codigo[i];
        i++;
      }
      salida += c;
      i++;
    } else {
      salida += c;
      i++;
    }
  }
  return salida;
}
