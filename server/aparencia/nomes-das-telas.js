/** @import { Configuracoes } from '../tipos' */
const { TELAS_COM_LOGO } = require('./logo-da-clinica');

/**
 * O nome que cada tela mostra: o próprio dela, o da clínica, ou nenhum (escondido em Aparência).
 * Também vale para a senha impressa (tela "impressao"), pelo navegador do totem ou pela térmica de rede.
 * @param {Configuracoes} salvas @returns {Record<string, string>}
 */
function nomesDasTelas(salvas) {
  const ocultos = salvas.nomes_ocultos.split(',');
  return Object.fromEntries(TELAS_COM_LOGO.map((tela) => [
    tela, ocultos.includes(tela) ? '' : salvas[/** @type {keyof Configuracoes} */ (`nome_${tela}`)]?.trim() || salvas.nome_clinica,
  ]));
}

module.exports = { nomesDasTelas };
