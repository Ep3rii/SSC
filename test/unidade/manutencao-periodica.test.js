const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ManutencaoPeriodica } = require('../../server/manutencao/manutencao-periodica');

test('manutenção: com prazo de retenção, apaga os backups do painel vencidos e registra na auditoria; sem prazo, não apaga', () => {
  /** @type {Date[]} */
  const limites = [];
  /** @type {object[]} */
  const auditados = [];
  let dias = '365';
  const manutencao = new ManutencaoPeriodica(/** @type {any} */ ({
    configuracoes: { ler: () => ({ retencao_dias: dias }) },
    listaDeBackups: { apagarDoPainelAnterioresA: (limite) => { limites.push(limite); return ['ssc-2025-06-01-100000-manual.db']; } },
    auditoria: { registrar: (registro) => auditados.push(registro) },
    logger: { info() {}, erro() {} },
    relogio: () => new Date(2026, 11, 18, 3, 0, 0),
  }));
  manutencao.apagarBackupsVencidos();
  assert.deepEqual(limites, [new Date(2025, 11, 18, 3, 0, 0)]);
  assert.deepEqual(auditados, [{ acao: 'backups_vencidos_apagados', detalhe: 'ssc-2025-06-01-100000-manual.db (prazo de retenção de 365 dias)' }]);
  dias = '0';
  manutencao.apagarBackupsVencidos();
  assert.equal(limites.length, 1, '0 = guardar para sempre');
});
