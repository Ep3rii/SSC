/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { BloqueioDeAgenda, DadosDoBloqueio } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');
const { bloqueioCobre } = require('./bloqueio-cobre');

const CONSULTA_COM_PROFISSIONAL = `
  SELECT b.*, p.nome AS profissional_nome FROM bloqueios_de_agenda b LEFT JOIN profissionais p ON p.id = b.profissional_id`;

class RepositorioDeBloqueios {
  /** @param {{ banco: BancoDeDados }} dependencias */
  constructor({ banco }) {
    this.banco = banco;
  }

  /** Os que tocam o período. @param {{ de: string, ate: string, profissionalId: number | null }} filtro @returns {BloqueioDeAgenda[]} */
  listar({ de, ate, profissionalId }) {
    return this.banco.buscarTodos(`${CONSULTA_COM_PROFISSIONAL}
      WHERE b.data_inicio <= ? AND b.data_fim >= ? AND (? IS NULL OR b.profissional_id = ?)
      ORDER BY b.data_inicio, b.hora_inicio, b.id`, ate, de, profissionalId, profissionalId);
  }

  /** @param {number | null} id @returns {BloqueioDeAgenda} */
  exigirPorId(id) {
    /** @type {BloqueioDeAgenda | undefined} */
    const bloqueio = this.banco.buscarUm(`${CONSULTA_COM_PROFISSIONAL} WHERE b.id = ?`, id);
    if (!bloqueio) throw new ErroHttp(404, `Bloqueio não encontrado (id ${id}).`);
    return bloqueio;
  }

  /** @param {number} profissionalId @param {string} data @param {string} hora @returns {BloqueioDeAgenda | null} */
  queCobre(profissionalId, data, hora) {
    return this.listar({ de: data, ate: data, profissionalId }).find((bloqueio) => bloqueioCobre(bloqueio, data, hora)) ?? null;
  }

  /** @param {DadosDoBloqueio} dados @param {number} usuarioId @returns {BloqueioDeAgenda} */
  criar(dados, usuarioId) {
    const { idInserido } = this.banco.executar(`INSERT INTO bloqueios_de_agenda
      (profissional_id, data_inicio, data_fim, hora_inicio, hora_fim, motivo, criado_por) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    dados.profissional_id, dados.data_inicio, dados.data_fim, dados.hora_inicio, dados.hora_fim, dados.motivo, usuarioId);
    return this.exigirPorId(idInserido);
  }

  /** @param {number | null} id @returns {BloqueioDeAgenda} o removido */
  remover(id) {
    const bloqueio = this.exigirPorId(id);
    this.banco.executar('DELETE FROM bloqueios_de_agenda WHERE id = ?', bloqueio.id);
    return bloqueio;
  }
}

module.exports = { RepositorioDeBloqueios };
