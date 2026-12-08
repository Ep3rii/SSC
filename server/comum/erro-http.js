/** Erro com mensagem própria para o usuário; qualquer outro erro vira um 500 genérico. */
class ErroHttp extends Error {
  /**
   * @param {number} status
   * @param {string} mensagem
   * @param {string} [codigo] identificador que o painel trata de forma especial
   */
  constructor(status, mensagem, codigo) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
  }
}

module.exports = { ErroHttp };
