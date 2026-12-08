/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { Agendamento, DadosDoAgendamento, StatusDoAgendamento } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');

const CONSULTA_COM_NOMES = `
  SELECT a.*, c.nome AS consultorio_nome, p.nome AS profissional_nome, p.especialidade AS profissional_especialidade,
         s.codigo AS senha_codigo, s.status AS senha_status
    FROM agendamentos a
    LEFT JOIN locais c        ON c.id = a.consultorio_id
    LEFT JOIN profissionais p ON p.id = a.profissional_id
    LEFT JOIN senhas s        ON s.id = a.senha_id`;

/** @param {DadosDoAgendamento} dados @returns {(string | number | null)[]} na ordem das colunas do INSERT e do UPDATE */
function valoresDasColunas(dados) {
  return [
    dados.paciente, dados.telefone, dados.documento, dados.profissional_id, dados.consultorio_id, dados.data, dados.hora, dados.observacoes,
  ];
}

class RepositorioDeAgendamentos {
  /** @param {{ banco: BancoDeDados }} dependencias */
  constructor({ banco }) {
    this.banco = banco;
  }

  /** @param {{ de: string, ate: string, profissionalId: number | null }} filtro @returns {Agendamento[]} */
  listar({ de, ate, profissionalId }) {
    return this.banco.buscarTodos(`${CONSULTA_COM_NOMES}
      WHERE a.data BETWEEN ? AND ? AND (? IS NULL OR a.profissional_id = ?)
      ORDER BY a.data, a.hora, a.id`, de, ate, profissionalId, profissionalId);
  }

  /** @param {number | null} id @returns {Agendamento} */
  exigirPorId(id) {
    /** @type {Agendamento | undefined} */
    const agendamento = this.banco.buscarUm(`${CONSULTA_COM_NOMES} WHERE a.id = ?`, id);
    if (!agendamento) throw new ErroHttp(404, `Agendamento não encontrado (id ${id}).`);
    return agendamento;
  }

  /** @param {DadosDoAgendamento} dados @param {number | null} [ignorarId] o próprio agendamento, ao editar @returns {void} */
  exigirHorarioLivre({ profissional_id: profissionalId, data, hora }, ignorarId = null) {
    /** @type {{ paciente: string } | undefined} */
    const ocupado = this.banco.buscarUm(`SELECT paciente FROM agendamentos
      WHERE profissional_id = ? AND data = ? AND hora = ? AND status <> 'cancelado' AND id IS NOT ?`, profissionalId, data, hora, ignorarId);
    if (ocupado) throw new ErroHttp(409, `Este horário já está ocupado (${ocupado.paciente}).`);
  }

  /** @param {DadosDoAgendamento} dados @param {number} usuarioId @returns {Agendamento} */
  criar(dados, usuarioId) {
    const sql = `INSERT INTO agendamentos (paciente, telefone, documento, profissional_id, consultorio_id, data, hora, observacoes, criado_por)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    return this.exigirPorId(this.banco.executar(sql, ...valoresDasColunas(dados), usuarioId).idInserido);
  }

  /** @param {number | null} id @param {DadosDoAgendamento} dados @returns {Agendamento} */
  alterar(id, dados) {
    this.banco.executar(`UPDATE agendamentos SET paciente = ?, telefone = ?, documento = ?, profissional_id = ?, consultorio_id = ?,
      data = ?, hora = ?, observacoes = ? WHERE id = ?`, ...valoresDasColunas(dados), id);
    return this.exigirPorId(id);
  }

  /** @param {number} id @param {StatusDoAgendamento} status @returns {void} */
  mudarStatus(id, status) {
    this.banco.executar('UPDATE agendamentos SET status = ? WHERE id = ?', status, id);
  }

  /** @param {number} id @param {number} senhaId @returns {void} */
  registrarChegada(id, senhaId) {
    this.banco.executar("UPDATE agendamentos SET status = 'chegou', senha_id = ? WHERE id = ?", senhaId, id);
  }

  /**
   * Quem ainda não chegou acompanha a troca de consultório do profissional.
   * @param {number} profissionalId
   * @param {number | null} consultorioId
   * @returns {void}
   */
  mudarConsultorioDosAbertos(profissionalId, consultorioId) {
    this.banco.executar(`UPDATE agendamentos SET consultorio_id = ?
      WHERE profissional_id = ? AND senha_id IS NULL AND status = 'agendado'`, consultorioId, profissionalId);
  }
}

module.exports = { RepositorioDeAgendamentos };
