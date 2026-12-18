/** @import { EdicaoDoSsc, Logger, Relogio, SituacaoDaAtualizacao, UltimaVersaoPublicada } from '../tipos' */
/** @import { RepositorioDeConfiguracoes } from '../configuracoes/repositorio-de-configuracoes' */
const { nomeDosTermos, nomesDoManifesto } = require('./assinatura-das-versoes');
const { versaoEhMaisNova } = require('./comparar-versoes');

/**
 * O instalador deste sistema e desta edição, como sai em cada versão publicada (scripts/empacotar.mjs):
 * a edição AT baixa a AT, para continuar com atualização.
 * @param {string} versao @param {EdicaoDoSsc} edicao @param {string} plataforma @param {string} arquitetura
 * @returns {string | null} ex.: SSC-Instalador-Windows-2.27.0-AT.exe; null num sistema sem instalador
 */
function nomeDoInstalador(versao, edicao, plataforma, arquitetura) {
  if (plataforma === 'win32') return `SSC-Instalador-Windows-${versao}-${edicao}.exe`;
  if (plataforma === 'linux' && ['x64', 'arm64'].includes(arquitetura)) return `SSC-Linux-${arquitetura}-${versao}-${edicao}.run`;
  return null;
}

/**
 * A versão nova como o painel a vê, com os anexos que o "Atualizar agora" usa: o instalador deste servidor e o
 * manifesto assinado que o confere.
 * @param {UltimaVersaoPublicada} nova @param {string | null} nomeDoInstaladorDaqui
 * @returns {NonNullable<SituacaoDaAtualizacao['disponivel']>}
 */
function versaoDisponivel(nova, nomeDoInstaladorDaqui) {
  /** @param {string | null} nome */
  const anexo = (nome) => nova.arquivos.find((arquivo) => arquivo.nome === nome) ?? null;
  const { manifesto, assinatura } = nomesDoManifesto(nova.versao);
  return {
    versao: nova.versao, pagina: nova.pagina, publicadaEm: nova.publicadaEm, novidades: nova.novidades,
    instalador: anexo(nomeDoInstaladorDaqui), manifesto: anexo(manifesto), assinatura: anexo(assinatura), termos: anexo(nomeDosTermos(nova.versao)),
  };
}

/**
 * Avisa o administrador quando sai uma versão nova. Sem internet (comum em clínicas), só guarda o motivo:
 * nunca atrapalha o atendimento. A consulta pode ser desligada em Configurações.
 */
class VerificadorDeAtualizacao {
  /**
   * @param {{ buscarUltimaVersao: (() => Promise<UltimaVersaoPublicada>) | null, versaoAtual: string,
   *   configuracoes: Pick<RepositorioDeConfiguracoes, 'lerValor' | 'salvarValor'>, relogio: Relogio, logger: Logger,
   *   plataforma: string, arquitetura: string, edicao: EdicaoDoSsc }} dependencias
   */
  constructor({ buscarUltimaVersao, versaoAtual, configuracoes, relogio, logger, plataforma, arquitetura, edicao }) {
    this.buscarUltimaVersao = buscarUltimaVersao;
    this.versaoAtual = versaoAtual;
    this.configuracoes = configuracoes;
    this.relogio = relogio;
    this.logger = logger;
    this.edicao = edicao;
    this.plataforma = plataforma;
    this.arquitetura = arquitetura;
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
    return {
      atual: this.versaoAtual,
      edicao: this.edicao,
      ligado: this.ligado(),
      verificadoEm: this.verificadoEm,
      erro: this.erro,
      dispensada: this.configuracoes.lerValor('atualizacao_dispensada') || null,
      disponivel: nova && versaoDisponivel(nova, nomeDoInstalador(nova.versao, this.edicao, this.plataforma, this.arquitetura)),
    };
  }

  /** "Agora não": o aviso volta só quando sair uma versão ainda mais nova. @param {string} versao @returns {void} */
  dispensar(versao) {
    this.configuracoes.salvarValor('atualizacao_dispensada', versao);
  }
}

module.exports = { VerificadorDeAtualizacao, nomeDoInstalador };
