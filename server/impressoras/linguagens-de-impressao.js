// Como o programa do computador do totem imprime a senha: automático (as Zebra, TSC, Elgin L42, Xprinter e Argox
// direto na linguagem delas; as outras pelo driver), pelo driver, ou direto numa linguagem escolhida no painel, para
// quando o automático erra o modelo ou o driver da impressora se comporta mal.

const LINGUAGENS_DE_IMPRESSAO = ['automatico', 'driver', 'escpos', 'epl', 'zpl', 'tspl'];

/** @type {Record<string, string>} o nome que a recepção lê no painel e na senha de teste */
const NOMES_DAS_LINGUAGENS = { automatico: 'automático', driver: 'pelo driver', escpos: 'ESC/POS', epl: 'EPL', zpl: 'ZPL', tspl: 'TSPL' };

module.exports = { LINGUAGENS_DE_IMPRESSAO, NOMES_DAS_LINGUAGENS };
