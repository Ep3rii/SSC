const { diaDaSemanaDoIso } = require('../comum/datas-iso');

/** Manhã vai até antes do meio-dia; a partir dele é tarde. */
const MEIO_DIA = '12:00';

/**
 * Quem na lista de espera aceitaria este horário vago.
 * @param {{ profissional_id: number | null, periodo: string, dias_semana: string | null }} pedido dias_semana: "1,3" (0 = domingo), ou null para qualquer dia
 * @param {{ profissional_id: number, data: string, hora: string }} horario
 * @returns {boolean}
 */
function combinaComOHorario({ profissional_id: profissionalId, periodo, dias_semana: diasDaSemana }, horario) {
  if (profissionalId !== null && profissionalId !== horario.profissional_id) return false;
  if (periodo === 'manha' && horario.hora >= MEIO_DIA) return false;
  if (periodo === 'tarde' && horario.hora < MEIO_DIA) return false;
  return !diasDaSemana || diasDaSemana.split(',').map(Number).includes(diaDaSemanaDoIso(horario.data));
}

module.exports = { combinaComOHorario };
