// Converte os documentos do SSC (Termos, Privacidade), escritos em Markdown simples, em HTML para as páginas do
// "Sobre o SSC". Só o que esses documentos usam: títulos, parágrafos, listas (com subitens), tabelas, citações,
// blocos de código, negrito, itálico, código e links. Todo o texto é escapado antes: nada dele vira marcação.
const { escaparHtml } = require('../comum/escapar-html');

/** Documentos do SSC citados nos textos viram as páginas do Sobre; outros caminhos ficam só como texto. @type {[RegExp, string][]} */
const PAGINAS_DOS_DOCUMENTOS = [[/(^|\/)TERMOS-DE-LICENCA\.md$/, '/sobre/termos'], [/(^|\/)PRIVACIDADE-LGPD\.md$/, '/sobre/privacidade']];

const TITULO = /^(#{1,6})\s+(.*)$/;
const ITEM_DE_LISTA = /^(\s*)([-*]|\d+\.)\s+(.*)$/;
const SEPARADOR_DA_TABELA = /^\|[\s:|-]+\|$/;

/** @param {string} texto @param {string} endereco @returns {string} */
function link(texto, endereco) {
  if (/^https?:\/\//.test(endereco)) return `<a href="${endereco}" rel="noopener" target="_blank">${texto}</a>`;
  const pagina = PAGINAS_DOS_DOCUMENTOS.find(([padrao]) => padrao.test(endereco));
  return pagina ? `<a href="${pagina[1]}">${texto}</a>` : texto;
}

/** Negrito, itálico, código e links, num texto já escapado. @param {string} linha @returns {string} */
function formatarNaLinha(linha) {
  /** @type {string[]} */
  const codigos = [];
  // o código é guardado antes (marcado com um caractere de uso privado): dentro dele, asteriscos e colchetes são texto
  const semCodigo = escaparHtml(linha).replace(/`([^`]+)`/g, (_, codigo) => `\uE000${codigos.push(`<code>${codigo}</code>`) - 1}\uE000`);
  return semCodigo
    // o endereço pode ter um par de parênteses dentro (ex.: javascript:alert(1), que vira só texto)
    .replace(/\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g, (_, texto, endereco) => link(texto, endereco))
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?![*\w])/g, '$1<em>$2</em>')
    .replace(/\uE000(\d+)\uE000/g, (_, posicao) => codigos[Number(posicao)]);
}

/** @param {string} linha @returns {string[]} */
const celulas = (linha) => linha.replace(/^\||\|$/g, '').split('|').map((celula) => formatarNaLinha(celula.trim()));

/** @param {string[]} linhas da tabela, a segunda é o separador @returns {string} */
function tabela(linhas) {
  const [cabecalho, , ...corpo] = linhas;
  const linhaDe = (/** @type {string} */ marca, /** @type {string} */ linha) => `<tr>${celulas(linha).map((celula) => `<${marca}>${celula}</${marca}>`).join('')}</tr>`;
  return `<table><thead>${linhaDe('th', cabecalho)}</thead><tbody>${corpo.map((linha) => linhaDe('td', linha)).join('')}</tbody></table>`;
}

/** @typedef {{ nivel: number, ordenada: boolean, texto: string }} ItemDaLista */

/** @param {ItemDaLista[]} itens @param {number} inicio @returns {{ html: string, fim: number }} a lista desse nível e onde ela acaba */
function lista(itens, inicio) {
  const { nivel, ordenada } = itens[inicio];
  let html = '';
  let posicao = inicio;
  while (posicao < itens.length && itens[posicao].nivel === nivel) {
    let conteudo = formatarNaLinha(itens[posicao].texto);
    posicao += 1;
    if (posicao < itens.length && itens[posicao].nivel > nivel) {
      const subitens = lista(itens, posicao);
      conteudo += subitens.html;
      posicao = subitens.fim;
    }
    html += `<li>${conteudo}</li>`;
  }
  const marca = ordenada ? 'ol' : 'ul';
  return { html: `<${marca}>${html}</${marca}>`, fim: posicao };
}

/** @param {string[]} linhas @returns {string} */
function blocoDeLista(linhas) {
  const itens = linhas.map((linha) => {
    const [, recuo, marcador, texto] = /** @type {RegExpMatchArray} */ (linha.match(ITEM_DE_LISTA));
    return { nivel: Math.floor(recuo.length / 2), ordenada: /\d/.test(marcador), texto };
  });
  return lista(itens, 0).html;
}

/** @param {string[]} linhas @param {number} inicio @param {(linha: string) => boolean} continua @returns {string[]} */
function enquanto(linhas, inicio, continua) {
  let fim = inicio;
  while (fim < linhas.length && continua(linhas[fim])) fim += 1;
  return linhas.slice(inicio, fim);
}

/**
 * Lê o bloco que começa na linha e devolve o HTML dele e quantas linhas ocupou.
 * @param {string[]} linhas @param {number} inicio @returns {{ html: string, usadas: number }}
 */
function proximoBloco(linhas, inicio) {
  const linha = linhas[inicio];
  const titulo = linha.match(TITULO);
  if (titulo) return { html: `<h${titulo[1].length}>${formatarNaLinha(titulo[2])}</h${titulo[1].length}>`, usadas: 1 };
  if (linha.startsWith('```')) {
    const codigo = enquanto(linhas, inicio + 1, (atual) => !atual.startsWith('```'));
    return { html: `<pre><code>${escaparHtml(codigo.join('\n'))}</code></pre>`, usadas: codigo.length + 2 };
  }
  if (linha.startsWith('|') && SEPARADOR_DA_TABELA.test(linhas[inicio + 1] ?? '')) {
    const linhasDaTabela = enquanto(linhas, inicio, (atual) => atual.startsWith('|'));
    return { html: tabela(linhasDaTabela), usadas: linhasDaTabela.length };
  }
  if (linha.startsWith('>')) {
    const citacao = enquanto(linhas, inicio, (atual) => atual.startsWith('>'));
    return { html: `<blockquote>${textoEmHtml(citacao.map((atual) => atual.replace(/^>\s?/, '')).join('\n'))}</blockquote>`, usadas: citacao.length };
  }
  if (ITEM_DE_LISTA.test(linha)) {
    const itens = enquanto(linhas, inicio, (atual) => ITEM_DE_LISTA.test(atual));
    return { html: blocoDeLista(itens), usadas: itens.length };
  }
  const paragrafo = enquanto(linhas, inicio, (atual) => atual.trim() !== '' && !TITULO.test(atual) && !ITEM_DE_LISTA.test(atual) && !atual.startsWith('|'));
  return { html: `<p>${formatarNaLinha(paragrafo.map((atual) => atual.trim()).join(' '))}</p>`, usadas: Math.max(1, paragrafo.length) };
}

/** @param {string} markdown @returns {string} HTML seguro, um bloco por linha */
function textoEmHtml(markdown) {
  const linhas = markdown.replace(/\r\n/g, '\n').split('\n');
  /** @type {string[]} */
  const blocos = [];
  let posicao = 0;
  while (posicao < linhas.length) {
    if (linhas[posicao].trim() === '' || /^---+$/.test(linhas[posicao])) {
      posicao += 1;
      continue;
    }
    const { html, usadas } = proximoBloco(linhas, posicao);
    blocos.push(html);
    posicao += usadas;
  }
  return blocos.join('\n');
}

module.exports = { textoEmHtml };
