/** @import { RepositorioDeProfissionais } from '../profissionais/repositorio-de-profissionais' */
/** @import { CorpoDaRequisicao, DadosDoPedidoDeEspera } from '../tipos' */
const { exigirOpcao, exigirPreenchido, inteiroOuNulo, textoOuNulo } = require('../comum/campos-da-requisicao');
const { ErroHttp } = require('../comum/erro-http');

const PERIODOS = /** @type {const} */ (['qualquer', 'manha', 'tarde']);

/** [1, 3] vira "1,3" (0 = domingo); nenhum dia ou todos = qualquer dia (null). @param {unknown} dias @returns {string | null} */
function diasDaSemana(dias) {
  if (dias === undefined || dias === null || dias === '') return null;
  if (!Array.isArray(dias)) throw new ErroHttp(400, 'Dias da semana: envie uma lista de 0 (domingo) a 6 (sábado).');
  const escolhidos = [...new Set(dias.map(Number))].sort();
  if (escolhidos.some((dia) => !Number.isInteger(dia) || dia < 0 || dia > 6)) {
    throw new ErroHttp(400, `Dias da semana inválidos: recebido ${JSON.stringify(dias).slice(0, 40)}, esperado números de 0 a 6.`);
  }
  return escolhidos.length && escolhidos.length < 7 ? escolhidos.join(',') : null;
}

/** @param {CorpoDaRequisicao} corpo @param {RepositorioDeProfissionais} profissionais @returns {DadosDoPedidoDeEspera} */
function validarPedidoDeEspera(corpo, profissionais) {
  const profissionalId = inteiroOuNulo(corpo.profissional_id);
  if (profissionalId !== null && !profissionais.buscarPorId(profissionalId)) throw new ErroHttp(400, `Profissional não encontrado (id ${profissionalId}).`);
  return {
    paciente: exigirPreenchido(textoOuNulo(corpo.paciente, 120), 'o nome do paciente'),
    telefone: textoOuNulo(corpo.telefone, 30),
    profissional_id: profissionalId,
    periodo: exigirOpcao(corpo.periodo ?? 'qualquer', PERIODOS, 'Período'),
    dias_semana: diasDaSemana(corpo.dias_semana),
    observacoes: textoOuNulo(corpo.observacoes, 500),
  };
}

module.exports = { validarPedidoDeEspera };
