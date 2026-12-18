/** @import { RepositorioDeAgendamentos } from '../agendamentos/repositorio-de-agendamentos' */
/** @import { RepositorioDeConfiguracoes } from '../configuracoes/repositorio-de-configuracoes' */
/** @import { RepositorioDeLocais } from '../locais/repositorio-de-locais' */
/** @import { Local, NotificadorDasTelas, NovaSenha, Senha, StatusDaSenha } from '../tipos' */
/** @import { RepositorioDeSenhas } from './repositorio-de-senhas' */
const { ErroHttp } = require('../comum/erro-http');
const { chamadaParaTv } = require('./chamada-para-tv');
const { exigirTransicao } = require('./transicoes-de-status');

/** @type {StatusDaSenha[]} */
const STATUS_QUE_ENCERRAM = ['finalizada', 'ausente', 'cancelada'];
/** @type {StatusDaSenha[]} */
const COM_O_PACIENTE = ['chamada', 'em_atendimento'];
/** O "Desfazer" do aviso aparece por alguns segundos; a volta vale um pouco mais, para o pedido chegar com folga. */
const PRAZO_PARA_DESFAZER_S = 120;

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
   * @param {{ agendamentos: RepositorioDeAgendamentos, configuracoes: RepositorioDeConfiguracoes, locais: RepositorioDeLocais,
   *   notificador: NotificadorDasTelas, senhas: RepositorioDeSenhas, emTransacao: <T>(operacao: () => T) => T }} dependencias
   *   emTransacao: as operações com mais de um passo (chamar, encaminhar, finalizar a consulta) gravam tudo ou nada
   */
  constructor({ agendamentos, configuracoes, locais, notificador, senhas, emTransacao }) {
    this.emTransacao = emTransacao;
    this.agendamentos = agendamentos;
    this.configuracoes = configuracoes;
    this.locais = locais;
    this.notificador = notificador;
    this.senhas = senhas;
  }

  /** @param {NovaSenha} nova @returns {Senha} */
  emitir(nova) {
    // encaminhar: a senha nova do consultório e o fim da senha da recepção que a originou vão juntos
    const senha = this.emTransacao(() => {
      const criada = this.senhas.criar(comPreferenciaDoTipo(nova), prefixoDoCodigo(nova));
      if (nova.senhaOrigemId) this.senhas.finalizarSeComPaciente(nova.senhaOrigemId);
      return criada;
    });
    this.notificador.filaAtualizada(senha.fila);
    if (nova.senhaOrigemId) this.notificador.filaAtualizada('recepcao');
    return senha;
  }

  /**
   * @param {Local} local @param {number} usuarioId
   * @param {number | null} [atualVista] a senha atual do local na tela de quem chamou (ver exigirTelaEmDia)
   * @returns {Senha}
   */
  chamarProxima(local, usuarioId, atualVista) {
    this.exigirTelaEmDia(local, atualVista);
    const proxima = this.senhas.proximaParaLocal(local);
    if (!proxima) throw new ErroHttp(404, 'Não há senhas aguardando.');
    return this.chamar(proxima, local, usuarioId);
  }

  /**
   * Chamar uma senha finaliza a que estava em atendimento no local; chamar a própria senha atual é rechamar.
   * @param {Senha} senha @param {Local} local @param {number} usuarioId
   * @param {number | null} [atualVista] a senha atual do local na tela de quem chamou (ver exigirTelaEmDia)
   * @returns {Senha}
   */
  chamar(senha, local, usuarioId, atualVista) {
    exigirFilaDoLocal(senha, local);
    const comOPaciente = COM_O_PACIENTE.includes(senha.status);
    if (comOPaciente && senha.local_id !== local.id) {
      const onde = senha.local_id ? this.locais.exigirPorId(senha.local_id).nome : 'outro local';
      throw new ErroHttp(409, `A senha ${senha.codigo} já foi chamada no ${onde}. A tela foi atualizada: confira antes de chamar.`);
    }
    if (!comOPaciente) this.exigirTelaEmDia(local, atualVista);
    // a senha anterior do local termina e a nova é chamada juntas: nunca uma sem a outra
    const chamada = this.emTransacao(() => {
      this.senhas.finalizarOutrasDoLocal(local.id, senha.id);
      return this.senhas.marcarChamada(senha.id, local.id, usuarioId);
    });
    this.notificador.senhaChamada(chamadaParaTv(chamada, this.configuracoes.ler()));
    this.notificador.filaAtualizada(chamada.fila);
    return chamada;
  }

  /**
   * A tela que chama manda a senha atual do local como ela a vê (null = nenhuma). Se o local já está com outra, a
   * tela estava desatualizada (clique duplo, outra aba aberta): recusa, em vez de encerrar um paciente que ninguém
   * atendeu. Sem atualVista (undefined), não confere: chamadas que não vêm do Atendimento.
   * @param {Local} local @param {number | null | undefined} atualVista @returns {void}
   */
  exigirTelaEmDia(local, atualVista) {
    if (atualVista === undefined) return;
    const atual = this.senhas.atualDoLocal(local.id);
    if ((atual?.id ?? null) === atualVista) return;
    throw new ErroHttp(409, atual
      ? `${local.nome} já está com a senha ${atual.codigo}. A tela foi atualizada: confira antes de chamar de novo.`
      : `A senha que a tela mostrava no ${local.nome} já foi encerrada. A tela foi atualizada: confira antes de chamar de novo.`);
  }

  /**
   * O "Desfazer" de um Finalizar dado sem querer (tecla F, toque errado): a senha volta a estar com o paciente, e a
   * consulta, se houver, volta a "chegou". Fora do prazo, ou com o local já em outra senha, não volta: finalizada não
   * volta à fila (transicoes-de-status.js), esta é a única exceção, e fica na auditoria.
   * @param {Senha} senha @param {StatusDaSenha} anterior a situação antes de finalizar @returns {Senha}
   */
  desfazerFinalizacao(senha, anterior) {
    if (!COM_O_PACIENTE.includes(anterior)) throw new ErroHttp(400, `Só dá para voltar a uma senha chamada ou em atendimento; recebido "${anterior}".`);
    if (!this.senhas.finalizadaHaPouco(senha.id, PRAZO_PARA_DESFAZER_S)) {
      throw new ErroHttp(409, `Não dá mais para desfazer: a senha ${senha.codigo} foi finalizada há mais de 2 minutos.`);
    }
    const outra = senha.local_id ? this.senhas.atualDoLocal(senha.local_id) : undefined;
    if (outra) throw new ErroHttp(409, `Não dá para desfazer: o local já está com a senha ${outra.codigo}.`);
    const voltou = this.emTransacao(() => {
      const reaberta = this.senhas.mudarStatus(senha.id, anterior, { encerra: false });
      if (senha.fila === 'consultorio' && senha.agendamento_id) this.agendamentos.mudarStatus(senha.agendamento_id, 'chegou');
      return reaberta;
    });
    this.notificador.filaAtualizada(senha.fila);
    return voltou;
  }

  /** @param {Senha} senha @param {StatusDaSenha} status @returns {Senha} */
  mudarStatus(senha, status) {
    exigirTransicao(senha, status);
    const consultaAtendida = senha.fila === 'consultorio' && status === 'finalizada';
    const alterada = this.emTransacao(() => {
      const mudada = this.senhas.mudarStatus(senha.id, status, { encerra: STATUS_QUE_ENCERRAM.includes(status) });
      if (consultaAtendida && senha.agendamento_id) this.agendamentos.mudarStatus(senha.agendamento_id, 'atendido');
      return mudada;
    });
    this.notificador.filaAtualizada(senha.fila);
    return alterada;
  }
}

module.exports = { ServicoDeSenhas };
