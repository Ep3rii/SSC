/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { DadosDoProfissional, Profissional } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');

/** @typedef {Omit<Profissional, 'horario'> & { horario: string | null }} LinhaDoProfissional */

/** O horário vem do banco em JSON. @param {LinhaDoProfissional} linha @returns {Profissional} */
const profissionalDaLinha = (linha) => ({ ...linha, horario: linha.horario ? JSON.parse(linha.horario) : null });

const CONSULTA_COM_CONSULTORIO = 'SELECT p.*, l.nome AS consultorio_nome FROM profissionais p LEFT JOIN locais l ON l.id = p.consultorio_id';

class RepositorioDeProfissionais {
  /** @param {{ banco: BancoDeDados }} dependencias */
  constructor({ banco }) {
    this.banco = banco;
  }

  /** @param {{ incluirInativos: boolean }} opcoes @returns {Profissional[]} */
  listar({ incluirInativos }) {
    /** @type {LinhaDoProfissional[]} */
    const linhas = this.banco.buscarTodos(`${CONSULTA_COM_CONSULTORIO} ${incluirInativos ? 'WHERE p.arquivado = 0' : 'WHERE p.ativo = 1'} ORDER BY p.nome`);
    return linhas.map(profissionalDaLinha);
  }

  /** @param {number | null} id @returns {Profissional | undefined} */
  buscarPorId(id) {
    /** @type {LinhaDoProfissional | undefined} */
    const linha = this.banco.buscarUm(`${CONSULTA_COM_CONSULTORIO} WHERE p.id = ?`, id);
    return linha && profissionalDaLinha(linha);
  }

  /** @param {number | null} id @returns {Profissional} */
  exigirPorId(id) {
    const profissional = this.buscarPorId(id);
    if (!profissional) throw new ErroHttp(404, `Profissional não encontrado (id ${id}).`);
    return profissional;
  }

  /** @param {DadosDoProfissional} dados @returns {Profissional} */
  criar({ nome, especialidade, consultorio_id: consultorioId, ativo, horario }) {
    const sql = 'INSERT INTO profissionais (nome, especialidade, consultorio_id, ativo, horario) VALUES (?, ?, ?, ?, ?)';
    return this.exigirPorId(this.banco.executar(sql, nome, especialidade, consultorioId, ativo, horario ? JSON.stringify(horario) : null).idInserido);
  }

  /** @param {number | null} id @param {DadosDoProfissional} dados @returns {Profissional} */
  alterar(id, { nome, especialidade, consultorio_id: consultorioId, ativo, horario }) {
    const sql = 'UPDATE profissionais SET nome = ?, especialidade = ?, consultorio_id = ?, ativo = ?, horario = ? WHERE id = ?';
    this.banco.executar(sql, nome, especialidade, consultorioId, ativo, horario ? JSON.stringify(horario) : null, id);
    return this.exigirPorId(id);
  }
}

module.exports = { RepositorioDeProfissionais };
