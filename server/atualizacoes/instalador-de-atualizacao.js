/** @import { ArquivoDaVersao, Logger, PacoteDaVersao, SituacaoDaInstalacao } from '../tipos' */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { ErroHttp } = require('../comum/erro-http');
const { assinaturaConfere, sha256NoManifesto } = require('./assinatura-das-versoes');

/** O instalador tem ~30 MB; numa internet lenta de clínica, alguns minutos. */
const TEMPO_LIMITE_DO_DOWNLOAD_MS = 15 * 60_000;
/** O manifesto e a assinatura têm poucos bytes. */
const TEMPO_LIMITE_DO_MANIFESTO_MS = 60_000;
const NOME_DE_INSTALADOR = /^SSC-[A-Za-z0-9.-]+\.(exe|run)$/;
const RECUSADA = 'A atualização foi recusada por segurança.';

/** @param {string} pasta @returns {void} */
const apagarPastaInteira = (pasta) => fs.rmSync(pasta, { recursive: true, force: true });

/**
 * "Atualizar agora" da edição AT: confere a assinatura própria da versão (o manifesto com o SHA-256 de cada pacote,
 * assinado pelo titular), baixa o instalador para a pasta de dados, confere com o manifesto e com o que o GitHub
 * informa, guarda um backup do banco e, no Windows, inicia a instalação silenciosa. No Linux, instalar exige root:
 * o arquivo fica no servidor e o painel mostra o comando.
 */
class InstaladorDeAtualizacao {
  /**
   * @param {{ pasta: string, origemPermitida: string, plataforma: string, chavePublica: string, logger: Pick<Logger, 'info' | 'erro'>,
   *   buscar: (endereco: string, opcoes?: RequestInit) => Promise<Response>,
   *   iniciarInstalador: (arquivo: string, usuario: string) => Promise<void>,
   *   guardarBackup: (versao: string) => string, apagarPasta?: (pasta: string) => void }} dependencias
   *   guardarBackup: a cópia do banco antes de instalar (devolve o nome do arquivo)
   */
  constructor({ pasta, origemPermitida, plataforma, chavePublica, logger, buscar, iniciarInstalador, guardarBackup, apagarPasta = apagarPastaInteira }) {
    this.pasta = pasta;
    this.origemPermitida = origemPermitida;
    this.plataforma = plataforma;
    this.chavePublica = chavePublica;
    this.logger = logger;
    this.buscar = buscar;
    this.iniciarInstalador = iniciarInstalador;
    this.guardarBackup = guardarBackup;
    this.apagarPasta = apagarPasta;
    /** @type {SituacaoDaInstalacao} */
    this.estado = { etapa: 'parada', versao: null, erro: null, comando: null };
  }

  /** @returns {SituacaoDaInstalacao} */
  situacao() {
    return { ...this.estado };
  }

  /**
   * Confere o pedido na hora (erros viram resposta HTTP) e segue em segundo plano; a promessa nunca rejeita.
   * @param {PacoteDaVersao} pacote @param {string} versao @param {string} usuario login de quem pediu (vai para o registro do aceite)
   * @returns {Promise<void>}
   */
  iniciar(pacote, versao, usuario) {
    if (['baixando', 'instalando'].includes(this.estado.etapa)) throw new ErroHttp(409, 'Já há uma atualização em andamento. Aguarde.');
    if (!NOME_DE_INSTALADOR.test(pacote.instalador.nome)) throw new ErroHttp(400, `Nome de instalador inválido: "${pacote.instalador.nome.slice(0, 60)}".`);
    for (const arquivo of [pacote.instalador, pacote.manifesto, pacote.assinatura]) {
      if (arquivo && !arquivo.endereco.startsWith(this.origemPermitida)) {
        throw new ErroHttp(400, `O arquivo ${arquivo.nome.slice(0, 60)} não vem do endereço oficial das versões do SSC (esperado ${this.origemPermitida}…).`);
      }
    }
    this.estado = { etapa: 'baixando', versao, erro: null, comando: null };
    return this.baixarEInstalar(pacote, versao, usuario);
  }

  /** @param {PacoteDaVersao} pacote @param {string} versao @param {string} usuario @returns {Promise<void>} */
  async baixarEInstalar(pacote, versao, usuario) {
    const destino = path.join(this.pasta, pacote.instalador.nome);
    try {
      const sha256 = await this.sha256Assinado(pacote);
      await this.baixar(pacote.instalador, destino, sha256);
      const backup = this.guardarBackup(versao);
      this.logger.info('atualizacao_baixada', { versao, arquivo: pacote.instalador.nome, backup });
      if (this.plataforma !== 'win32') {
        this.estado = { etapa: 'pronta', versao, erro: null, comando: `sudo sh ${destino}` };
        return;
      }
      this.estado = { etapa: 'instalando', versao, erro: null, comando: null };
      await this.iniciarInstalador(destino, usuario);
    } catch (erro) {
      fs.rmSync(destino, { force: true });
      const motivo = erro instanceof Error ? erro.message : String(erro);
      this.estado = { etapa: 'erro', versao, erro: motivo, comando: null };
      this.logger.erro('atualizacao_falhou', erro, { versao });
    }
  }

