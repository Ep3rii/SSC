// Trabalho pesado ou que pode travar (anos de relatório, pasta da rede fora do ar) roda numa thread separada: a
// thread principal segue atendendo chamadas, TV e totem. O SQLite e o fs síncronos travariam o SSC inteiro.
const { Worker } = require('node:worker_threads');

/**
 * @typedef {Pick<Worker, 'once' | 'terminate'>} TrabalhoEmThread
 * @typedef {(arquivo: string, dados: unknown) => TrabalhoEmThread} CriarTrabalho
 */

/** @type {CriarTrabalho} */
const criarWorker = (arquivo, dados) => new Worker(arquivo, { workerData: dados });

/** O prazo venceu: a thread foi abandonada (uma chamada presa no sistema termina sozinha depois). */
class PrazoDaThreadVencido extends Error {
  /** @param {number} prazoMs */
  constructor(prazoMs) {
    super(`A tarefa não terminou em ${Math.round(prazoMs / 1000)} s.`);
    this.prazoMs = prazoMs;
  }
}

/**
 * @param {string} arquivo o script da thread: responde com uma única mensagem (parentPort.postMessage)
 * @param {unknown} dados o workerData
 * @param {{ prazoMs?: number, criarTrabalho?: CriarTrabalho }} [opcoes]
 * @returns {Promise<unknown>} a mensagem da thread
 */
function executarEmThread(arquivo, dados, { prazoMs = 0, criarTrabalho = criarWorker } = {}) {
  return new Promise((resolver, rejeitar) => {
    const trabalho = criarTrabalho(arquivo, dados);
    const prazo = prazoMs > 0 ? setTimeout(() => {
      rejeitar(new PrazoDaThreadVencido(prazoMs));
      trabalho.terminate().catch(() => {});
    }, prazoMs) : null;
    /** @param {() => void} terminar @returns {void} */
    const encerrar = (terminar) => {
      if (prazo) clearTimeout(prazo);
      terminar();
    };
    trabalho.once('message', (mensagem) => encerrar(() => resolver(mensagem)));
    trabalho.once('error', (erro) => encerrar(() => rejeitar(erro)));
    trabalho.once('exit', (codigo) => encerrar(() => rejeitar(new Error(`A thread terminou sem resposta (código ${codigo}).`))));
  });
}

module.exports = { PrazoDaThreadVencido, executarEmThread };
