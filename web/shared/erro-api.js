export class ErroApi extends Error {
  /**
   * @param {number} status 0 quando o servidor não respondeu
   * @param {string} mensagem
   * @param {string} [codigo] ex.: INATIVIDADE, TROCAR_SENHA
   */
  constructor(status, mensagem, codigo) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
  }
}
