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

  /**
   * @param {Pick<DadosDoAgendamento, 'profissional_id' | 'data' | 'hora'>} dados @param {number | null} [ignorarId]
   * @returns {string | null} quem ocupa o horário
   */
  ocupante({ profissional_id: profissionalId, data, hora }, ignorarId = null) {
    /** @type {{ paciente: string } | undefined} */
    const ocupado = this.banco.buscarUm(`SELECT paciente FROM agendamentos
      WHERE profissional_id = ? AND data = ? AND hora = ? AND status <> 'cancelado' AND id IS NOT ?`, profissionalId, data, hora, ignorarId);
    return ocupado?.paciente ?? null;
  }

  /** @param {DadosDoAgendamento} dados @param {number | null} [ignorarId] o próprio agendamento, ao editar @returns {void} */
  exigirHorarioLivre(dados, ignorarId = null) {
    const ocupante = this.ocupante(dados, ignorarId);
    if (ocupante) throw new ErroHttp(409, `Este horário já está ocupado (${ocupante}).`);
  }

  /**
   * Consultas ainda por acontecer que um feriado ou bloqueio novo atinge: a clínica remarca, nada é cancelado sozinho.
   * @param {{ de: string, ate: string, profissionalId: number | null }} filtro
   * @returns {Agendamento[]}
   */
  abertas(filtro) {
    return this.listar(filtro).filter(({ status, senha_id: senha }) => status === 'agendado' && !senha);
  }

  /** @param {string} diaEMes MM-DD @param {string} aPartirDe AAAA-MM-DD @returns {Agendamento[]} as abertas nesse dia e mês, em qualquer ano */
  abertasNoDiaEMes(diaEMes, aPartirDe) {
    return this.banco.buscarTodos(`${CONSULTA_COM_NOMES}
      WHERE substr(a.data, 6) = ? AND a.data >= ? AND a.status = 'agendado' AND a.senha_id IS NULL ORDER BY a.data, a.hora`, diaEMes, aPartirDe);
  }

  /** @param {DadosDoAgendamento} dados @param {number} usuarioId @param {number | null} [serieId] @returns {Agendamento} */
  criar(dados, usuarioId, serieId = null) {
    const sql = `INSERT INTO agendamentos (paciente, telefone, documento, profissional_id, consultorio_id, data, hora, observacoes, criado_por, serie_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    return this.exigirPorId(this.banco.executar(sql, ...valoresDasColunas(dados), usuarioId, serieId).idInserido);
  }

  /** A primeira consulta da série dá o id à série. @param {number} id @returns {void} */
  abrirSerie(id) {
    this.banco.executar('UPDATE agendamentos SET serie_id = ? WHERE id = ?', id, id);
  }

  /** @param {number} serieId @param {string} aPartirDe @returns {Agendamento[]} as ainda marcadas, desta data em diante */
  daSerieAPartirDe(serieId, aPartirDe) {
    return this.banco.buscarTodos(`${CONSULTA_COM_NOMES}
      WHERE a.serie_id = ? AND a.data >= ? AND a.status = 'agendado' AND a.senha_id IS NULL ORDER BY a.data, a.hora`, serieId, aPartirDe);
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
