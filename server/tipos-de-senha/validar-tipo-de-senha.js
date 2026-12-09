/** @import { CorpoDaRequisicao, DadosDoTipoDeSenha } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');
const { exigirPreenchido, situacaoAtivo, textoOuNulo } = require('../comum/campos-da-requisicao');

/** C abre as senhas de consultório (C001), emitidas pelo painel. */
const LETRA_DO_CONSULTORIO = 'C';
const ORDEM_MAXIMA = 99;

/** @param {unknown} valor @returns {string} */
function exigirLetra(valor) {
  const letra = String(valor ?? '').trim().toUpperCase();
  if (!/^[A-Z]$/.test(letra)) throw new ErroHttp(400, `Letra inválida: recebido "${String(valor ?? '')}", esperada uma letra de A a Z.`);
  if (letra === LETRA_DO_CONSULTORIO) throw new ErroHttp(400, 'A letra C é das senhas de consultório: escolha outra.');
  return letra;
}

/** @param {unknown} valor @returns {number} */
function ordemNoTotem(valor) {
  const ordem = Number(valor ?? 0);
  return Number.isInteger(ordem) && ordem >= 0 && ordem <= ORDEM_MAXIMA ? ordem : 0;
}

/** @param {CorpoDaRequisicao} corpo @returns {DadosDoTipoDeSenha} */
function validarTipoDeSenha(corpo) {
  return {
    nome: exigirPreenchido(textoOuNulo(corpo.nome, 40), 'o nome'),
    letra: exigirLetra(corpo.letra),
    descricao: textoOuNulo(corpo.descricao, 120),
    preferencial: corpo.preferencial === true || corpo.preferencial === 1 || corpo.preferencial === '1' ? 1 : 0,
    ativo: situacaoAtivo(corpo.ativo),
    ordem: ordemNoTotem(corpo.ordem),
  };
}

module.exports = { validarTipoDeSenha };
