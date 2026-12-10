// O mesmo escape de web/shared/escapar-html.js, para o HTML montado no servidor (páginas do "Sobre o SSC").

/** @type {Record<string, string>} */
const ENTIDADES_HTML = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** @param {unknown} valor @returns {string} texto que nunca vira marcação */
function escaparHtml(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, (caractere) => ENTIDADES_HTML[caractere]);
}

module.exports = { escaparHtml };
