/** @import { Request } from 'express' */
/** @import { RepositorioDeProfissionais } from '../profissionais/repositorio-de-profissionais' */
/** @import { CorpoDaRequisicao, DadosDoAgendamento } from '../tipos' */
const { exigirDataIso, exigirHoraMinuto, exigirPreenchido, inteiroOuNulo, textoOuNulo } = require('../comum/campos-da-requisicao');
const { ErroHttp } = require('../comum/erro-http');

/** @param {CorpoDaRequisicao} corpo @param {RepositorioDeProfissionais} profissionais @returns {DadosDoAgendamento} */
function validarAgendamento(corpo, profissionais) {
  const paciente = exigirPreenchido(textoOuNulo(corpo.paciente, 120), 'o nome do paciente');
  const profissionalId = exigirPreenchido(inteiroOuNulo(corpo.profissional_id), 'o profissional');
  const data = exigirDataIso(exigirPreenchido(textoOuNulo(corpo.data, 10), 'a data'));
  const hora = exigirHoraMinuto(exigirPreenchido(textoOuNulo(corpo.hora, 5), 'o horário'));
  const profissional = profissionais.buscarPorId(profissionalId);
  if (!profissional) throw new ErroHttp(400, `Profissional não encontrado (id ${profissionalId}).`);
  return {
    paciente, data, hora, profissional_id: profissionalId,
    // o consultório vem do cadastro do profissional e define a fila da senha no check-in
    consultorio_id: profissional.consultorio_id,
    telefone: textoOuNulo(corpo.telefone, 30), documento: textoOuNulo(corpo.documento, 30), observacoes: textoOuNulo(corpo.observacoes, 500),
  };
}

/**
 * `?data=` traz um dia; `?de=&ate=` traz um período (calendário).
 * @param {Request['query']} consulta
 * @param {string} hoje
 * @returns {{ de: string, ate: string, profissionalId: number | null }}
 */
function lerFiltroDeAgendamentos(consulta, hoje) {
  const dia = textoOuNulo(consulta.data, 10) ?? hoje;
  const inicio = textoOuNulo(consulta.de, 10);
  const fim = textoOuNulo(consulta.ate, 10);
  const [de, ate] = inicio && fim ? [inicio, fim] : [dia, dia];
  return { de: exigirDataIso(de), ate: exigirDataIso(ate), profissionalId: inteiroOuNulo(consulta.profissional_id) };
}

module.exports = { validarAgendamento, lerFiltroDeAgendamentos };
