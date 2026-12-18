const { dataLocal } = require('./data-hora-local');

/**
 * O dia a que uma senha pertence. Numa clínica que atende de madrugada, o dia de atendimento começa, por exemplo, às
 * 06:00: uma senha tirada às 02:00 do dia 19 é do dia 18, a fila não some à meia-noite e a numeração não recomeça.
 * Com "00:00" (o padrão) é o próprio dia do calendário. Mesmo cálculo em web/shared/dia-de-atendimento.js.
 * @param {Date} instante @param {string} inicioDoDia HH:MM
 * @returns {string} AAAA-MM-DD
 */
function diaDeAtendimento(instante, inicioDoDia) {
  const [horas, minutos] = String(inicioDoDia || '00:00').split(':').map(Number);
  const deslocamentoMs = ((horas || 0) * 60 + (minutos || 0)) * 60_000;
  return dataLocal(new Date(instante.getTime() - deslocamentoMs));
}

module.exports = { diaDeAtendimento };
