const assert = require('node:assert/strict');
const { test } = require('node:test');
const { comPlural } = require('../../server/comum/plural');

test('plural no servidor e nas telas: 1 no singular, o resto no plural', async () => {
  const { comPlural: comPluralNaTela } = await import('../../web/shared/plural.js');
  for (const contar of [comPlural, comPluralNaTela]) {
    assert.equal(contar(1, 'registro', 'registros'), '1 registro');
    assert.equal(contar(0, 'registro', 'registros'), '0 registros');
    assert.equal(contar(5, 'senha pendente', 'senhas pendentes'), '5 senhas pendentes');
  }
});
