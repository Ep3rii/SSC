// Feriados nacionais sugeridos: só os de data fixa, que valem "todo ano". Os que mudam de data (Carnaval,
// Sexta-feira Santa, Corpus Christi) e os estaduais e municipais a clínica marca no calendário.

/** @typedef {{ data: string, descricao: string, todo_ano: boolean }} FeriadoSugerido */

/** [MM-DD, descrição] */
const FERIADOS_FIXOS = [
  ['01-01', 'Confraternização Universal'], ['04-21', 'Tiradentes'], ['05-01', 'Dia do Trabalho'], ['09-07', 'Independência do Brasil'],
  ['10-12', 'Nossa Senhora Aparecida'], ['11-02', 'Finados'], ['11-15', 'Proclamação da República'],
  ['11-20', 'Dia Nacional de Zumbi e da Consciência Negra'], ['12-25', 'Natal'],
];

/** O ano só dá a data guardada: "todo ano" vale pelo dia e mês. @param {number} ano @returns {FeriadoSugerido[]} em ordem de data */
const feriadosNacionaisFixos = (ano) => FERIADOS_FIXOS.map(([diaDoMes, descricao]) => ({ data: `${ano}-${diaDoMes}`, descricao, todo_ano: true }));

module.exports = { feriadosNacionaisFixos };
