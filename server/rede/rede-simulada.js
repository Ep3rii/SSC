/** @import { DescricaoDaRede, LeituraDaRede, ResultadoDoScriptDeRede, ScriptDeRede } from '../tipos' */
const fs = require('node:fs');

/** Tempo de uma mudança simulada: o bastante para o painel mostrar "aplicando". */
const DEMORA_DA_MUDANCA_MS = 800;

/**
 * Rede de mentira, ligada por SSC_REDE_SIMULADA=1 (testes automáticos e demonstração). Faz o mesmo que o
 * rede.ps1 faz com o arquivo de estado, sem tocar na rede do computador.
 * @implements {ScriptDeRede}
 */
class RedeSimulada {
  /** @param {{ arquivoDeEstado: string }} dependencias */
  constructor({ arquivoDeEstado }) {
    this.arquivoDeEstado = arquivoDeEstado;
    /** @type {DescricaoDaRede} */
    this.rede = { nome: 'Ethernet (simulada)', ip: '192.168.0.50', gateway: '192.168.0.1', dhcp: true, virtual: false, semFio: false };
  }

  /** @returns {Promise<LeituraDaRede>} */
  async ler() {
    return { rede: { ...this.rede, dhcp: !fs.existsSync(this.arquivoDeEstado) }, erro: null };
  }

  /** @param {string} ipEsperado @returns {Promise<ResultadoDoScriptDeRede>} */
  async fixar(ipEsperado) {
    await new Promise((resolver) => { setTimeout(resolver, DEMORA_DA_MUDANCA_MS); });
    fs.writeFileSync(this.arquivoDeEstado, JSON.stringify({ ip: ipEsperado, simulada: true }));
    return { codigo: 0, mensagem: `O IP ${ipEsperado} ficou fixo neste computador.` };
  }

  /** @returns {Promise<ResultadoDoScriptDeRede>} */
  async voltarAoAutomatico() {
    await new Promise((resolver) => { setTimeout(resolver, DEMORA_DA_MUDANCA_MS); });
    fs.rmSync(this.arquivoDeEstado, { force: true });
    return { codigo: 0, mensagem: 'O computador voltou a receber o IP automaticamente do roteador.' };
  }
}

module.exports = { RedeSimulada };
