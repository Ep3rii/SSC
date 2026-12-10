/** @import { Logger, Relogio, SituacaoDaAtualizacao, UltimaVersaoPublicada } from '../tipos' */
/** @import { RepositorioDeConfiguracoes } from '../configuracoes/repositorio-de-configuracoes' */
const { versaoEhMaisNova } = require('./comparar-versoes');

/** O instalador de cada sistema, como sai em cada versão publicada (scripts/empacotar.mjs). */
const INSTALADOR_DO_SISTEMA = { win32: 'SSC-Instalador-Windows.exe', 'linux-x64': 'SSC-Linux-x64.run', 'linux-arm64': 'SSC-Linux-arm64.run' };

/**
 * Avisa o administrador quando sai uma versão nova. Sem internet (comum em clínicas), só guarda o motivo:
 * nunca atrapalha o atendimento. A consulta pode ser desligada em Configurações.
 */
class VerificadorDeAtualizacao {
  /**
   * @param {{ buscarUltimaVersao: (() => Promise<UltimaVersaoPublicada>) | null, versaoAtual: string,
   *   configuracoes: Pick<RepositorioDeConfiguracoes, 'lerValor' | 'salvarValor'>, relogio: Relogio, logger: Logger,
   *   plataforma: string, arquitetura: string }} dependencias
   */
  constructor({ buscarUltimaVersao, versaoAtual, configuracoes, relogio, logger, plataforma, arquitetura }) {
    this.buscarUltimaVersao = buscarUltimaVersao;
    this.versaoAtual = versaoAtual;
    this.configuracoes = configuracoes;
    this.relogio = relogio;
    this.logger = logger;
    this.nomeDoInstalador = INSTALADOR_DO_SISTEMA[/** @type {keyof typeof INSTALADOR_DO_SISTEMA} */ (plataforma === 'win32' ? plataforma : `${plataforma}-${arquitetura}`)] ?? null;
    /** @type {UltimaVersaoPublicada | null} */
    this.ultima = null;
    /** @type {string | null} */
    this.verificadoEm = null;
    /** @type {string | null} */
    this.erro = null;
  }

  /** @returns {boolean} */
  ligado() {
    return Boolean(this.buscarUltimaVersao) && this.configuracoes.lerValor('verificar_atualizacoes') !== '0';
  }

  /** @returns {Promise<void>} nunca rejeita */
  async verificar() {
    if (!this.ligado() || !this.buscarUltimaVersao) return;
    try {
      this.ultima = await this.buscarUltimaVersao();
      this.erro = null;
      this.logger.info('atualizacao_verificada', { atual: this.versaoAtual, publicada: this.ultima.versao });
    } catch (erro) {
      this.erro = erro instanceof Error ? erro.message : String(erro);
      this.logger.info('atualizacao_nao_verificada', { motivo: this.erro });
    }
    this.verificadoEm = this.relogio().toISOString();
  }

  /** @returns {SituacaoDaAtualizacao} */
  situacao() {
    const ultima = this.ultima;
    const nova = ultima && versaoEhMaisNova(ultima.versao, this.versaoAtual) ? ultima : null;
    const instalador = nova?.arquivos.find(({ nome }) => nome === this.nomeDoInstalador) ?? null;
    return {
      atual: this.versaoAtual,
      ligado: this.ligado(),
      verificadoEm: this.verificadoEm,
      erro: this.erro,
      dispensada: this.configuracoes.lerValor('atualizacao_dispensada') || null,
      disponivel: nova && { versao: nova.versao, pagina: nova.pagina, publicadaEm: nova.publicadaEm, novidades: nova.novidades, instalador },
    };
  }

  /** "Agora não": o aviso volta só quando sair uma versão ainda mais nova. @param {string} versao @returns {void} */
  dispensar(versao) {
    this.configuracoes.salvarValor('atualizacao_dispensada', versao);
  }
}

module.exports = { VerificadorDeAtualizacao };
