const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { abrirBanco } = require('../../server/banco/abrir-banco');
const { RepositorioDeSenhas } = require('../../server/senhas/repositorio-de-senhas');

/** @param {string} inicioDoDia */
function clinica(inicioDoDia) {
  const banco = abrirBanco(fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-madrugada-')));
  let agora = new Date(2026, 11, 18, 23, 30);
  const senhas = new RepositorioDeSenhas({ banco, relogio: () => agora, inicioDoDia: () => inicioDoDia });
  const emitir = () => senhas.criar({ fila: 'recepcao', origem: 'totem' }, 'N');
  return { senhas, emitir, mudarHora: (/** @type {Date} */ nova) => { agora = nova; } };
}

test('clínica 24 h (dia começa às 06:00): a fila não some à meia-noite e a numeração só recomeça às 6h', () => {
  const { senhas, emitir, mudarHora } = clinica('06:00');
  assert.equal(emitir().codigo, 'N001');
  mudarHora(new Date(2026, 11, 19, 2, 0));
  const madrugada = emitir();
  assert.deepEqual([madrugada.codigo, madrugada.data], ['N002', '2026-12-18'], 'às 2h ainda é o dia de atendimento 18');
  assert.deepEqual(senhas.listar({ data: senhas.hoje(), fila: 'recepcao', status: [] }).map(({ codigo }) => codigo), ['N001', 'N002']);
  mudarHora(new Date(2026, 11, 19, 6, 1));
  const manha = emitir();
  assert.deepEqual([manha.codigo, manha.data], ['N001', '2026-12-19']);
});

test('sem a configuração (00:00), tudo como antes: a numeração recomeça à meia-noite', () => {
  const { emitir, mudarHora } = clinica('00:00');
  emitir();
  mudarHora(new Date(2026, 11, 19, 0, 30));
  assert.deepEqual([emitir().codigo], ['N001']);
});