  /**
   * Um arquivo pequeno da versão (os Termos), baixado e conferido com o manifesto assinado, como o instalador.
   * @param {PacoteDaVersao} pacote @param {ArquivoDaVersao} arquivo @returns {Promise<Buffer>} lança se não conferir
   */
  async baixarConferido(pacote, arquivo) {
    if (!arquivo.endereco.startsWith(this.origemPermitida)) throw new Error(`O arquivo ${arquivo.nome.slice(0, 60)} não vem do endereço oficial das versões do SSC.`);
    const [sha256Assinado, conteudo] = await Promise.all([this.sha256Assinado(pacote, arquivo.nome), this.baixarPequeno(arquivo)]);
    const sha256 = crypto.createHash('sha256').update(conteudo).digest('hex');
    if (sha256 !== sha256Assinado) throw new Error(`O arquivo ${arquivo.nome} baixado é diferente do assinado (SHA-256 ${sha256.slice(0, 12)}…). ${RECUSADA}`);
    return conteudo;
  }

  /**
   * O SHA-256 de um arquivo da versão (por padrão, o instalador) segundo o manifesto assinado pelo titular.
   * @param {PacoteDaVersao} pacote @param {string} [nome] @returns {Promise<string>} lança se faltar a assinatura ou ela não conferir
   */
  async sha256Assinado({ instalador, manifesto, assinatura }, nome = instalador.nome) {
    if (!manifesto || !assinatura) throw new Error(`Esta versão não traz a assinatura do SSC. ${RECUSADA} Instale à mão pela página da versão.`);
    const [textoDoManifesto, textoDaAssinatura] = await Promise.all([manifesto, assinatura].map((arquivo) => this.baixarPequeno(arquivo)));
    if (!assinaturaConfere(textoDoManifesto, textoDaAssinatura.toString('utf8'), this.chavePublica)) {
      throw new Error(`A assinatura da versão não confere: os arquivos podem ter sido alterados. ${RECUSADA} Avise o suporte.`);
    }
    const sha256 = sha256NoManifesto(textoDoManifesto.toString('utf8'), nome);
    if (!sha256) throw new Error(`O manifesto assinado não traz o ${nome}. ${RECUSADA}`);
    return sha256;
  }

  /** @param {ArquivoDaVersao} arquivo @returns {Promise<Buffer>} */
  async baixarPequeno(arquivo) {
    const resposta = await this.buscar(arquivo.endereco, { redirect: 'follow', signal: AbortSignal.timeout(TEMPO_LIMITE_DO_MANIFESTO_MS) });
    if (!resposta.ok) throw new Error(`O download de ${arquivo.nome} respondeu ${resposta.status}.`);
    return Buffer.from(await resposta.arrayBuffer());
  }

  /** @param {ArquivoDaVersao} arquivo @param {string} destino @param {string} sha256Assinado @returns {Promise<void>} */
  async baixar(arquivo, destino, sha256Assinado) {
    const resposta = await this.buscar(arquivo.endereco, { redirect: 'follow', signal: AbortSignal.timeout(TEMPO_LIMITE_DO_DOWNLOAD_MS) });
    if (!resposta.ok) throw new Error(`O download do instalador respondeu ${resposta.status}.`);
    const conteudo = Buffer.from(await resposta.arrayBuffer());
    const sha256 = crypto.createHash('sha256').update(conteudo).digest('hex');
    const tamanhoErrado = arquivo.tamanho !== null && conteudo.length !== arquivo.tamanho;
    if (tamanhoErrado || sha256 !== sha256Assinado || (arquivo.sha256 && sha256 !== arquivo.sha256)) {
      throw new Error(`O arquivo baixado é diferente do publicado (${conteudo.length} bytes, SHA-256 ${sha256.slice(0, 12)}…). Tente de novo.`);
    }
    fs.mkdirSync(this.pasta, { recursive: true });
    fs.writeFileSync(destino, conteudo, { mode: 0o700 });
  }

  /**
   * Ao iniciar o servidor: o instalador da atualização anterior já foi usado. No Windows ele ainda pode estar
   * rodando (foi ele que reiniciou o serviço) e não se deixa apagar: fica para a próxima subida, sem derrubar esta.
   * @returns {void}
   */
  limparSobras() {
    try {
      this.apagarPasta(this.pasta);
    } catch (erro) {
      this.logger.erro('sobras_da_atualizacao_ficaram', erro, { pasta: this.pasta });
    }
  }
}

module.exports = { InstaladorDeAtualizacao };
