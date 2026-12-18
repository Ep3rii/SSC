/** Registros guardados: cerca de meia hora de um dia movimentado, o bastante para o suporte ver o que houve. */
const CAPACIDADE_PADRAO = 400;

/**
 * As últimas linhas do log desta execução, na memória: o "Baixar diagnóstico" as leva ao suporte. Vale no Windows e
 * no Linux (onde o log vai para o journald, que o SSC não lê). O logger nunca recebe senhas, tokens nem pacientes.
 */
class UltimosRegistros {
  /** @param {{ capacidade?: number }} [opcoes] */
  constructor({ capacidade = CAPACIDADE_PADRAO } = {}) {
    this.capacidade = capacidade;
    /** @type {string[]} */
    this.linhas = [];
  }

  /** @param {string} linha @returns {void} */
  guardar(linha) {
    this.linhas.push(linha);
    if (this.linhas.length > this.capacidade) this.linhas.splice(0, this.linhas.length - this.capacidade);
  }

  /** @returns {string[]} da mais antiga para a mais nova */
  listar() {
    return [...this.linhas];
  }
}

module.exports = { UltimosRegistros };
