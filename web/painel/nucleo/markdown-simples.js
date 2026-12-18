// Markdown simples em HTML seguro: as notas de cada versão (GitHub Releases) e os Termos de Licença da versão nova
// no "Atualizar agora". Primeiro tudo é escapado; só depois títulos, citações, listas, **negrito** e `código` viram
// HTML. Links viram só o texto deles: nenhum HTML nem endereço de fora chega à página.
import { escaparHtml } from '../../shared/escapar-html.js';

/** @param {string} linha já escapada @returns {string} */
const destaques = (linha) => linha
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/`([^`]+)`/g, '<code>$1</code>');

/** Do mais específico ao mais geral: "### " antes de "## " antes de "# ". */
const TITULOS = [['### ', 'h4'], ['## ', 'h3'], ['# ', 'h3']];

/** @param {string} bruta uma linha do Markdown @returns {{ item: boolean, html: string }} */
function blocoDaLinha(bruta) {
  const linha = destaques(escaparHtml(bruta.trim()));
  const item = linha.match(/^[-*] (.*)$/);
  if (item) return { item: true, html: `<li>${item[1]}</li>` };
  const titulo = TITULOS.find(([marca]) => linha.startsWith(marca));
  if (titulo) return { item: false, html: `<${titulo[1]}>${linha.slice(titulo[0].length)}</${titulo[1]}>` };
  // "> " já escapado vira "&gt; "
  if (linha.startsWith('&gt; ')) return { item: false, html: `<p class="citacao">${linha.slice(5)}</p>` };
  return { item: false, html: linha ? `<p>${linha}</p>` : '' };
}

/** @param {string} markdown @returns {string} */
export function markdownSimplesEmHtml(markdown) {
  /** @type {string[]} */
  const partes = [];
  let dentroDaLista = false;
  for (const bruta of String(markdown).split(/\r?\n/)) {
    const { item, html } = blocoDaLinha(bruta);
    // itens seguidos formam uma lista só
    if (item !== dentroDaLista) partes.push(item ? '<ul>' : '</ul>');
    dentroDaLista = item;
    partes.push(html);
  }
  if (dentroDaLista) partes.push('</ul>');
  return partes.join('');
}
