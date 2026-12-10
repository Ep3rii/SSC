/** @import { RepositorioDeProfissionais } from '../profissionais/repositorio-de-profissionais' */
/** @import { CorpoDaRequisicao, DadosDoBloqueio } from '../tipos' */
const { exigirDataIso, exigirHoraMinuto, exigirPreenchido, inteiroOuNulo, textoOuNulo } = require('../comum/campos-da-requisicao');
const { ErroHttp } = require('../comum/erro-http');

/** Férias longas cabem; mais que isso é engano de data. */
const MAXIMO_DE_DIAS_NO_BLOQUEIO = 366;

/** @param {CorpoDaRequisicao} corpo @returns {{ hora_inicio: string | null, hora_fim: string | null }} sem horas = o dia inteiro */
function horasDoBloqueio(corpo) {
  if (corpo.dia_inteiro !== false || (!corpo.hora_inicio && !corpo.hora_fim)) return { hora_inicio: null, hora_fim: null };
  const inicio = exigirHoraMinuto(corpo.hora_inicio);
  const fim = exigirHoraMinuto(corpo.hora_fim);
  if (fim <= inicio) throw new ErroHttp(400, `O fim do bloqueio (${fim}) deve ser depois do início (${inicio}).`);
  return { hora_inicio: inicio, hora_fim: fim };
}

/** @param {CorpoDaRequisicao} corpo @param {RepositorioDeProfissionais} profissionais @returns {DadosDoBloqueio} */
function validarBloqueio(corpo, profissionais) {
  const profissionalId = exigirPreenchido(inteiroOuNulo(corpo.profissional_id), 'o profissional');
  if (!profissionais.buscarPorId(profissionalId)) throw new ErroHttp(400, `Profissional não encontrado (id ${profissionalId}).`);
  const inicio = exigirDataIso(exigirPreenchido(textoOuNulo(corpo.data_inicio, 10), 'a data'));
  const fim = exigirDataIso(textoOuNulo(corpo.data_fim, 10) ?? inicio);
  if (fim < inicio) throw new ErroHttp(400, `O último dia do bloqueio (${fim}) não pode ser antes do primeiro (${inicio}).`);
  const dias = (Date.parse(fim) - Date.parse(inicio)) / 86_400_000;
  if (dias >= MAXIMO_DE_DIAS_NO_BLOQUEIO) throw new ErroHttp(400, `Bloqueio longo demais: ${dias + 1} dias, máximo ${MAXIMO_DE_DIAS_NO_BLOQUEIO}.`);
  return {
    profissional_id: profissionalId, data_inicio: inicio, data_fim: fim, ...horasDoBloqueio(corpo),
    motivo: exigirPreenchido(textoOuNulo(corpo.motivo, 80), 'o motivo (ex.: férias)'),
  };
}

module.exports = { validarBloqueio };
