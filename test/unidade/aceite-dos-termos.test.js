const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { version } = require('../../package.json');
const { blocoDoAceite, ultimaVersaoAceita, versaoDosTermos } = require('../../server/instalacao/aceite-dos-termos');

const RAIZ = path.join(__dirname, '..', '..');
const PROGRAMA = path.join(RAIZ, 'server', 'instalacao', 'registrar-aceite-dos-termos.js');
const TERMOS = fs.readFileSync(path.join(RAIZ, 'TERMOS-DE-LICENCA.md'), 'utf8');

/** @param {string[]} argumentos */
const executar = (argumentos) => spawnSync(process.execPath, [PROGRAMA, ...argumentos], { encoding: 'utf8' });

test('a versão vem da linha "Versão dos termos" dos Termos (o install.sh lê a mesma linha)', () => {
  const versao = versaoDosTermos(TERMOS);
  assert.match(versao ?? '', /^\d+\.\d+$/);
  assert.match(TERMOS, new RegExp(`^Versão dos termos: ${versao?.replace('.', '\\.')},`, 'm'));
  assert.equal(versaoDosTermos('# Termos sem versão'), null);
});

test('o bloco do aceite registra versão dos termos, data, quem aceitou, como e a versão do SSC', () => {
  const bloco = blocoDoAceite({
    versaoDosTermos: '1.2', quando: new Date(2026, 11, 10, 14, 5, 9), usuario: 'ana', forma: 'na instalação, respondendo "s"', versaoDoSsc: '2.19.0',
  });
  assert.match(bloco, /^Versão dos termos: 1\.2$/m);
  assert.match(bloco, /^Aceito em: 2026-12-10 14:05:09/m);
  assert.match(bloco, /^Por: ana$/m);
  assert.match(bloco, /^Forma: na instalação, respondendo "s"$/m);
  assert.match(bloco, /^Versão do SSC: 2\.19\.0$/m);
});

test('a última versão aceita é a do registro mais recente', () => {
  const registro = ['Versão dos termos: 1.1', 'Versão dos termos: 1.2'].join('\n');
  assert.equal(ultimaVersaoAceita(registro), '1.2');
  assert.equal(ultimaVersaoAceita(''), null);
});

test('o programa acrescenta um registro a cada aceite, sem apagar os anteriores', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-aceite-'));
  const primeiro = executar(['--pasta-de-dados', pasta, '--usuario', 'ana', '--forma', 'na instalação, clicando em "Aceito"']);
  assert.equal(primeiro.status, 0, primeiro.stderr);
  executar(['--pasta-de-dados', pasta, '--usuario', 'bruno', '--forma', 'pela variável SSC_ACEITAR_TERMOS=1']);
  const registro = fs.readFileSync(path.join(pasta, 'termos-aceitos.txt'), 'utf8');
  assert.equal(registro.match(/^Versão dos termos: /gm)?.length, 2);
  assert.match(registro, /^Por: ana$/m);
  assert.match(registro, /^Por: bruno$/m);
  assert.match(registro, new RegExp(`^Versão do SSC: ${version.replaceAll('.', '\\.')}$`, 'm'));
  assert.equal(ultimaVersaoAceita(registro), versaoDosTermos(TERMOS));
});

test('sem a pasta de dados, o programa para e explica', () => {
  const resultado = executar(['--usuario', 'ana']);
  assert.notEqual(resultado.status, 0);
  assert.match(resultado.stderr, /--pasta-de-dados/);
});
