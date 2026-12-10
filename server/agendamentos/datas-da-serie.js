// Datas de uma série de consultas (9c): a primeira é a escolhida, as outras seguem a repetição.
const { somarDiasAoIso, somarMesesAoIso } = require('../comum/datas-iso');

/** @typedef {'semanal' | 'quinzenal' | 'mensal'} RepeticaoDaSerie */
const REPETICOES = /** @type {const} */ (['semanal', 'quinzenal', 'mensal']);

/**
 * Cada data sai da primeira (e não da anterior): no mensal, o dia 31 volta a 31 depois de um fevereiro.
 * @param {string} primeira AAAA-MM-DD @param {RepeticaoDaSerie} repeticao @param {number} vezes @returns {string[]}
 */
function datasDaSerie(primeira, repeticao, vezes) {
  return Array.from({ length: vezes }, (_, posicao) => {
    if (repeticao === 'mensal') return somarMesesAoIso(primeira, posicao);
    return somarDiasAoIso(primeira, posicao * (repeticao === 'quinzenal' ? 14 : 7));
  });
}

module.exports = { REPETICOES, datasDaSerie };
