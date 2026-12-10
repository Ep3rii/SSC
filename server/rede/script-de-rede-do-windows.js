/** @import { DescricaoDaRede, LeituraDaRede, ResultadoDoScriptDeRede, ScriptDeRede } from '../tipos' */
const fs = require('node:fs');
const path = require('node:path');

// O mesmo rede.ps1 do instalador (fica em C:\SSC). O serviço roda como SYSTEM, então pode mudar a rede.
const TEMPO_PARA_LER_MS = 60_000;
// fixar testa o roteador por até 20 s e pode desfazer: folga para o netsh
const TEMPO_PARA_MUDAR_MS = 120_000;

/** O rede.ps1 grava um INI em UTF-16 ("[Rede]", "Ip=...", "Erro=..."). @param {string} texto @returns {LeituraDaRede} */
function lerRespostaDoScript(texto) {
  const campos = Object.fromEntries(texto.replace(/^\uFEFF/, '').split(/\r?\n/)
    .map((linha) => linha.match(/^([A-Za-z]+)=(.*)$/)).filter((achado) => achado !== null)
    .map((achado) => [/** @type {RegExpMatchArray} */ (achado)[1], /** @type {RegExpMatchArray} */ (achado)[2].trim()]));
  if (!campos.Ip) return { rede: null, erro: campos.Erro || null };
  /** @type {DescricaoDaRede} */
  const rede = {
    nome: campos.Nome ?? '', ip: campos.Ip, gateway: campos.Gateway ?? '',
    dhcp: campos.Dhcp === '1', virtual: campos.Virtual === '1', semFio: campos.SemFio === '1',
  };
  return { rede, erro: null };
}

/**
 * @typedef {(programa: string, argumentos: string[], opcoes: { tempoLimiteMs: number }) => Promise<{ codigo: number, saida: string }>} ExecutarProcesso
 */

/** @implements {ScriptDeRede} */
class ScriptDeRedeDoWindows {
  /**
   * @param {{ caminhoDoScript: string, arquivoDeEstado: string, pastaDeTrabalho: string, powershell: string,
   *   executarProcesso: ExecutarProcesso }} dependencias
   */
  constructor({ caminhoDoScript, arquivoDeEstado, pastaDeTrabalho, powershell, executarProcesso }) {
    this.caminhoDoScript = caminhoDoScript;
    this.arquivoDeEstado = arquivoDeEstado;
    this.pastaDeTrabalho = pastaDeTrabalho;
    this.powershell = powershell;
    this.executarProcesso = executarProcesso;
  }

  /** @param {string[]} argumentos @param {number} tempoLimiteMs */
  rodar(argumentos, tempoLimiteMs) {
    const comando = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', this.caminhoDoScript, ...argumentos, '-Estado', this.arquivoDeEstado];
    return this.executarProcesso(this.powershell, comando, { tempoLimiteMs });
  }

  /** @returns {Promise<LeituraDaRede>} */
  async ler() {
    const saida = path.join(this.pastaDeTrabalho, 'rede-info.ini');
    fs.rmSync(saida, { force: true });
    const { codigo, saida: texto } = await this.rodar(['-Acao', 'Info', '-Saida', saida], TEMPO_PARA_LER_MS);
    if (!fs.existsSync(saida)) return { rede: null, erro: `o verificador de rede falhou (código ${codigo}): ${texto.trim().slice(0, 200)}` };
    const leitura = lerRespostaDoScript(fs.readFileSync(saida, 'utf16le'));
    fs.rmSync(saida, { force: true });
    return leitura;
  }

  /** @param {string} ipEsperado @returns {Promise<ResultadoDoScriptDeRede>} */
  async fixar(ipEsperado) {
    const { codigo, saida } = await this.rodar(['-Acao', 'Fixar', '-IpEsperado', ipEsperado], TEMPO_PARA_MUDAR_MS);
    return { codigo, mensagem: saida.trim() };
  }

  /** @returns {Promise<ResultadoDoScriptDeRede>} */
  async voltarAoAutomatico() {
    const { codigo, saida } = await this.rodar(['-Acao', 'Automatico'], TEMPO_PARA_MUDAR_MS);
    return { codigo, mensagem: saida.trim() };
  }
}

module.exports = { ScriptDeRedeDoWindows, lerRespostaDoScript };
