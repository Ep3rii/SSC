/** @import { CorpoDaRequisicao } from '../tipos' */
const { ErroHttp } = require('./erro-http');

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const HORA_MINUTO = /^([01]\d|2[0-3]):[0-5]\d$/;
const TAMANHO_MAXIMO_NO_ERRO = 40;

/** @param {{ body?: unknown }} requisicao @returns {CorpoDaRequisicao} */
function corpoDaRequisicao(requisicao) {
  return /** @type {CorpoDaRequisicao} */ (requisicao.body ?? {});
}

/** @param {unknown} valor @param {number} tamanhoMaximo @returns {string | null} */
function textoOuNulo(valor, tamanhoMaximo) {
  if (valor === undefined || valor === null) return null;
  return String(valor).trim().slice(0, tamanhoMaximo) || null;
}

/** @param {unknown} valor @returns {number | null} */
function inteiroOuNulo(valor) {
  const numero = Number.parseInt(String(valor ?? ''), 10);
  return Number.isNaN(numero) ? null : numero;
}

/** Só `false` e `0` desativam: cadastro sem o campo continua ativo. @param {unknown} valor @returns {0 | 1} */
function situacaoAtivo(valor) {
  return valor === false || valor === 0 ? 0 : 1;
}

/**
 * @template T
 * @param {T | null | undefined} valor
 * @param {string} nomeDoCampo com artigo, ex.: "o nome"
 * @returns {T}
 */
function exigirPreenchido(valor, nomeDoCampo) {
  if (valor === null || valor === undefined) throw new ErroHttp(400, `Informe ${nomeDoCampo}.`);
  return valor;
}

/** @param {unknown} valor @returns {string} */
function valorParaMensagem(valor) {
  return `"${String(valor ?? '').slice(0, TAMANHO_MAXIMO_NO_ERRO)}"`;
}

/** @param {string} valor @returns {string} */
function exigirDataIso(valor) {
  if (DATA_ISO.test(valor)) return valor;
  throw new ErroHttp(400, `Data inválida: recebido ${valorParaMensagem(valor)}, esperado AAAA-MM-DD.`);
}

/** @param {unknown} valor @returns {string} */
function exigirHoraMinuto(valor) {
  if (typeof valor === 'string' && HORA_MINUTO.test(valor)) return valor;
  throw new ErroHttp(400, `Horário inválido: recebido ${valorParaMensagem(valor)}, esperado HH:MM.`);
}

/**
 * @template {string | number} T
 * @param {unknown} valor
 * @param {readonly T[]} opcoes
 * @param {string} nomeDoCampo
 * @returns {T}
 */
function exigirOpcao(valor, opcoes, nomeDoCampo) {
  const encontrada = opcoes.find((opcao) => String(opcao) === String(valor));
  if (encontrada !== undefined) return encontrada;
  throw new ErroHttp(400, `${nomeDoCampo}: valor ${valorParaMensagem(valor)} inválido, use ${opcoes.join(', ')}.`);
}

module.exports = {
  corpoDaRequisicao, textoOuNulo, inteiroOuNulo, situacaoAtivo, exigirPreenchido, exigirDataIso, exigirHoraMinuto, exigirOpcao,
};
