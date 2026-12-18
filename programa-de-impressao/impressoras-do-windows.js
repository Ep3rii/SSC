// Impressoras do Windows pelos scripts PowerShell ao lado: o desenho da senha é feito pelo próprio Windows
// (System.Drawing), no driver da impressora, com qualquer impressora instalada (térmica, etiqueta ou comum).
/** @import { ImpressoraDoComputador, ResultadoDoPrograma, SenhaDesenhada } from '../server/tipos' */
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { textoDoMotivo } = require('./motivos-da-impressora');

/** @typedef {(script: string, argumentos: string[]) => Promise<string>} ExecutarPowershell */

class ImpressorasDoWindows {
  /** @param {{ executarPowershell: ExecutarPowershell, pastaTemporaria: string }} dependencias */
  constructor({ executarPowershell, pastaTemporaria }) {
    this.executarPowershell = executarPowershell;
    this.pastaTemporaria = pastaTemporaria;
  }

  /** @returns {Promise<ImpressoraDoComputador[]>} */
  async listar() {
    return JSON.parse(await this.executarPowershell('listar-impressoras-do-windows.ps1', []));
  }

  /**
   * O pedido vai num arquivo (e não na linha de comando): nomes com acentos e o QR inteiro chegam intactos.
   * @param {string} impressora @param {SenhaDesenhada} senha @param {string} documento nome na fila do Windows
   * @param {string} [linguagem] como imprimir, escolhido no painel: automatico, driver, escpos, epl, zpl ou tspl
   * @returns {Promise<ResultadoDoPrograma>}
   */
  async imprimir(impressora, senha, documento, linguagem = 'automatico') {
    const pedido = path.join(this.pastaTemporaria, `ssc-senha-${randomUUID()}.json`);
    await fs.writeFile(pedido, JSON.stringify({ impressora, documento, senha, linguagem }), 'utf8');
    try {
      const linhas = (await this.executarPowershell('imprimir-no-windows.ps1', [pedido])).trim().split(/\r?\n/);
      /** @type {{ ok: boolean, situacao?: string, motivo?: string, detalhe?: string }} */
      const resposta = JSON.parse(linhas.at(-1) ?? '{}');
      if (resposta.ok) return { ok: true, situacao: resposta.situacao === 'pouco_papel' ? 'pouco_papel' : 'ok' };
      return { ok: false, erro: textoDoMotivo(resposta.motivo ?? 'falha', impressora, resposta.detalhe) };
    } finally {
      await fs.rm(pedido, { force: true });
    }
  }
}

module.exports = { ImpressorasDoWindows };
