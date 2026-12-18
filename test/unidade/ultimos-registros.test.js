const assert = require('node:assert/strict');
const { test } = require('node:test');
const { UltimosRegistros } = require('../../server/diagnostico/ultimos-registros');

test('guarda só as últimas linhas, da mais antiga para a mais nova', () => {
  const registros = new UltimosRegistros({ capacidade: 3 });
  for (const linha of ['a', 'b', 'c', 'd', 'e']) registros.guardar(linha);
  assert.deepEqual(registros.listar(), ['c', 'd', 'e']);
});
