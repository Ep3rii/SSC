/**
 * O bloqueio vale do primeiro ao último dia; sem horas, o dia inteiro; com horas, de hora_inicio até antes de hora_fim.
 * @param {{ data_inicio: string, data_fim: string, hora_inicio: string | null, hora_fim: string | null }} bloqueio
 * @param {string} data AAAA-MM-DD
 * @param {string | null} hora hh:mm, ou null para saber se o dia tem algum bloqueio
 * @returns {boolean}
 */
function bloqueioCobre({ data_inicio: inicio, data_fim: fim, hora_inicio: horaInicio, hora_fim: horaFim }, data, hora) {
  if (data < inicio || data > fim) return false;
  if (!horaInicio || !horaFim || hora === null) return true;
  return hora >= horaInicio && hora < horaFim;
}

module.exports = { bloqueioCobre };
