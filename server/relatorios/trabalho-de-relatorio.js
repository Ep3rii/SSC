// Roda numa thread separada (worker_threads): o relatório de anos de senhas leva segundos no SQLite, e na thread
// principal pararia o SSC inteiro (chamadas, TV, totem) enquanto isso. Abre o banco só para leitura, com conexão
// própria; o modo WAL deixa ler enquanto o servidor grava.
/** @import { PedidoDeRelatorio } from '../tipos' */
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { parentPort, workerData } = require('node:worker_threads');
const { BancoDeDados } = require('../banco/banco-de-dados');
const { gerarRelatorioDoPeriodo } = require('./relatorio-do-periodo');
const { escreverCsvDasSenhas, percorrerSenhasParaExportar } = require('./senhas-do-periodo');

/** @param {PedidoDeRelatorio} pedido @returns {unknown} o que volta para a thread principal */
function executar(pedido) {
  const banco = new BancoDeDados(new DatabaseSync(pedido.caminhoDoBanco, { readOnly: true }));
  try {
    if (pedido.tipo === 'relatorio') return gerarRelatorioDoPeriodo(banco, pedido.periodo, pedido.filtros, pedido.opcoes);
    const arquivo = fs.openSync(pedido.arquivo, 'w', 0o600);
    try {
      escreverCsvDasSenhas(percorrerSenhasParaExportar(banco, pedido.periodo, pedido.filtros), (pedaco) => fs.writeSync(arquivo, pedaco));
    } finally {
      fs.closeSync(arquivo);
    }
    return { arquivo: pedido.arquivo };
  } finally {
    banco.conexao.close();
  }
}

parentPort?.postMessage(executar(/** @type {PedidoDeRelatorio} */ (workerData)));
