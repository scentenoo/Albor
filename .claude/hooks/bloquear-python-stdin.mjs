// Bloquea comandos que corren Python leyendo el programa desde stdin
// (`python -`, `python3 -I -`, `python <<EOF`, `py - <<'EOF'`): en esta máquina se cuelgan.
// Deja pasar `python archivo.py`, `python -c "..."` y `python -m ...`.
// Recibe por stdin el JSON del hook (PreToolUse de Bash/PowerShell); sale con 2 para bloquear.
let entrada = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (t) => { entrada += t; });
process.stdin.on('end', () => {
  let comando = '';
  try { comando = String(JSON.parse(entrada)?.tool_input?.command ?? ''); } catch { process.exit(0); }
  // Quita el cuerpo de los heredocs (p. ej. un mensaje de commit que menciona `python -`):
  // se conserva la línea que abre `<<'FIN'` y se borra todo hasta la línea `FIN`.
  comando = comando.replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2\s*(?=\n|$)/g, '<<$2$3');
  // python | python3 | python3.14 | py (con .exe opcional), opciones sueltas (-I, -u...) y luego `-` solo o `<<`.
  const patron = /(^|[\s;&|(\\/])(python(\d+(\.\d+)?)?|py)(\.exe)?((\s+-[A-Za-z]+)*)\s*(\s-(\s|$)|<<)/m;
  if (patron.test(comando)) {
    process.stderr.write(
      'Bloqueado: correr Python leyendo el programa desde stdin (`python -` o `python <<EOF`) se cuelga en esta máquina. ' +
      'Escribe el script en un archivo .py en la carpeta scratchpad y córrelo con `python ruta\\archivo.py` ' +
      '(o usa `python -c "..."` si es una línea).\n',
    );
    process.exit(2);
  }
  process.exit(0);
});
