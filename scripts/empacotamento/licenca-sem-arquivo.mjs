// Pacote do npm sem arquivo LICENSE (ex.: qrcode-generator): o aviso de copyright vem do cabeçalho do código e,
// sendo MIT, acompanha o texto completo da licença, que a MIT exige reproduzir ao redistribuir.
import fs from 'node:fs';
import path from 'node:path';

const TEXTO_DA_MIT = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

/** @param {string} pasta do pacote @param {{ main?: string }} pacote @returns {string[]} as linhas "Copyright ..." do cabeçalho */
function avisosDeCopyright(pasta, pacote) {
  const principal = path.join(pasta, pacote.main || 'index.js');
  if (!fs.existsSync(principal)) return [];
  const cabecalho = fs.readFileSync(principal, 'utf8').slice(0, 4000);
  return [...cabecalho.matchAll(/Copyright[^\n]*/gi)].map(([linha]) => linha.replace(/\s*\*\/\s*$/, '').trim());
}

/** @param {string} pasta @param {{ license?: string, main?: string }} pacote @returns {string} o texto do aviso */
export function licencaSemArquivo(pasta, pacote) {
  const avisos = avisosDeCopyright(pasta, pacote);
  const copyright = avisos.length ? `${avisos.join('\n')}\n\n` : '';
  if (pacote.license === 'MIT') return `MIT License\n\n${copyright}${TEXTO_DA_MIT}`;
  return `${copyright}Licença: ${pacote.license}`;
}
