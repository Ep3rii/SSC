/** @import { BancoDeDados } from './banco-de-dados' */
const { ESQUEMA_DO_BANCO } = require('./esquema');

/** As colunas de antes da v2.28, copiadas como estão para a tabela nova. */
const COLUNAS_ANTIGAS = 'id, tipo, titulo, mensagem, imagem, duracao, inicio, fim, tvs, ativo, ordem';

/**
 * Até a v2.27, a tabela dos avisos só aceitava texto e imagem (CHECK do tipo). O SQLite não muda um CHECK:
 * a tabela é refeita com a definição atual do esquema e os avisos são copiados, numa transação.
 * @param {BancoDeDados} banco
 * @returns {void}
 */
function permitirVideoNosAvisos(banco) {
  /** @type {{ sql: string } | undefined} */
  const tabela = banco.buscarUm("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'avisos_da_tv'");
  if (!tabela || tabela.sql.includes("'video'")) return;
  const definicaoAtual = /CREATE TABLE IF NOT EXISTS avisos_da_tv \([\s\S]*?\n\);/.exec(ESQUEMA_DO_BANCO)?.[0];
  if (!definicaoAtual) throw new Error('A definição de avisos_da_tv não foi encontrada em esquema.js.');
  banco.emTransacao(() => {
    banco.executarScript('ALTER TABLE avisos_da_tv RENAME TO avisos_da_tv_antiga');
    banco.executarScript(definicaoAtual);
    banco.executarScript(`INSERT INTO avisos_da_tv (${COLUNAS_ANTIGAS}) SELECT ${COLUNAS_ANTIGAS} FROM avisos_da_tv_antiga`);
    banco.executarScript('DROP TABLE avisos_da_tv_antiga');
  });
}

module.exports = { permitirVideoNosAvisos };
