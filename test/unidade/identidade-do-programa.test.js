const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { carregarIdentidade, guardarIdentidade } = require('../../programa-de-impressao/identidade-do-programa');

test('programa.json corrompido não derruba o programa: fica guardado à parte e o computador recomeça com outra identidade', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-identidade-'));
  const primeira = carregarIdentidade(pasta);
  assert.equal(carregarIdentidade(pasta).id, primeira.id, 'a mesma na próxima vez');
  fs.writeFileSync(path.join(pasta, 'programa.json'), '{"id": "6f1c2b1e-', 'utf8');
  /** @type {string[]} */
  const corrompidos = [];
  const nova = carregarIdentidade(pasta, (guardado) => corrompidos.push(guardado));
  assert.notEqual(nova.id, primeira.id);
  assert.equal(corrompidos.length, 1);
  assert.equal(fs.readFileSync(corrompidos[0], 'utf8'), '{"id": "6f1c2b1e-', 'o arquivo ruim fica para o suporte');
  guardarIdentidade(pasta, { ...nova, servidor: 'http://192.168.0.10:3000' });
  assert.equal(carregarIdentidade(pasta).servidor, 'http://192.168.0.10:3000');
  assert.equal(fs.existsSync(path.join(pasta, 'programa.json.novo')), false);
});
