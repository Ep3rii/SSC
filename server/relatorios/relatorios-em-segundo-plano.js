/** @import { FiltrosDoRelatorio, PedidoDeRelatorio, RelatorioDoPeriodo } from '../tipos' */
const crypto = require('node:crypto');
const path = require('node:path');
const { ErroHttp } = require('../comum/erro-http');
const { executarEmThread } = require('../comum/executar-em-thread');

const ARQUIVO_DO_TRABALHO = path.join(__dirname, 'trabalho-de-relatorio.js');
/** Cada relatório longo ocupa um núcleo e a memória de uma consulta grande: poucos de cada vez bastam a uma clínica. */
const MAXIMO_AO_MESMO_TEMPO = 2;

/** @import { CriarTrabalho } from '../comum/executar-em-thread' */

/**
 * Os relatórios de períodos longos e a exportação das senhas, numa thread separada: o SSC segue chamando senhas
 * enquanto o gerente gera "Todo o histórico".
 */
class RelatoriosEmSegundoPlano {
  /** @param {{ caminhoDoBanco: string, pastaTemporaria: string, criarTrabalho?: CriarTrabalho }} dependencias */
  constructor({ caminhoDoBanco, pastaTemporaria, criarTrabalho }) {
    this.caminhoDoBanco = caminhoDoBanco;
    this.pastaTemporaria = pastaTemporaria;
    this.criarTrabalho = criarTrabalho;
    this.emAndamento = 0;
  }

  /**
   * @param {{ de: string, ate: string }} periodo já conferido @param {FiltrosDoRelatorio} filtros
   * @param {{ comparar?: boolean, hoje?: string }} opcoes
   * @returns {Promise<RelatorioDoPeriodo>}
   */
  relatorio(periodo, filtros, opcoes) {
    return /** @type {Promise<RelatorioDoPeriodo>} */ (this.executar({ tipo: 'relatorio', caminhoDoBanco: this.caminhoDoBanco, periodo, filtros, opcoes }));
  }

  /**
   * @param {{ de: string, ate: string }} periodo já conferido @param {FiltrosDoRelatorio} filtros
   * @returns {Promise<string>} o arquivo temporário com o CSV: quem pediu envia e apaga
   */
  async csvDasSenhas(periodo, filtros) {
    const arquivo = path.join(this.pastaTemporaria, `ssc-senhas-${crypto.randomUUID()}.csv`);
    await this.executar({ tipo: 'csv', caminhoDoBanco: this.caminhoDoBanco, periodo, filtros, arquivo });
    return arquivo;
  }

  /** @param {PedidoDeRelatorio} pedido @returns {Promise<unknown>} */
  executar(pedido) {
    if (this.emAndamento >= MAXIMO_AO_MESMO_TEMPO) {
      throw new ErroHttp(429, `Já há ${MAXIMO_AO_MESMO_TEMPO} relatórios longos sendo gerados: tente de novo em alguns segundos.`);
    }
    this.emAndamento += 1;
    return executarEmThread(ARQUIVO_DO_TRABALHO, pedido, { criarTrabalho: this.criarTrabalho }).finally(() => {
      this.emAndamento -= 1;
    });
  }
}

module.exports = { RelatoriosEmSegundoPlano };
