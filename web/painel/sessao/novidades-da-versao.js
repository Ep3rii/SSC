// As notas de cada versão (GitHub Releases) vêm em Markdown simples. Primeiro tudo é escapado; só depois
// títulos, listas, **negrito** e `código` viram HTML. Nenhum HTML de fora chega à página.
import { escaparHtml } from '../../shared/escapar-html.js';

/** @param {string} linha já escapada @returns {string} */
const destaques = (linha) => linha.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');

/** @param {string} bruta uma linha do Markdown @returns {{ item: boolean, html: string }} */
function blocoDaLinha(bruta) {
  const linha = destaques(escaparHtml(bruta.trim()));
  const item = linha.match(/^[-*] (.*)$/);
  if (item) return { item: true, html: `<li>${item[1]}</li>` };
  if (linha.startsWith('### ')) return { item: false, html: `<h4>${linha.slice(4)}</h4>` };
  if (linha.startsWith('## ')) return { item: false, html: `<h3>${linha.slice(3)}</h3>` };
  return { item: false, html: linha ? `<p>${linha}</p>` : '' };
}

/** @param {string} markdown @returns {string} */
export function novidadesEmHtml(markdown) {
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
