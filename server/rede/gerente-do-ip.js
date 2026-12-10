/** @import { DescricaoDaRede, Logger, NotificadorDasTelas, OperacaoDeIp, Relogio, ScriptDeRede, SituacaoDoIp, UsuarioDaSessao } from '../tipos' */
/** @import { TrilhaDeAuditoria } from '../auditoria/trilha-de-auditoria' */
const { ErroHttp } = require('../comum/erro-http');

/** Códigos de saída do rede.ps1. */
const SITUACAO_DO_CODIGO = { 0: 'ok', 1: 'falhou', 2: 'nao_aplicavel', 3: 'desfeito' };
const AUDITORIA_DA_ACAO = { fixar: { ok: 'ip_fixado', erro: 'ip_fixar_falhou' }, automatico: { ok: 'ip_automatico', erro: 'ip_automatico_falhou' } };
const ACOES = ['fixar', 'automatico'];

/** Só faz sentido fixar uma placa física que hoje recebe o IP do roteador. @param {DescricaoDaRede | null} rede */
const podeFixar = (rede) => Boolean(rede && rede.dhcp && !rede.virtual);

/**
 * "Manter sempre este IP" e "Voltar ao IP automático" pelo painel. Uma mudança por vez, em segundo plano:
 * o rede.ps1 testa o roteador por até 20 s e desfaz sozinho se a rede não voltar, e a conexão do próprio
 * painel pode piscar nesse meio-tempo. O painel acompanha pela situação.
 */
class GerenteDoIp {
  /**
   * @param {{ script: ScriptDeRede | null, estadoFixado: { existe: () => boolean }, descobrirIp: () => Promise<string | null>,
   *   relogio: Relogio, logger: Logger,
   *   auditoria: Pick<TrilhaDeAuditoria, 'registrar'>, notificador: Pick<NotificadorDasTelas, 'redeAlterada'> }} dependencias
   */
  constructor({ script, estadoFixado, descobrirIp, relogio, logger, auditoria, notificador }) {
    this.script = script;
    this.descobrirIp = descobrirIp;
    this.estadoFixado = estadoFixado;
    this.relogio = relogio;
    this.logger = logger;
    this.auditoria = auditoria;
    this.notificador = notificador;
    /** @type {OperacaoDeIp | null} */
    this.operacao = null;
    /** @type {Promise<void>} */
    this.tarefa = Promise.resolve();
    // entre conferir a rede e começar a mudança há uma espera: um segundo pedido não passa nesse intervalo
    this.preparando = false;
  }

  /** @returns {Promise<SituacaoDoIp>} */
  async situacao() {
    const base = { fixadoPeloSsc: this.estadoFixado.existe(), operacao: this.operacao };
    // sem o rede.ps1 (Linux), o painel ainda mostra o IP, para a clínica reservá-lo no roteador
    if (!this.script) return { suportado: false, rede: null, ...base, podeFixar: false, erro: null, ipDoServidor: await this.descobrirIp() };
    // durante a mudança a rede está instável: não roda outro PowerShell ao mesmo tempo
    if (this.operacao?.situacao === 'andamento') return { suportado: true, rede: null, ...base, podeFixar: false, erro: null, ipDoServidor: null };
    const { rede, erro } = await this.script.ler();
    return { suportado: true, rede, ...base, podeFixar: podeFixar(rede) && !base.fixadoPeloSsc, erro, ipDoServidor: rede?.ip ?? null };
  }

  /**
   * @param {string} acao 'fixar' | 'automatico'
   * @param {UsuarioDaSessao} autor
   * @returns {Promise<OperacaoDeIp>} já em andamento
   */
  async iniciar(acao, autor) {
    if (!ACOES.includes(acao)) throw new ErroHttp(400, `Ação de rede inválida: recebido "${String(acao).slice(0, 20)}", esperado ${ACOES.join(' ou ')}.`);
    const script = this.script;
    if (!script) throw new ErroHttp(400, 'A rede deste servidor não pode ser mudada por este painel. Reserve o IP no roteador da clínica.');
    if (this.preparando || this.operacao?.situacao === 'andamento') {
      throw new ErroHttp(409, 'Uma mudança de rede já está em andamento. Aguarde terminar.');
    }
    this.preparando = true;
    /** @type {DescricaoDaRede | null} */
    let rede;
    try {
      ({ rede } = await script.ler());
      this.exigirPermitida(acao, rede);
    } finally {
      this.preparando = false;
    }
    /** @type {OperacaoDeIp} */
    const operacao = { acao: /** @type {'fixar' | 'automatico'} */ (acao), situacao: 'andamento', mensagem: '', inicio: this.relogio().toISOString() };
    this.operacao = operacao;
    // começa no próximo ciclo: a resposta do pedido sai antes de a rede piscar
    this.tarefa = new Promise((resolver) => { setImmediate(resolver); })
      .then(() => this.executar(script, operacao, /** @type {DescricaoDaRede} */ (rede), autor));
    return operacao;
  }

  /** @param {string} acao @param {DescricaoDaRede | null} rede @returns {void} */
  exigirPermitida(acao, rede) {
    if (acao === 'automatico' && !this.estadoFixado.existe()) {
      throw new ErroHttp(400, 'O painel só volta ao automático o IP que o SSC fixou; este IP foi configurado de outra forma.');
    }
    if (acao === 'fixar' && (!podeFixar(rede) || this.estadoFixado.existe())) {
      throw new ErroHttp(400, 'A rede atual não permite fixar o IP por aqui: sem rede, conexão virtual ou IP já fixo.');
    }
  }

  /** @param {ScriptDeRede} script @param {OperacaoDeIp} operacao @param {DescricaoDaRede} rede @param {UsuarioDaSessao} autor */
  async executar(script, operacao, rede, autor) {
    try {
      const { codigo, mensagem } = operacao.acao === 'fixar' ? await script.fixar(rede.ip) : await script.voltarAoAutomatico();
      operacao.situacao = /** @type {OperacaoDeIp['situacao']} */ (SITUACAO_DO_CODIGO[/** @type {0|1|2|3} */ (codigo)] ?? 'falhou');
      operacao.mensagem = mensagem;
    } catch (erro) {
      operacao.situacao = 'falhou';
      operacao.mensagem = erro instanceof Error ? erro.message : String(erro);
      this.logger.erro('rede_mudanca_falhou', erro, { acao: operacao.acao });
    }
    const nomes = AUDITORIA_DA_ACAO[operacao.acao];
    this.auditoria.registrar({ acao: operacao.situacao === 'ok' ? nomes.ok : nomes.erro, detalhe: `${rede.ip}: ${operacao.mensagem}`, autor });
    this.logger.info('rede_mudanca_concluida', { acao: operacao.acao, situacao: operacao.situacao });
    this.notificador.redeAlterada();
  }

  /** Para testes e para o encerramento: espera a mudança em andamento terminar. @returns {Promise<void>} */
  aguardar() {
    return this.tarefa;
  }
}

module.exports = { GerenteDoIp };
