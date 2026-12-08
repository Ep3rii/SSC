/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { DadosDoProfissional, Profissional } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');

const CONSULTA_COM_CONSULTORIO = 'SELECT p.*, l.nome AS consultorio_nome FROM profissionais p LEFT JOIN locais l ON l.id = p.consultorio_id';

class RepositorioDeProfissionais {
  /** @param {{ banco: BancoDeDados }} dependencias */
  constructor({ banco }) {
    this.banco = banco;
  }

  /** @param {{ incluirInativos: boolean }} opcoes @returns {Profissional[]} */
  listar({ incluirInativos }) {
    return this.banco.buscarTodos(`${CONSULTA_COM_CONSULTORIO} ${incluirInativos ? '' : 'WHERE p.ativo = 1'} ORDER BY p.nome`);
  }

  /** @param {number | null} id @returns {Profissional | undefined} */
  buscarPorId(id) {
    return this.banco.buscarUm(`${CONSULTA_COM_CONSULTORIO} WHERE p.id = ?`, id);
  }

  /** @param {number | null} id @returns {Profissional} */
  exigirPorId(id) {
    const profissional = this.buscarPorId(id);
    if (!profissional) throw new ErroHttp(404, `Profissional não encontrado (id ${id}).`);
    return profissional;
  }

  /** @param {DadosDoProfissional} dados @returns {Profissional} */
  criar({ nome, especialidade, consultorio_id: consultorioId, ativo }) {
    const sql = 'INSERT INTO profissionais (nome, especialidade, consultorio_id, ativo) VALUES (?, ?, ?, ?)';
    return this.exigirPorId(this.banco.executar(sql, nome, especialidade, consultorioId, ativo).idInserido);
  }

  /** @param {number | null} id @param {DadosDoProfissional} dados @returns {Profissional} */
  alterar(id, { nome, especialidade, consultorio_id: consultorioId, ativo }) {
    const sql = 'UPDATE profissionais SET nome = ?, especialidade = ?, consultorio_id = ?, ativo = ? WHERE id = ?';
    this.banco.executar(sql, nome, especialidade, consultorioId, ativo, id);
    return this.exigirPorId(id);
  }
}

module.exports = { RepositorioDeProfissionais };
