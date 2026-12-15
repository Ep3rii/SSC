/** @import { ArquivoDaVersao, Logger, SituacaoDaInstalacao } from '../tipos' */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { ErroHttp } = require('../comum/erro-http');

/** O instalador tem ~30 MB; numa internet lenta de clínica, alguns minutos. */
const TEMPO_LIMITE_DO_DOWNLOAD_MS = 15 * 60_000;
const NOME_DE_INSTALADOR = /^SSC-[A-Za-z0-9.-]+\.(exe|run)$/;

/**
 * "Atualizar agora" da edição AT: baixa o instalador da versão nova para a pasta de dados, confere com o que o
 * GitHub publicou (tamanho e SHA-256) e, no Windows, inicia a instalação silenciosa, que para o serviço e o
 * instala de novo. No Linux, instalar exige root: o arquivo fica no servidor e o painel mostra o comando.
 */
class InstaladorDeAtualizacao {
  /**
   * @param {{ pasta: string, origemPermitida: string, plataforma: string, logger: Pick<Logger, 'info' | 'erro'>,
   *   buscar: (endereco: string, opcoes?: RequestInit) => Promise<Response>,
   *   iniciarInstalador: (arquivo: string, usuario: string) => Promise<void> }} dependencias
   */
  constructor({ pasta, origemPermitida, plataforma, logger, buscar, iniciarInstalador }) {
    this.pasta = pasta;
    this.origemPermitida = origemPermitida;
    this.plataforma = plataforma;
    this.logger = logger;
    this.buscar = buscar;
    this.iniciarInstalador = iniciarInstalador;
    /** @type {SituacaoDaInstalacao} */
    this.estado = { etapa: 'parada', versao: null, erro: null, comando: null };
  }

  /** @returns {SituacaoDaInstalacao} */
  situacao() {
    return { ...this.estado };
  }

  /**
   * Confere o pedido na hora (erros viram resposta HTTP) e segue em segundo plano; a promessa nunca rejeita.
   * @param {ArquivoDaVersao} arquivo @param {string} versao @param {string} usuario login de quem pediu (vai para o registro do aceite)
   * @returns {Promise<void>}
   */
  iniciar(arquivo, versao, usuario) {
    if (['baixando', 'instalando'].includes(this.estado.etapa)) throw new ErroHttp(409, 'Já há uma atualização em andamento. Aguarde.');
    if (!NOME_DE_INSTALADOR.test(arquivo.nome)) throw new ErroHttp(400, `Nome de instalador inválido: "${arquivo.nome.slice(0, 60)}".`);
    if (!arquivo.endereco.startsWith(this.origemPermitida)) {
      throw new ErroHttp(400, `O instalador não vem do endereço oficial das versões do SSC (esperado ${this.origemPermitida}…).`);
    }
    this.estado = { etapa: 'baixando', versao, erro: null, comando: null };
    return this.baixarEInstalar(arquivo, versao, usuario);
  }

  /** @param {ArquivoDaVersao} arquivo @param {string} versao @param {string} usuario @returns {Promise<void>} */
  async baixarEInstalar(arquivo, versao, usuario) {
    const destino = path.join(this.pasta, arquivo.nome);
    try {
      await this.baixar(arquivo, destino);
      this.logger.info('atualizacao_baixada', { versao, arquivo: arquivo.nome });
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

  /** @param {ArquivoDaVersao} arquivo @param {string} destino @returns {Promise<void>} */
  async baixar(arquivo, destino) {
    const resposta = await this.buscar(arquivo.endereco, { redirect: 'follow', signal: AbortSignal.timeout(TEMPO_LIMITE_DO_DOWNLOAD_MS) });
    if (!resposta.ok) throw new Error(`O download do instalador respondeu ${resposta.status}.`);
    const conteudo = Buffer.from(await resposta.arrayBuffer());
    const sha256 = crypto.createHash('sha256').update(conteudo).digest('hex');
    const tamanhoErrado = arquivo.tamanho !== null && conteudo.length !== arquivo.tamanho;
    if (tamanhoErrado || (arquivo.sha256 && sha256 !== arquivo.sha256)) {
      throw new Error(`O arquivo baixado é diferente do publicado (${conteudo.length} bytes, SHA-256 ${sha256.slice(0, 12)}…). Tente de novo.`);
    }
    fs.mkdirSync(this.pasta, { recursive: true });
    fs.writeFileSync(destino, conteudo, { mode: 0o700 });
  }

  /** Ao iniciar o servidor: o instalador da atualização anterior já foi usado. @returns {void} */
  limparSobras() {
    fs.rmSync(this.pasta, { recursive: true, force: true });
  }
}

module.exports = { InstaladorDeAtualizacao };
