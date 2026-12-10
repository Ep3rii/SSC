/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { Perfil, Usuario } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');

class RepositorioDeUsuarios {
  /** @param {{ banco: BancoDeDados }} dependencias */
  constructor({ banco }) {
    this.banco = banco;
  }

  /** @returns {Omit<Usuario, 'senha_hash'>[]} */
  listar() {
    // os arquivados só aparecem em "Mostrar arquivados"
    return this.banco.buscarTodos('SELECT id, nome, usuario, perfil, ativo, criado_em FROM usuarios WHERE arquivado = 0 ORDER BY ativo DESC, nome');
  }

  /** @returns {number} */
  contar() {
    return this.banco.contar('SELECT COUNT(*) AS total FROM usuarios');
  }

  /** @param {number | null} id @returns {Usuario} */
  exigirPorId(id) {
    /** @type {Usuario | undefined} */
    const usuario = this.banco.buscarUm('SELECT * FROM usuarios WHERE id = ?', id);
    if (!usuario) throw new ErroHttp(404, `Usuário não encontrado (id ${id}).`);
    return usuario;
  }

  /** @param {string} nomeDeUsuario @returns {Usuario | undefined} */
  buscarAtivoPorNome(nomeDeUsuario) {
    return this.banco.buscarUm('SELECT * FROM usuarios WHERE usuario = ? AND ativo = 1', nomeDeUsuario);
  }

  /** @param {string} nomeDeUsuario @returns {boolean} */
  existe(nomeDeUsuario) {
    return this.banco.contar('SELECT COUNT(*) AS total FROM usuarios WHERE usuario = ?', nomeDeUsuario) > 0;
  }

  /** @returns {Usuario[]} */
  listarSemTrocaPendente() {
    return this.banco.buscarTodos('SELECT * FROM usuarios WHERE trocar_senha = 0');
  }

  /**
   * A senha foi escolhida por outra pessoa: o usuário cria a própria no primeiro acesso.
   * @param {{ nome: string, usuario: string, senhaHash: string, perfil: Perfil }} dados
   * @returns {number} id
   */
  criar({ nome, usuario, senhaHash, perfil }) {
    const sql = 'INSERT INTO usuarios (nome, usuario, senha_hash, perfil, trocar_senha) VALUES (?, ?, ?, ?, 1)';
    return this.banco.executar(sql, nome, usuario, senhaHash, perfil).idInserido;
  }

  /** @param {number} id @param {{ nome: string, perfil: Perfil, ativo: number }} dados @returns {void} */
  alterar(id, { nome, perfil, ativo }) {
    this.banco.executar('UPDATE usuarios SET nome = ?, perfil = ?, ativo = ? WHERE id = ?', nome, perfil, ativo, id);
  }

  /** @param {number} id @param {string} senhaHash @param {{ trocarNoProximoAcesso: boolean }} opcoes @returns {void} */
  definirSenha(id, senhaHash, { trocarNoProximoAcesso }) {
    this.banco.executar('UPDATE usuarios SET senha_hash = ?, trocar_senha = ? WHERE id = ?', senhaHash, Number(trocarNoProximoAcesso), id);
  }

  /** @param {number} id @returns {void} */
  obrigarTrocaDeSenha(id) {
    this.banco.executar('UPDATE usuarios SET trocar_senha = 1 WHERE id = ?', id);
  }
}

module.exports = { RepositorioDeUsuarios };
