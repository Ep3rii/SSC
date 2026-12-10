/** @import { Agendamento, ConsultaEmConflito } from '../tipos' */

/** O que o painel lista para a clínica remarcar. @param {Agendamento} consulta @returns {ConsultaEmConflito} */
const consultaEmConflito = ({ id, paciente, data, hora, profissional_nome: profissional }) => ({
  id, paciente, data, hora, profissional_nome: profissional ?? null,
});

module.exports = { consultaEmConflito };
