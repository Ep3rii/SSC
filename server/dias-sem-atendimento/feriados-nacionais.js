// Feriados nacionais calculados sem internet: os de data fixa e os que dependem da Páscoa.
// Os estaduais e municipais a clínica cadastra à mão.
const { isoDaDataUtc, somarDiasAoIso } = require('../comum/datas-iso');

/** @typedef {{ data: string, descricao: string, todo_ano: boolean }} FeriadoSugerido */

/** Datas fixas: entram como "todo ano". [MM-DD, descrição] */
const FERIADOS_FIXOS = [
  ['01-01', 'Confraternização Universal'], ['04-21', 'Tiradentes'], ['05-01', 'Dia do Trabalho'], ['09-07', 'Independência do Brasil'],
  ['10-12', 'Nossa Senhora Aparecida'], ['11-02', 'Finados'], ['11-15', 'Proclamação da República'],
  ['11-20', 'Dia Nacional de Zumbi e da Consciência Negra'], ['12-25', 'Natal'],
];

/** Dias contados a partir do domingo de Páscoa. [deslocamento, descrição] */
const FERIADOS_MOVEIS = [[-48, 'Carnaval (segunda-feira)'], [-47, 'Carnaval (terça-feira)'], [-2, 'Sexta-feira Santa'], [60, 'Corpus Christi']];

/**
 * Algoritmo anônimo gregoriano (Meeus/Jones/Butcher), válido para qualquer ano do calendário gregoriano.
 * @param {number} ano @returns {string} AAAA-MM-DD
 */
function domingoDePascoa(ano) {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return isoDaDataUtc(new Date(Date.UTC(ano, mes - 1, dia)));
}

/** @param {number} ano @returns {FeriadoSugerido[]} em ordem de data */
function feriadosNacionais(ano) {
  const pascoa = domingoDePascoa(ano);
  /** @type {FeriadoSugerido[]} */
  const fixos = FERIADOS_FIXOS.map(([diaDoMes, descricao]) => ({ data: `${ano}-${diaDoMes}`, descricao, todo_ano: true }));
  /** @type {FeriadoSugerido[]} */
  const moveis = FERIADOS_MOVEIS.map(([dias, descricao]) => ({ data: somarDiasAoIso(pascoa, Number(dias)), descricao: String(descricao), todo_ano: false }));
  return [...fixos, ...moveis].sort((um, outro) => um.data.localeCompare(outro.data));
}

module.exports = { domingoDePascoa, feriadosNacionais };
