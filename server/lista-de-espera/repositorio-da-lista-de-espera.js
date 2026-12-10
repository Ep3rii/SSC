/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { DadosDoPedidoDeEspera, PedidoDeEspera, SituacaoDoPedidoDeEspera } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');
const { combinaComOHorario } = require('./combina-com-o-horario');

const CONSULTA_COM_PROFISSIONAL = `
  SELECT e.*, p.nome AS profissional_nome FROM lista_de_espera e LEFT JOIN profissionais p ON p.id = e.profissional_id`;
/** Os encerrados ficam visíveis por um tempo, para desfazer um engano. */
const ENCERRADOS_NA_LISTA = 30;

class RepositorioDaListaDeEspera {
  /** @param {{ banco: BancoDeDados }} dependencias */
  constructor({ banco }) {
    this.banco = banco;
  }

  /** Quem espera, do pedido mais antigo ao mais novo; depois os últimos encerrados. @returns {PedidoDeEspera[]} */
  listar() {
    const aguardando = this.banco.buscarTodos(`${CONSULTA_COM_PROFISSIONAL} WHERE e.situacao = 'aguardando' ORDER BY e.criado_em, e.id`);
    const encerrados = this.banco.buscarTodos(`${CONSULTA_COM_PROFISSIONAL}
      WHERE e.situacao <> 'aguardando' AND e.paciente <> 'Anonimizado' ORDER BY e.encerrado_em DESC, e.id DESC LIMIT ?`, ENCERRADOS_NA_LISTA);
    return [...aguardando, ...encerrados];
  }

  /** @param {number | null} id @returns {PedidoDeEspera} */
  exigirPorId(id) {
    /** @type {PedidoDeEspera | undefined} */
    const pedido = this.banco.buscarUm(`${CONSULTA_COM_PROFISSIONAL} WHERE e.id = ?`, id);
    if (!pedido) throw new ErroHttp(404, `Pedido da lista de espera não encontrado (id ${id}).`);
    return pedido;
  }

  /** @param {DadosDoPedidoDeEspera} dados @param {{ usuarioId: number, agora: string }} autoria @returns {PedidoDeEspera} */
  criar(dados, { usuarioId, agora }) {
    const { idInserido } = this.banco.executar(`INSERT INTO lista_de_espera
      (paciente, telefone, profissional_id, periodo, dias_semana, observacoes, criado_por, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    dados.paciente, dados.telefone, dados.profissional_id, dados.periodo, dados.dias_semana, dados.observacoes, usuarioId, agora);
    return this.exigirPorId(idInserido);
  }

  /** @param {number | null} id @param {DadosDoPedidoDeEspera} dados @returns {PedidoDeEspera} */
  alterar(id, dados) {
    const { id: existente } = this.exigirPorId(id);
    this.banco.executar(`UPDATE lista_de_espera SET paciente = ?, telefone = ?, profissional_id = ?, periodo = ?, dias_semana = ?, observacoes = ?
      WHERE id = ?`, dados.paciente, dados.telefone, dados.profissional_id, dados.periodo, dados.dias_semana, dados.observacoes, existente);
    return this.exigirPorId(existente);
  }

  /**
   * Voltar a "aguardando" desfaz o encerramento (e o prazo da anonimização).
   * @param {number} id @param {SituacaoDoPedidoDeEspera} situacao @param {{ agora: string, agendamentoId?: number | null }} detalhes
   * @returns {PedidoDeEspera}
   */
  mudarSituacao(id, situacao, { agora, agendamentoId = null }) {
    const encerradoEm = situacao === 'aguardando' ? null : agora;
    this.banco.executar('UPDATE lista_de_espera SET situacao = ?, encerrado_em = ?, agendamento_id = ? WHERE id = ?', situacao, encerradoEm, agendamentoId, id);
    return this.exigirPorId(id);
  }

  /** @param {{ profissional_id: number, data: string, hora: string }} horario @returns {PedidoDeEspera[]} quem aceitaria este horário */
  interessados(horario) {
    /** @type {PedidoDeEspera[]} */
    const aguardando = this.banco.buscarTodos(`${CONSULTA_COM_PROFISSIONAL} WHERE e.situacao = 'aguardando' ORDER BY e.criado_em, e.id`);
    return aguardando.filter((pedido) => combinaComOHorario(pedido, horario));
  }
}

module.exports = { RepositorioDaListaDeEspera };
