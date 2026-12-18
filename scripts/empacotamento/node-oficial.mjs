// Node.js oficial embutido nos pacotes, conferido pelo SHA-256 publicado em nodejs.org.
import path from 'node:path';
import { baixarConferido, baixarTexto } from './comandos-externos.mjs';

/** @typedef {import('./tipos-do-empacotamento.mjs').ContextoDoEmpacotamento} ContextoDoEmpacotamento */
/** @typedef {import('./tipos-do-empacotamento.mjs').BaixarNode} BaixarNode */

/**
 * A lista de somas é lida uma vez; cada pacote baixa só o arquivo da sua plataforma.
 * @param {ContextoDoEmpacotamento} contexto @returns {Promise<BaixarNode>}
 */
export async function criarBaixadorDoNode({ temp, versaoDoNode, registrar }) {
  // versão exata, não a última da linha: o mesmo commit gera os mesmos pacotes (empacotamento reproduzível)
  const base = `https://nodejs.org/dist/v${versaoDoNode}`;
  const linhasDasSomas = (await baixarTexto(`${base}/SHASUMS256.txt`)).split('\n').map((linha) => linha.trim());
  /** @type {Map<string, Promise<import('./tipos-do-empacotamento.mjs').NodeBaixado>>} o servidor e o programa de impressão usam o mesmo arquivo */
  const baixados = new Map();
  /** @param {string} sufixo */
  const baixar = async (sufixo) => {
    const linha = linhasDasSomas.find((texto) => /node-v[\d.]+-/.test(texto) && texto.endsWith(`-${sufixo}`));
    if (!linha) throw new Error(`Node.js ${versaoDoNode} sem o arquivo "-${sufixo}" em ${base}/SHASUMS256.txt`);
    const [shaEsperado, arquivo] = linha.split(/\s+/);
    registrar('baixando_node', { arquivo });
    const destino = path.join(temp, arquivo);
    await baixarConferido(`${base}/${arquivo}`, destino, shaEsperado);
    return { arquivo, destino };
  };
  return (sufixo) => {
    if (!baixados.has(sufixo)) baixados.set(sufixo, baixar(sufixo));
    return /** @type {Promise<import('./tipos-do-empacotamento.mjs').NodeBaixado>} */ (baixados.get(sufixo));
  };
}
