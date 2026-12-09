/** @import { Logger, Relogio } from '../tipos' */

/**
 * Uma linha JSON por evento. Nunca receba senhas, tokens ou dados de pacientes em `campos`.
 * @implements {Logger}
 */
class LoggerJson {
  /** @param {{ relogio: Relogio, escrever: (linha: string) => void }} dependencias */
  constructor({ relogio, escrever }) {
    this.relogio = relogio;
    this.escrever = escrever;
  }

  /** @param {string} evento @param {Record<string, unknown>} [campos] @returns {void} */
  info(evento, campos = {}) {
    this.registrar('info', evento, campos);
  }

  /** @param {string} evento @param {unknown} erro @param {Record<string, unknown>} [campos] @returns {void} */
  erro(evento, erro, campos = {}) {
    const detalhe = erro instanceof Error ? { mensagem: erro.message, pilha: erro.stack } : { mensagem: String(erro) };
    this.registrar('erro', evento, { ...campos, ...detalhe });
  }

  /** @param {string} nivel @param {string} evento @param {Record<string, unknown>} campos @returns {void} */
  registrar(nivel, evento, campos) {
    this.escrever(JSON.stringify({ quando: this.relogio().toISOString(), nivel, evento, ...campos }));
  }
}

module.exports = { LoggerJson };
