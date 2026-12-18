// Leitura mínima de uma fonte WOFF (TrueType por dentro): as tabelas e o contorno de cada letra. Só o necessário para
// gerar os contornos da Lexend que o servidor usa ao desenhar o código da senha impressa (gerar-contornos-da-lexend.mjs).
import zlib from 'node:zlib';

/** @typedef {{ x: number, y: number, naCurva: boolean }} PontoDoContorno */
/** @typedef {{ avanco: number, contornos: PontoDoContorno[][] }} Glifo */

/**
 * As tabelas do WOFF, já descomprimidas (cada uma vem em zlib quando ficou menor assim).
 * @param {Buffer} woff @returns {Map<string, Buffer>}
 */
export function tabelasDoWoff(woff) {
  if (woff.toString('latin1', 0, 4) !== 'wOFF') throw new Error(`Fonte inválida: esperado um arquivo WOFF, começa com "${woff.toString('latin1', 0, 4)}".`);
  const tabelas = new Map();
  for (let indice = 0; indice < woff.readUInt16BE(12); indice += 1) {
    const entrada = 44 + indice * 20;
    const [deslocamento, comprimida, original] = [woff.readUInt32BE(entrada + 4), woff.readUInt32BE(entrada + 8), woff.readUInt32BE(entrada + 12)];
    const bruta = woff.subarray(deslocamento, deslocamento + comprimida);
    tabelas.set(woff.toString('latin1', entrada, entrada + 4), comprimida < original ? zlib.inflateSync(bruta) : bruta);
  }
  return tabelas;
}

/** @param {Map<string, Buffer>} tabelas @param {string} nome @returns {Buffer} */
function tabela(tabelas, nome) {
  const encontrada = tabelas.get(nome);
  if (!encontrada) throw new Error(`Tabela "${nome}" ausente na fonte: esperada numa fonte TrueType.`);
  return encontrada;
}

/**
 * O glifo de cada caractere, pelo cmap formato 4 (o do Unicode básico, que tem as letras e os números).
 * @param {Map<string, Buffer>} tabelas @param {number} caractere código Unicode @returns {number} 0 se a fonte não o tem
 */
export function glifoDoCaractere(tabelas, caractere) {
  const cmap = tabela(tabelas, 'cmap');
  for (let indice = 0; indice < cmap.readUInt16BE(2); indice += 1) {
    const inicio = cmap.readUInt32BE(4 + indice * 8 + 4);
    if (cmap.readUInt16BE(inicio) === 4) return glifoNoFormato4(cmap, inicio, caractere);
  }
  throw new Error('A fonte não tem cmap no formato 4: esperado o mapa do Unicode básico.');
}

/** @param {Buffer} cmap @param {number} inicio @param {number} caractere @returns {number} */
function glifoNoFormato4(cmap, inicio, caractere) {
  const segmentos = cmap.readUInt16BE(inicio + 6) / 2;
  const [fins, comecos, deltas, deslocamentos] = [14, 16 + segmentos * 2, 16 + segmentos * 4, 16 + segmentos * 6].map((p) => inicio + p);
  for (let s = 0; s < segmentos; s += 1) {
    if (caractere > cmap.readUInt16BE(fins + s * 2) || caractere < cmap.readUInt16BE(comecos + s * 2)) continue;
    const delta = cmap.readInt16BE(deltas + s * 2);
    const deslocamento = cmap.readUInt16BE(deslocamentos + s * 2);
    if (deslocamento === 0) return (caractere + delta) & 0xffff;
    const glifo = cmap.readUInt16BE(deslocamentos + s * 2 + deslocamento + (caractere - cmap.readUInt16BE(comecos + s * 2)) * 2);
    return glifo === 0 ? 0 : (glifo + delta) & 0xffff;
  }
  return 0;
}

