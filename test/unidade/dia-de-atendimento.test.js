const assert = require('node:assert/strict');
const { test } = require('node:test');
const { diaDeAtendimento } = require('../../server/comum/dia-de-atendimento');

test('dia de atendimento: com início às 06:00, a madrugada ainda é o dia anterior; com 00:00, é o calendário', async () => {
  const madrugada = new Date(2026, 11, 19, 2, 30);
  const manha = new Date(2026, 11, 19, 6, 0);
  assert.equal(diaDeAtendimento(madrugada, '06:00'), '2026-12-18');
  assert.equal(diaDeAtendimento(manha, '06:00'), '2026-12-19');
  assert.equal(diaDeAtendimento(madrugada, '00:00'), '2026-12-19');
  assert.equal(diaDeAtendimento(madrugada, ''), '2026-12-19', 'sem configuração: o calendário');
  // virada de mês e de ano
  assert.equal(diaDeAtendimento(new Date(2027, 0, 1, 5, 59), '06:00'), '2026-12-31');
  const { diaDeAtendimento: noPainel } = await import('../../web/shared/dia-de-atendimento.js');
  for (const [instante, inicio] of [[madrugada, '06:00'], [manha, '06:00'], [madrugada, '00:00'], [new Date(2027, 0, 1, 5, 59), '06:00']]) {
    assert.equal(noPainel(inicio, instante), diaDeAtendimento(instante, inicio), 'o painel calcula igual ao servidor');
  }
});
