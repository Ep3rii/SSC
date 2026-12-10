/** @import { CorpoDaRequisicao, DadosDoDiaSemAtendimento } from '../tipos' */
const { exigirDataIso, exigirPreenchido, textoOuNulo } = require('../comum/campos-da-requisicao');

/** @param {CorpoDaRequisicao} corpo @returns {DadosDoDiaSemAtendimento} */
function validarDiaSemAtendimento(corpo) {
  return {
    data: exigirDataIso(exigirPreenchido(textoOuNulo(corpo.data, 10), 'a data')),
    descricao: exigirPreenchido(textoOuNulo(corpo.descricao, 80), 'a descrição (ex.: Natal)'),
    todo_ano: corpo.todo_ano === true || corpo.todo_ano === 1 ? 1 : 0,
  };
}

module.exports = { validarDiaSemAtendimento };
