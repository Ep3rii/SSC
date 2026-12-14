/** @import { CorpoDaRequisicao, DadosDoTipoDeSenha } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');
const { exigirPreenchido, situacaoAtivo, textoOuNulo } = require('../comum/campos-da-requisicao');
const { CORES_DOS_TIPOS } = require('./cores-dos-tipos');

/** C abre as senhas de consultório (C001), emitidas pelo painel. */
const LETRA_DO_CONSULTORIO = 'C';
const ORDEM_MAXIMA = 99;

/**
 * O prefixo do código: 1 ou 2 letras (E001, EX001). Só letras: com um número, "A1" + "001" viraria "A1001".
 * @param {unknown} valor @returns {string}
 */
function exigirLetra(valor) {
  const letra = String(valor ?? '').trim().toUpperCase();
  if (!/^[A-Z]{1,2}$/.test(letra)) throw new ErroHttp(400, `Prefixo inválido: recebido "${String(valor ?? '').slice(0, 10)}", esperadas 1 ou 2 letras de A a Z (ex.: E ou EX).`);
  if (letra === LETRA_DO_CONSULTORIO) throw new ErroHttp(400, 'O prefixo C é das senhas de consultório: escolha outro.');
  return letra;
}

/** @param {unknown} valor @returns {number} */
function ordemNoTotem(valor) {
  const ordem = Number(valor ?? 0);
  return Number.isInteger(ordem) && ordem >= 0 && ordem <= ORDEM_MAXIMA ? ordem : 0;
}

/** Vazia = automática. Só cores da lista: o valor vai para o estilo do botão do totem. @param {unknown} valor @returns {string | null} */
function corDaLista(valor) {
  const cor = String(valor ?? '').trim().toUpperCase();
  if (!cor) return null;
  if (CORES_DOS_TIPOS.some((opcao) => opcao.cor === cor)) return cor;
  throw new ErroHttp(400, `Cor inválida para o tipo de senha: recebido "${String(valor).slice(0, 20)}", esperada uma das cores da lista.`);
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
    cor: corDaLista(corpo.cor),
  };
}

module.exports = { validarTipoDeSenha };
