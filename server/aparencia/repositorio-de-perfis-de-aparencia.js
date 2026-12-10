/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { FotografiaDaAparencia, PerfilDeAparencia } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');

/** @typedef {{ id: number, nome: string, aparencia: string, atualizado_em: string }} LinhaDoPerfil */

/** A fotografia fica em JSON; a linha do node:sqlite vira um objeto comum. @param {LinhaDoPerfil} linha @returns {PerfilDeAparencia} */
const perfilDaLinha = ({ id, nome, aparencia, atualizado_em: atualizadoEm }) => ({ id, nome, aparencia: JSON.parse(aparencia), atualizado_em: atualizadoEm });

class RepositorioDePerfisDeAparencia {
  /** @param {{ banco: BancoDeDados }} dependencias */
  constructor({ banco }) {
    this.banco = banco;
  }

  /** @returns {PerfilDeAparencia[]} em ordem alfabética */
  listar() {
    /** @type {LinhaDoPerfil[]} */
    const linhas = this.banco.buscarTodos('SELECT * FROM perfis_de_aparencia ORDER BY nome COLLATE NOCASE, id');
    return linhas.map(perfilDaLinha);
  }

  /** @returns {number} */
  contar() {
    return this.banco.contar('SELECT COUNT(*) AS total FROM perfis_de_aparencia');
  }

  /** @param {number | null} id @returns {PerfilDeAparencia} */
  exigirPorId(id) {
    /** @type {LinhaDoPerfil | undefined} */
    const linha = this.banco.buscarUm('SELECT * FROM perfis_de_aparencia WHERE id = ?', id);
    if (!linha) throw new ErroHttp(404, `Perfil de aparência não encontrado (id ${id}).`);
    return perfilDaLinha(linha);
  }

  /** O nome é único sem diferenciar maiúsculas. @param {string} nome @param {number | null} idPermitido o próprio perfil, ao renomear @returns {void} */
  exigirNomeLivre(nome, idPermitido) {
    /** @type {{ id: number } | undefined} */
    const outro = this.banco.buscarUm('SELECT id FROM perfis_de_aparencia WHERE nome = ? COLLATE NOCASE', nome);
    if (outro && outro.id !== idPermitido) throw new ErroHttp(400, `Já existe um perfil de aparência chamado "${nome}": escolha outro nome.`);
  }

  /** @param {string} nome @param {FotografiaDaAparencia} aparencia @param {string} quando ISO @returns {number} id */
  criar(nome, aparencia, quando) {
    return this.banco.executar('INSERT INTO perfis_de_aparencia (nome, aparencia, atualizado_em) VALUES (?, ?, ?)', nome, JSON.stringify(aparencia), quando)
      .idInserido;
  }

  /** @param {number} id @param {FotografiaDaAparencia} aparencia @param {string} quando ISO @returns {void} */
  regravar(id, aparencia, quando) {
    this.banco.executar('UPDATE perfis_de_aparencia SET aparencia = ?, atualizado_em = ? WHERE id = ?', JSON.stringify(aparencia), quando, id);
  }

  /** @param {number} id @param {string} nome @returns {void} */
  renomear(id, nome) {
    this.banco.executar('UPDATE perfis_de_aparencia SET nome = ? WHERE id = ?', nome, id);
  }

  /** @param {number} id @returns {void} */
  excluir(id) {
    this.banco.executar('DELETE FROM perfis_de_aparencia WHERE id = ?', id);
  }
}

module.exports = { RepositorioDePerfisDeAparencia };