/** @param {Map<string, Buffer>} tabelas @returns {{ unidadesPorEm: number, ascendente: number, descendente: number }} */
export function medidasDaFonte(tabelas) {
  const [head, hhea] = [tabela(tabelas, 'head'), tabela(tabelas, 'hhea')];
  return { unidadesPorEm: head.readUInt16BE(18), ascendente: hhea.readInt16BE(4), descendente: hhea.readInt16BE(6) };
}

/** @param {Map<string, Buffer>} tabelas @param {number} glifo @returns {number} o avanço horizontal, em unidades da fonte */
function avancoDoGlifo(tabelas, glifo) {
  const metricas = tabela(tabelas, 'hhea').readUInt16BE(34);
  return tabela(tabelas, 'hmtx').readUInt16BE(Math.min(glifo, metricas - 1) * 4);
}

/** @param {Map<string, Buffer>} tabelas @param {number} glifo @returns {[number, number]} início e fim no glyf */
function trechoNoGlyf(tabelas, glifo) {
  const loca = tabela(tabelas, 'loca');
  if (tabela(tabelas, 'head').readInt16BE(50) === 0) return [loca.readUInt16BE(glifo * 2) * 2, loca.readUInt16BE(glifo * 2 + 2) * 2];
  return [loca.readUInt32BE(glifo * 4), loca.readUInt32BE(glifo * 4 + 4)];
}

/**
 * O contorno de um glifo simples (letras e números da Lexend não são compostos).
 * @param {Map<string, Buffer>} tabelas @param {number} glifo @returns {Glifo}
 */
export function lerGlifo(tabelas, glifo) {
  const [inicio, fim] = trechoNoGlyf(tabelas, glifo);
  const avanco = avancoDoGlifo(tabelas, glifo);
  if (fim === inicio) return { avanco, contornos: [] };
  const dados = tabela(tabelas, 'glyf').subarray(inicio, fim);
  const quantos = dados.readInt16BE(0);
  if (quantos < 0) throw new Error(`Glifo ${glifo} é composto: esperados só glifos simples (letras e números).`);
  const finais = Array.from({ length: quantos }, (_, c) => dados.readUInt16BE(10 + c * 2));
  const pontos = lerPontos(dados, 10 + quantos * 2, (finais.at(-1) ?? -1) + 1);
  return { avanco, contornos: finais.map((final, c) => pontos.slice(c === 0 ? 0 : finais[c - 1] + 1, final + 1)) };
}

/**
 * Bandeiras (com repetição) e coordenadas relativas, em 1 ou 2 bytes conforme as bandeiras.
 * @param {Buffer} dados @param {number} posicao logo depois dos fins de contorno @param {number} total de pontos
 * @returns {PontoDoContorno[]}
 */
function lerPontos(dados, posicao, total) {
  let cursor = posicao + 2 + dados.readUInt16BE(posicao);
  /** @type {number[]} */
  const bandeiras = [];
  while (bandeiras.length < total) {
    const bandeira = dados[cursor++];
    bandeiras.push(bandeira);
    // bandeira 8: repete-se tantas vezes quanto o byte seguinte
    if (bandeira & 8) bandeiras.push(...new Array(dados[cursor++]).fill(bandeira));
  }
  /** @param {number} bandeira @param {number} curto bit de 1 byte @param {number} mesmo bit de "igual/positivo" @returns {number} */
  const variacao = (bandeira, curto, mesmo) => {
    if (bandeira & curto) return (bandeira & mesmo ? 1 : -1) * dados[cursor++];
    if (bandeira & mesmo) return 0;
    cursor += 2;
    return dados.readInt16BE(cursor - 2);
  };
  /** @param {number} curto @param {number} mesmo @returns {number[]} as coordenadas absolutas */
  const coordenadas = (curto, mesmo) => {
    let valor = 0;
    return bandeiras.map((bandeira) => (valor += variacao(bandeira, curto, mesmo)));
  };
  const xs = coordenadas(2, 16);
  const ys = coordenadas(4, 32);
  return bandeiras.map((bandeira, p) => ({ x: xs[p], y: ys[p], naCurva: (bandeira & 1) === 1 }));
}
