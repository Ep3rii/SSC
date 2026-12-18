/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { FiltroDeSenhas, Fila, Local, NovaSenha, Relogio, Senha, StatusDaSenha } from '../tipos' */
const crypto = require('node:crypto');
const { dataHoraLocal, dataHoraLocalSegundosAntes } = require('../comum/data-hora-local');
const { diaDeAtendimento } = require('../comum/dia-de-atendimento');
const { ErroHttp } = require('../comum/erro-http');

const CONSULTA_COM_NOMES = `
  SELECT s.*, l.nome AS local_nome, l.tipo AS local_tipo, c.nome AS consultorio_nome, c.profissional AS consultorio_profissional,
         u.nome AS chamada_por_nome, pr.nome AS agenda_profissional, t.nome AS tipo_nome, t.cor AS tipo_cor
    FROM senhas s
    LEFT JOIN tipos_de_senha t ON t.id = s.tipo_id
    LEFT JOIN locais l   ON l.id = s.local_id
    LEFT JOIN locais c   ON c.id = s.consultorio_id
    LEFT JOIN usuarios u ON u.id = s.chamada_por
    LEFT JOIN agendamentos ag  ON ag.id = s.agendamento_id
    LEFT JOIN profissionais pr ON pr.id = ag.profissional_id`;
const PENDENTES = "status IN ('aguardando','chamada','em_atendimento')";
const COM_O_PACIENTE = "status IN ('chamada','em_atendimento')";
const CHAMADAS_NA_TV = 6;

class RepositorioDeSenhas {
  /**
   * @param {{ banco: BancoDeDados, relogio: Relogio, inicioDoDia?: () => string }} dependencias inicioDoDia: HH:MM em que começa o
   *   dia de atendimento (Configurações; clínicas 24 h)
   */
  constructor({ banco, relogio, inicioDoDia = () => '00:00' }) {
    this.inicioDoDia = inicioDoDia;
    this.banco = banco;
    this.relogio = relogio;
  }

  /** @param {number | null} id @returns {Senha} */
  exigirPorId(id) {
    /** @type {Senha | undefined} */
    const senha = this.banco.buscarUm(`${CONSULTA_COM_NOMES} WHERE s.id = ?`, id);
    if (!senha) throw new ErroHttp(404, `Senha não encontrada (id ${id}).`);
    return senha;
  }

  /** @param {FiltroDeSenhas} filtro @returns {Senha[]} */
  listar({ data, fila, status }) {
    const condicoes = ['s.data = ?', fila && 's.fila = ?', status.length && `s.status IN (${status.map(() => '?').join(',')})`].filter(Boolean);
    const parametros = [data, ...(fila ? [fila] : []), ...status];
    return this.banco.buscarTodos(`${CONSULTA_COM_NOMES} WHERE ${condicoes.join(' AND ')} ORDER BY s.prioridade DESC, s.id`, ...parametros);
  }

  /**
   * O filtro de locais vai no banco: a TV de um andar continua com o histórico cheio.
   * @param {Fila} fila @param {number[] | null} [locaisIds] só desses locais (a TV cadastrada); null = todos
   * @returns {Senha[]}
   */
  ultimasChamadas(fila, locaisIds = null) {
    const soDosLocais = locaisIds ? `AND s.local_id IN (${locaisIds.map(() => '?').join(', ')})` : '';
    return this.banco.buscarTodos(`${CONSULTA_COM_NOMES}
      WHERE s.data = ? AND s.fila = ? AND s.chamada_em IS NOT NULL AND s.status <> 'cancelada' ${soDosLocais}
      ORDER BY s.chamada_em DESC, s.id DESC LIMIT ?`, this.hoje(), fila, ...(locaisIds ?? []), CHAMADAS_NA_TV);
  }

  /**
   * A última chamada de hoje num local, para o painel de guichês da TV.
   * @param {number} localId @returns {Senha | undefined}
   */
  ultimaChamadaDoLocal(localId) {
    return this.banco.buscarUm(`${CONSULTA_COM_NOMES}
      WHERE s.data = ? AND s.local_id = ? AND s.chamada_em IS NOT NULL AND s.status <> 'cancelada'
      ORDER BY s.chamada_em DESC, s.id DESC LIMIT 1`, this.hoje(), localId);
  }

