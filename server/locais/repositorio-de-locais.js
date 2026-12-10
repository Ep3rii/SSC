/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { DadosDoLocal, Local, TipoDeLocal } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');

/** @type {Record<TipoDeLocal, string>} */
const NOME_DO_TIPO = { guiche: 'guichê', consultorio: 'consultório' };

class RepositorioDeLocais {
  /** @param {{ banco: BancoDeDados }} dependencias */
  constructor({ banco }) {
    this.banco = banco;
  }

  /** @param {{ incluirInativos: boolean }} opcoes @returns {Local[]} */
  listar({ incluirInativos }) {
    // com os inativos, sem os arquivados (eles só aparecem em "Mostrar arquivados")
    return this.banco.buscarTodos(`SELECT * FROM locais ${incluirInativos ? 'WHERE arquivado = 0' : 'WHERE ativo = 1'} ORDER BY tipo DESC, nome`);
  }

  /** @returns {number} */
  contar() {
    return this.banco.contar('SELECT COUNT(*) AS total FROM locais');
  }

  /** @param {number | null} id @returns {Local} */
  exigirPorId(id) {
    /** @type {Local | undefined} */
    const local = this.banco.buscarUm('SELECT * FROM locais WHERE id = ?', id);
    if (!local) throw new ErroHttp(404, `Local não encontrado (id ${id}).`);
    return local;
  }

  /** @param {number} id @returns {Local} */
  exigirAtivo(id) {
    const local = this.exigirPorId(id);
    if (!local.ativo) throw new ErroHttp(404, `O local ${local.nome} está inativo.`);
    return local;
  }

  /** @param {number} id @returns {Local} */
  exigirConsultorioAtivo(id) {
    const local = this.exigirAtivo(id);
    if (local.tipo !== 'consultorio') throw new ErroHttp(400, `${local.nome} é um ${NOME_DO_TIPO[local.tipo]}: escolha um consultório.`);
    return local;
  }

  /** @param {DadosDoLocal} dados @returns {Local} */
  criar({ nome, tipo, profissional, ativo }) {
    const sql = 'INSERT INTO locais (nome, tipo, profissional, ativo) VALUES (?, ?, ?, ?)';
    return this.exigirPorId(this.banco.executar(sql, nome, tipo, profissional, ativo).idInserido);
  }

  /** @param {number | null} id @param {DadosDoLocal} dados @returns {Local} */
  alterar(id, { nome, tipo, profissional, ativo }) {
    this.banco.executar('UPDATE locais SET nome = ?, tipo = ?, profissional = ?, ativo = ? WHERE id = ?', nome, tipo, profissional, ativo, id);
    return this.exigirPorId(id);
  }
}

module.exports = { RepositorioDeLocais };
