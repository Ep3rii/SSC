// CSV: texto entre aspas quando precisa e marca BOM para os acentos. O separador padrão é ";", o que o Excel
// brasileiro abre direto; dados para importar em outro sistema usam "," (o padrão RFC 4180).

/** Sem a marca BOM o Excel abre os acentos errados. */
const BOM_UTF8 = '\uFEFF';
const INICIO_DE_FORMULA = /^[=+\-@\t\r]/;

/** @param {unknown} valor @returns {string} */
function campoCsv(valor) {
  const texto = String(valor ?? '');
  // o Excel executaria como fórmula um texto iniciado por = + - @
  const seguro = INICIO_DE_FORMULA.test(texto) ? `'${texto}` : texto;
  return `"${seguro.replace(/"/g, '""')}"`;
}

/** @param {unknown[]} valores @param {string} [separador] @returns {string} */
const linhaCsv = (valores, separador = ';') => valores.map(campoCsv).join(separador);

/**
 * Para importar: aspas só quando o valor tem separador, aspas ou quebra de linha (RFC 4180).
 * @param {unknown[]} valores
 * @returns {string}
 */
const linhaCsvPadrao = (valores) => valores.map((valor) => {
  const texto = campoCsv(valor).slice(1, -1);
  return /[",\r\n]/.test(texto) ? `"${texto}"` : texto;
}).join(',');

/** @param {string[]} linhas já montadas com linhaCsv @returns {string} */
const documentoCsv = (linhas) => BOM_UTF8 + linhas.join('\r\n');

module.exports = { BOM_UTF8, campoCsv, linhaCsv, linhaCsvPadrao, documentoCsv };
