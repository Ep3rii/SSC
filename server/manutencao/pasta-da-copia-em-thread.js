/** @import { CopiaDoBackupListada, EspacoEmDisco } from '../tipos' */
/** @import { CriarTrabalho } from '../comum/executar-em-thread' */
/** @import { CifragemDaCopia } from './backup-cifrado' */
const path = require('node:path');
const { ErroHttp } = require('../comum/erro-http');
const { PrazoDaThreadVencido, executarEmThread } = require('../comum/executar-em-thread');

const ARQUIVO_DO_TRABALHO = path.join(__dirname, 'trabalho-da-pasta-da-copia.js');
/** Conferir, listar e medir são instantâneos num pen drive; mais que isso, a pasta está fora do ar. */
const PRAZO_DA_CONSULTA_MS = 5000;
/** Copiar anos de banco por uma rede lenta pode levar minutos. */
const PRAZO_DA_COPIA_MS = 30 * 60_000;

/**
 * As operações na pasta da cópia do backup, cada uma numa thread com prazo: um pen drive tirado ou uma pasta da rede
 * fora do ar não param o SSC (pasta-da-copia.js tem o que cada uma faz).
 */
class PastaDaCopiaEmThread {
  /** @param {{ criarTrabalho?: CriarTrabalho }} [dependencias] */
  constructor({ criarTrabalho } = {}) {
    this.criarTrabalho = criarTrabalho;
  }

  /** @param {string} destino @returns {Promise<void>} */
  async conferirGravavel(destino) {
    await this.executar('conferirGravavel', destino, destino, PRAZO_DA_CONSULTA_MS);
  }

  /**
   * @param {{ origem: string, destino: string, nome: string, cifragem: CifragemDaCopia | null, diasMantidos: number }} pedido
   * @returns {Promise<string | null>}
   */
  async copiar(pedido) {
    return /** @type {string | null} */ (await this.executar('copiar', pedido, pedido.destino, PRAZO_DA_COPIA_MS));
  }

  /** @param {string} destino @returns {Promise<CopiaDoBackupListada[]>} */
  async listar(destino) {
    return /** @type {CopiaDoBackupListada[]} */ (await this.executar('listar', destino, destino, PRAZO_DA_CONSULTA_MS));
  }

  /** @param {string} destino @returns {Promise<EspacoEmDisco | null>} */
  async medir(destino) {
    return /** @type {EspacoEmDisco | null} */ (await this.executar('medir', destino, destino, PRAZO_DA_CONSULTA_MS));
  }

  /**
   * @param {{ destino: string, nome: string, saida: string, decifrar: boolean, cifragem: CifragemDaCopia | null }} pedido
   * @returns {Promise<void>}
   */
  async trazer(pedido) {
    await this.executar('trazer', pedido, pedido.destino, PRAZO_DA_COPIA_MS);
  }

  /**
   * @param {string} operacao @param {unknown} argumento @param {string} destino para a mensagem do prazo @param {number} prazoMs
   * @returns {Promise<unknown>} o resultado; um erro da operação volta como ErroHttp com o status dela
   */
  async executar(operacao, argumento, destino, prazoMs) {
    const resposta = /** @type {{ resultado?: unknown, erro?: { mensagem: string, status: number } }} */ (
      await executarEmThread(ARQUIVO_DO_TRABALHO, { operacao, argumento }, { prazoMs, criarTrabalho: this.criarTrabalho }).catch((erro) => {
        if (!(erro instanceof PrazoDaThreadVencido)) throw erro;
        throw new ErroHttp(504, `A pasta ${destino} não respondeu em ${Math.round(prazoMs / 1000)} s: confira se o pen drive está conectado `
          + 'ou se a pasta da rede está acessível.');
      }));
    if (resposta.erro) throw new ErroHttp(resposta.erro.status, resposta.erro.mensagem);
    return resposta.resultado;
  }
}

module.exports = { PastaDaCopiaEmThread };
