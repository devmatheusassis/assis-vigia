// Confere se todo texto marcado com tr tem versão em inglês e se nada sobrou em en.js: node testes/idiomas.js
const fs = require('fs'), D = __dirname + '/../assis_vigia/', src = fs.readFileSync(D + 'web/app.js', 'utf8'), EN = new Function(fs.readFileSync(D + 'web/en.js', 'utf8') + 'return EN')();
const keys = new Set(); let bad = 0; const fail = (...a) => { bad++; console.log('FALHA', ...a) };
function tpl(i) { // i: logo depois da crase; devolve [chave, posição depois da crase final]
  let k = '', n = 0;
  for (; src[i] != '`'; i++) {
    if (src[i] == '\\') { k += src[++i]; continue }
    if (src[i] != '$' || src[i + 1] != '{') { k += src[i]; continue }
    k += `{${n++}}`; i += 2;
    for (let d = 1; ; i++) { if (src[i] == '`') i = tpl(i + 1)[1] - 1; else if (src[i] == "'") { while (src[++i] != "'") if (src[i] == '\\') i++ } else if (src[i] == '{') d++; else if (src[i] == '}' && !--d) break }
  }
  return [k, i + 1];
}
for (const m of src.matchAll(/\btr`/g)) if (src.slice(src.lastIndexOf('\n', m.index), m.index).indexOf('/*') < 0) keys.add(tpl(m.index + 3)[0]);
const nums = s => [...new Set(s.match(/\{\d+\}/g) || [])];
for (const k of keys) if (!(k in EN)) fail('sem inglês:', k); else if (nums(EN[k]).some(x => !nums(k).includes(x))) fail('valor a mais:', EN[k]);
for (const k in EN) if (!keys.has(k)) fail('não é mais usado:', k);
const py = fs.readFileSync(D + 'app.py', 'utf8'), dict = py.slice(py.indexOf('EN = {'), py.indexOf('STANDARD ='));
for (const m of py.matchAll(/\btr\(("(?:[^"\\]|\\.)*")/g)) if (!dict.includes(m[1] + ': "')) fail('app.py sem inglês:', m[1]);
console.log(`${keys.size} textos na tela, falhas: ${bad}`); process.exit(bad ? 1 : 0);
