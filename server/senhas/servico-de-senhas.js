/** @import { RepositorioDeAgendamentos } from '../agendamentos/repositorio-de-agendamentos' */
/** @import { RepositorioDeConfiguracoes } from '../configuracoes/repositorio-de-configuracoes' */
/** @import { Local, NotificadorDasTelas, NovaSenha, Senha, StatusDaSenha } from '../tipos' */
/** @import { RepositorioDeSenhas } from './repositorio-de-senhas' */
const { ErroHttp } = require('../comum/erro-http');
const { chamadaParaTv } = require('./chamada-para-tv');

/** @type {StatusDaSenha[]} */
const STATUS_QUE_ENCERRAM = ['finalizada', 'ausente', 'cancelada'];

/** @param {NovaSenha} nova @returns {string} */
function prefixoDoCodigo({ fila, tipo }) {
  if (fila === 'consultorio') return 'C';
  if (!tipo) throw new ErroHttp(400, 'Senha da recepção sem tipo: escolha um tipo de senha.');
  return tipo.letra;
}

/** Na recepção, quem decide a preferência é o tipo da senha. @param {NovaSenha} nova @returns {NovaSenha} */
const comPreferenciaDoTipo = (nova) => (nova.fila === 'recepcao' && nova.tipo ? { ...nova, prioridade: Boolean(nova.tipo.preferencial) } : nova);

/** @param {Senha} senha @param {Local} local @returns {void} */
function exigirFilaDoLocal({ fila, codigo }, local) {
  if (fila === 'recepcao' && local.tipo !== 'guiche') throw new ErroHttp(400, `A senha ${codigo} é do totem: chame para um guichê, não para ${local.nome}.`);
  if (fila === 'consultorio' && local.tipo !== 'consultorio') {
    throw new ErroHttp(400, `A senha ${codigo} é de consultório: chame para um consultório, não para ${local.nome}.`);
  }
}

class ServicoDeSenhas {
  /**
   * @param {{ agendamentos: RepositorioDeAgendamentos, configuracoes: RepositorioDeConfiguracoes,
   *   notificador: NotificadorDasTelas, senhas: RepositorioDeSenhas }} dependencias
   */
  constructor({ agendamentos, configuracoes, notificador, senhas }) {
    this.agendamentos = agendamentos;
    this.configuracoes = configuracoes;
    this.notificador = notificador;
    this.senhas = senhas;
  }

  /** @param {NovaSenha} nova @returns {Senha} */
  emitir(nova) {
    const senha = this.senhas.criar(comPreferenciaDoTipo(nova), prefixoDoCodigo(nova));
    this.notificador.filaAtualizada(senha.fila);
    if (nova.senhaOrigemId) this.finalizarOrigem(nova.senhaOrigemId);
    return senha;
  }

  /** Paciente encaminhado: a senha da recepção que deu origem a esta está resolvida. @param {number} senhaId @returns {void} */
  finalizarOrigem(senhaId) {
    this.senhas.finalizarSeComPaciente(senhaId);
    this.notificador.filaAtualizada('recepcao');
  }

  /** @param {Local} local @param {number} usuarioId @returns {Senha} */
  chamarProxima(local, usuarioId) {
    const proxima = this.senhas.proximaParaLocal(local);
    if (!proxima) throw new ErroHttp(404, 'Não há senhas aguardando.');
    return this.chamar(proxima, local, usuarioId);
  }

  /** Chamar uma senha finaliza a que estava em atendimento no local. @param {Senha} senha @param {Local} local @param {number} usuarioId @returns {Senha} */
  chamar(senha, local, usuarioId) {
    exigirFilaDoLocal(senha, local);
    this.senhas.finalizarOutrasDoLocal(local.id, senha.id);
    const chamada = this.senhas.marcarChamada(senha.id, local.id, usuarioId);
    this.notificador.senhaChamada(chamadaParaTv(chamada, this.configuracoes.ler()));
    this.notificador.filaAtualizada(chamada.fila);
    return chamada;
  }

  /** @param {Senha} senha @param {StatusDaSenha} status @returns {Senha} */
  mudarStatus(senha, status) {
    const alterada = this.senhas.mudarStatus(senha.id, status, { encerra: STATUS_QUE_ENCERRAM.includes(status) });
    const consultaAtendida = senha.fila === 'consultorio' && status === 'finalizada';
    if (consultaAtendida && senha.agendamento_id) this.agendamentos.mudarStatus(senha.agendamento_id, 'atendido');
    this.notificador.filaAtualizada(senha.fila);
    return alterada;
  }
}

module.exports = { ServicoDeSenhas };