  /** @param {NovaSenha} nova @param {string} prefixo letra do tipo da senha, ou C no consultório @returns {Senha} */
  criar(nova, prefixo) {
    const { idInserido } = this.banco.executar(
      `INSERT INTO senhas (codigo, fila, prioridade, tipo_id, origem, paciente, consultorio_id, agendamento_id, senha_origem_id, data, criada_em, criada_por,
         token_publico)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      this.proximoCodigo(prefixo), nova.fila, Number(nova.prioridade ?? false), nova.tipo?.id ?? null, nova.origem, nova.paciente ?? null,
      nova.consultorioId ?? null,
      nova.agendamentoId ?? null, nova.senhaOrigemId ?? null, this.hoje(), this.agora(), nova.usuarioId ?? null,
      // 16 bytes aleatórios: o link do QR não deixa adivinhar a senha de outra pessoa
      crypto.randomBytes(16).toString('base64url'),
    );
    return this.exigirPorId(idInserido);
  }

  /**
   * A numeração recomeça todo dia. O prefixo seguido de número (GLOB "P[0-9]*"): as senhas PD001 não contam para P.
   * @param {string} prefixo @returns {string} ex.: N001, PD001
   */
  proximoCodigo(prefixo) {
    const emitidas = this.banco.contar('SELECT COUNT(*) AS total FROM senhas WHERE data = ? AND codigo GLOB ?', this.hoje(), `${prefixo}[0-9]*`);
    return `${prefixo}${String(emitidas + 1).padStart(3, '0')}`;
  }

  /** Senha sem consultório definido pode ser chamada por qualquer um. @param {Local} local @returns {Senha | undefined} */
  proximaParaLocal(local) {
    const fila = local.tipo === 'guiche' ? 'recepcao' : 'consultorio';
    return this.banco.buscarUm(`SELECT * FROM senhas
      WHERE data = ? AND fila = ? AND status = 'aguardando' AND (consultorio_id = ? OR consultorio_id IS NULL)
      ORDER BY prioridade DESC, id LIMIT 1`, this.hoje(), fila, local.id);
  }

  /** @param {Senha} senha @returns {number} pessoas que serão chamadas antes na recepção */
  contarAFrente({ id, prioridade }) {
    return this.banco.contar(`SELECT COUNT(*) AS total FROM senhas
      WHERE data = ? AND fila = 'recepcao' AND status = 'aguardando' AND (prioridade > ? OR (prioridade = ? AND id < ?))`,
    this.hoje(), prioridade, prioridade, id);
  }

  /** @param {number} senhaId @param {number} localId @param {number} usuarioId @returns {Senha} */
  marcarChamada(senhaId, localId, usuarioId) {
    this.banco.executar(`UPDATE senhas SET status = 'chamada', chamada_em = ?, local_id = ?, chamada_por = ?, vezes_chamada = vezes_chamada + 1
      WHERE id = ?`, this.agora(), localId, usuarioId, senhaId);
    return this.exigirPorId(senhaId);
  }

  /** @param {number} id @param {StatusDaSenha} status @param {{ encerra: boolean }} opcoes @returns {Senha} */
  mudarStatus(id, status, { encerra }) {
    this.banco.executar('UPDATE senhas SET status = ?, finalizada_em = ? WHERE id = ?', status, encerra ? this.agora() : null, id);
    return this.exigirPorId(id);
  }

  /** @param {number} id @param {number} segundos @returns {boolean} se foi finalizada há no máximo esses segundos */
  finalizadaHaPouco(id, segundos) {
    const limite = dataHoraLocalSegundosAntes(this.relogio(), segundos);
    return this.banco.contar("SELECT COUNT(*) AS total FROM senhas WHERE id = ? AND status = 'finalizada' AND finalizada_em >= ?", id, limite) > 0;
  }

  /** A senha que está com o paciente neste local hoje (chamada ou em atendimento). @param {number} localId @returns {Senha | undefined} */
  atualDoLocal(localId) {
    return this.banco.buscarUm(`SELECT * FROM senhas WHERE data = ? AND local_id = ? AND ${COM_O_PACIENTE} ORDER BY chamada_em DESC, id DESC LIMIT 1`,
      this.hoje(), localId);
  }

  /** @param {number} senhaId @returns {void} */
  finalizarSeComPaciente(senhaId) {
    this.banco.executar(`UPDATE senhas SET status = 'finalizada', finalizada_em = ? WHERE id = ? AND ${COM_O_PACIENTE}`, this.agora(), senhaId);
  }

  /** @param {number} localId @param {number} senhaMantidaId @returns {void} */
  finalizarOutrasDoLocal(localId, senhaMantidaId) {
    this.banco.executar(`UPDATE senhas SET status = 'finalizada', finalizada_em = ?
      WHERE data = ? AND local_id = ? AND id <> ? AND ${COM_O_PACIENTE}`, this.agora(), this.hoje(), localId, senhaMantidaId);
  }

  /** De hoje e de dias anteriores esquecidos. @returns {number} */
  contarPendentes() {
    return this.banco.contar(`SELECT COUNT(*) AS total FROM senhas WHERE data <= ? AND ${PENDENTES}`, this.hoje());
  }

  /** @returns {number} quantas foram canceladas */
  cancelarPendentes() {
    const sql = `UPDATE senhas SET status = 'cancelada', finalizada_em = ? WHERE data <= ? AND ${PENDENTES}`;
    return this.banco.executar(sql, this.agora(), this.hoje()).alteradas;
  }

  /** O dia de atendimento de agora: o das senhas novas, da fila e da TV. @returns {string} AAAA-MM-DD */
  hoje() {
    return diaDeAtendimento(this.relogio(), this.inicioDoDia());
  }

  /** @returns {string} */
  agora() {
    return dataHoraLocal(this.relogio());
  }
}

module.exports = { RepositorioDeSenhas };
