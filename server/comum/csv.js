// CSV que o Excel brasileiro abre direto: separador ";", texto entre aspas e marca BOM para os acentos.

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

/** @param {unknown[]} valores @returns {string} */
const linhaCsv = (valores) => valores.map(campoCsv).join(';');

/** @param {string[]} linhas já montadas com linhaCsv @returns {string} */
const documentoCsv = (linhas) => BOM_UTF8 + linhas.join('\r\n');

module.exports = { campoCsv, linhaCsv, documentoCsv };
