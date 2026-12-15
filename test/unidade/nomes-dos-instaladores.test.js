const assert = require('node:assert/strict');
const { test } = require('node:test');
const { nomeDoInstalador } = require('../../server/atualizacoes/verificador-de-atualizacao');

test('o empacotamento gera os nomes que o "Atualizar agora" procura no release, nas duas edições', async () => {
  const { EDICOES, nomeDoInstaladorWindows, nomeDoInstaladorLinux } = await import('../../scripts/empacotamento/edicoes.mjs');
  assert.deepEqual([...EDICOES], ['AT', 'MN']);
  for (const edicao of EDICOES) {
    assert.equal(nomeDoInstaladorWindows('2.27.0', edicao), nomeDoInstalador('2.27.0', edicao, 'win32', 'x64'));
    for (const arquitetura of ['x64', 'arm64']) assert.equal(nomeDoInstaladorLinux(arquitetura, '2.27.0', edicao), nomeDoInstalador('2.27.0', edicao, 'linux', arquitetura));
  }
});
