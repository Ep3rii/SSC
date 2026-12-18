/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { RepositorioDeConfiguracoes } from '../configuracoes/repositorio-de-configuracoes' */
/** @import { Relogio, UsuarioDaSessao } from '../tipos' */
const crypto = require('node:crypto');
const { dataHoraLocal, dataHoraLocalSegundosAntes } = require('../comum/data-hora-local');

/** Um login dura no máximo um turno, mesmo em uso. */
const DURACAO_MAXIMA_S = 12 * 60 * 60;
/** Margem para o relógio do aviso na tela e para requisições em andamento. */
const FOLGA_DA_INATIVIDADE_S = 60;
const FORMATO_DO_TOKEN = /^[a-f0-9]{64}$/;

/**
 * O banco guarda só o SHA-256 do token: quem lê o banco ou um backup (pen drive, pasta da rede) não entra como
 * ninguém, porque o token de verdade só existe no navegador de quem fez login.
 * @param {string} token @returns {string}
 */
const hashDoToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

class RepositorioDeSessoes {
  /** @param {{ banco: BancoDeDados, configuracoes: RepositorioDeConfiguracoes, relogio: Relogio }} dependencias */
  constructor({ banco, configuracoes, relogio }) {
    this.banco = banco;
    this.configuracoes = configuracoes;
    this.relogio = relogio;
  }

  /** @param {number} usuarioId @returns {string} token */
  criar(usuarioId) {
    const token = crypto.randomBytes(32).toString('hex');
    const agora = dataHoraLocal(this.relogio());
    this.banco.executar('INSERT INTO sessoes (token, usuario_id, criado_em, ultimo_uso) VALUES (?, ?, ?, ?)', hashDoToken(token), usuarioId, agora, agora);
    return token;
  }

  /** @param {string | null} token @returns {{ usuario: UsuarioDaSessao, ultimoUso: string } | null} null se não existe ou passou de 12 h */
  buscar(token) {
    if (!token || !FORMATO_DO_TOKEN.test(token)) return null;
    /** @type {(UsuarioDaSessao & { ultimoUso: string }) | undefined} */
    const linha = this.banco.buscarUm(`
      SELECT u.id, u.nome, u.usuario, u.perfil, u.trocar_senha, COALESCE(s.ultimo_uso, s.criado_em) AS ultimoUso
        FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
       WHERE s.token = ? AND u.ativo = 1 AND s.criado_em >= ?`, hashDoToken(token), this.haSegundos(DURACAO_MAXIMA_S));
    if (!linha) return null;
    const { ultimoUso, ...usuario } = linha;
    return { usuario, ultimoUso };
  }

  /**
   * @param {string} ultimoUso
   * @param {number} segundosOcioso informado pelo painel: atualizações automáticas da tela não contam como uso
   * @returns {boolean}
   */
  venceuPorInatividade(ultimoUso, segundosOcioso) {
    const limite = this.limiteDeInatividadeEmSegundos();
    return segundosOcioso > limite || ultimoUso < this.haSegundos(limite);
  }

  /** @param {string} token @param {number} segundosOcioso @returns {void} */
  registrarUso(token, segundosOcioso) {
    this.banco.executar(
      'UPDATE sessoes SET ultimo_uso = max(COALESCE(ultimo_uso, criado_em), ?) WHERE token = ?', this.haSegundos(segundosOcioso), hashDoToken(token),
    );
  }

  /** @param {string} token @returns {void} */
  encerrar(token) {
    this.banco.executar('DELETE FROM sessoes WHERE token = ?', hashDoToken(token));
  }

  /** @param {number} usuarioId @param {string} tokenMantido @returns {void} */
  encerrarOutras(usuarioId, tokenMantido) {
    this.banco.executar('DELETE FROM sessoes WHERE usuario_id = ? AND token <> ?', usuarioId, hashDoToken(tokenMantido));
  }

  /** @returns {void} */
  apagarVencidas() {
    this.banco.executar(
      'DELETE FROM sessoes WHERE criado_em < ? OR COALESCE(ultimo_uso, criado_em) < ?',
      this.haSegundos(DURACAO_MAXIMA_S), this.haSegundos(this.limiteDeInatividadeEmSegundos()),
    );
  }

  /** @returns {number} */
  limiteDeInatividadeEmSegundos() {
    return this.configuracoes.minutosDeInatividade() * 60 + FOLGA_DA_INATIVIDADE_S;
  }

  /** @param {number} segundos @returns {string} */
  haSegundos(segundos) {
    return dataHoraLocalSegundosAntes(this.relogio(), segundos);
  }
}

module.exports = { RepositorioDeSessoes };
