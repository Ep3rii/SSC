// Roda numa thread separada: uma operação na pasta da cópia do backup (pasta-da-copia.js). O erro volta como
// mensagem, com o status HTTP, porque uma exceção não atravessa a thread com os campos dela.
const { parentPort, workerData } = require('node:worker_threads');
const { OPERACOES_DA_PASTA } = require('./pasta-da-copia');

/**
 * @param {{ operacao: keyof typeof OPERACOES_DA_PASTA, argumento: any }} pedido
 * @returns {{ resultado?: unknown, erro?: { mensagem: string, status: number } }}
 */
function executar({ operacao, argumento }) {
  try {
    return { resultado: OPERACOES_DA_PASTA[operacao](argumento) };
  } catch (erro) {
    const status = Number(/** @type {{ status?: number }} */ (erro)?.status) || 500;
    return { erro: { mensagem: erro instanceof Error ? erro.message : String(erro), status } };
  }
}

parentPort?.postMessage(executar(workerData));
