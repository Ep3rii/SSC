const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { BancoDeDados } = require('./banco-de-dados');
const { ESQUEMA_DO_BANCO } = require('./esquema');
const { migrarBancoAntigo } = require('./migracoes');

/** @param {DatabaseSync} conexao @returns {BancoDeDados} */
function prepararBanco(conexao) {
  const banco = new BancoDeDados(conexao);
  banco.executarScript('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  banco.executarScript(ESQUEMA_DO_BANCO);
  migrarBancoAntigo(banco);
  return banco;
}

/** Um backup antigo também passa pelas migrações ao ser aberto. @param {string} caminho do arquivo .db @returns {BancoDeDados} */
const abrirBancoEm = (caminho) => prepararBanco(new DatabaseSync(caminho));

/** @param {string} pastaDeDados @returns {BancoDeDados} */
function abrirBanco(pastaDeDados) {
  fs.mkdirSync(pastaDeDados, { recursive: true });
  return abrirBancoEm(path.join(pastaDeDados, 'ssc.db'));
}

module.exports = { abrirBanco, abrirBancoEm, prepararBanco };
