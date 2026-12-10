/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { DadosDoDiaSemAtendimento, DiaSemAtendimento, DiaSemAtendimentoNoPeriodo } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');
const { dataBrasileiraDoIso } = require('../comum/datas-iso');

/** Mais que isso não é uma lista de feriados: é engano (ex.: um ano inteiro dia a dia). */
const MAXIMO_DE_DIAS = 400;

/** "todo ano" guarda o ano em que foi cadastrado, mas vale pelo dia e mês. @param {string} data @returns {string} MM-DD */
const diaEMes = (data) => data.slice(5);

class RepositorioDeDiasSemAtendimento {
  /** @param {{ banco: BancoDeDados }} dependencias */
  constructor({ banco }) {
    this.banco = banco;
  }

  /** @returns {DiaSemAtendimento[]} os que repetem todo ano primeiro, pelo dia e mês; depois os outros, por data */
  listar() {
    return this.banco.buscarTodos(`SELECT * FROM dias_sem_atendimento
      ORDER BY todo_ano DESC, CASE WHEN todo_ano = 1 THEN substr(data, 6) ELSE data END, id`);
  }

  /** @param {number | null} id @returns {DiaSemAtendimento} */
  exigirPorId(id) {
    /** @type {DiaSemAtendimento | undefined} */
    const dia = this.banco.buscarUm('SELECT * FROM dias_sem_atendimento WHERE id = ?', id);
    if (!dia) throw new ErroHttp(404, `Dia sem atendimento não encontrado (id ${id}).`);
    return dia;
  }

  /** @param {string} data @returns {DiaSemAtendimento | null} o cadastro que já cobre a data (no ano dela ou todo ano) */
  cadastroDaData(data) {
    /** @type {DiaSemAtendimento | undefined} */
    const dia = this.banco.buscarUm(`SELECT * FROM dias_sem_atendimento
      WHERE (todo_ano = 0 AND data = ?) OR (todo_ano = 1 AND substr(data, 6) = ?) LIMIT 1`, data, diaEMes(data));
    return dia ?? null;
  }

  /** @param {string} data @returns {string | null} a descrição, se a clínica não atende na data */
  descricaoDoDia(data) {
    return this.cadastroDaData(data)?.descricao ?? null;
  }

  /** @param {DadosDoDiaSemAtendimento} dados @returns {DiaSemAtendimento} */
  criar(dados) {
    const existente = this.cadastroDaData(dados.data);
    if (existente) throw new ErroHttp(400, `${dataBrasileiraDoIso(dados.data)} já está cadastrado como dia sem atendimento (${existente.descricao}).`);
    if (this.banco.contar('SELECT COUNT(*) AS total FROM dias_sem_atendimento') >= MAXIMO_DE_DIAS) {
      throw new ErroHttp(400, `Limite de ${MAXIMO_DE_DIAS} dias sem atendimento: remova os que já passaram.`);
    }
    const { idInserido } = this.banco.executar('INSERT INTO dias_sem_atendimento (data, descricao, todo_ano) VALUES (?, ?, ?)',
      dados.data, dados.descricao, dados.todo_ano);
    return this.exigirPorId(idInserido);
  }

  /** Confere todos antes de apagar: um id errado não deixa a remoção pela metade. @param {(number | null)[]} ids @returns {DiaSemAtendimento[]} os removidos */
  removerVarios(ids) {
    const dias = [...new Set(ids)].map((id) => this.exigirPorId(id));
    this.banco.emTransacao(() => dias.forEach(({ id }) => this.banco.executar('DELETE FROM dias_sem_atendimento WHERE id = ?', id)));
    return dias;
  }

  /** Os "todo ano" viram uma data em cada ano do período. @param {string} de @param {string} ate @returns {DiaSemAtendimentoNoPeriodo[]} */
  noPeriodo(de, ate) {
    const anos = Array.from({ length: Number(ate.slice(0, 4)) - Number(de.slice(0, 4)) + 1 }, (_, posicao) => Number(de.slice(0, 4)) + posicao);
    return this.listar()
      .flatMap(({ data, descricao, todo_ano: todoAno }) => (todoAno ? anos.map((ano) => ({ data: `${ano}-${diaEMes(data)}`, descricao })) : [{ data, descricao }]))
      .filter(({ data }) => data >= de && data <= ate)
      .sort((um, outro) => um.data.localeCompare(outro.data));
  }
}

module.exports = { MAXIMO_DE_DIAS, RepositorioDeDiasSemAtendimento };
