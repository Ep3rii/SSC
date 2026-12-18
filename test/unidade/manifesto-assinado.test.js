const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { assinaturaConfere, sha256NoManifesto } = require('../../server/atualizacoes/assinatura-das-versoes');

test('empacotamento: o manifesto da versão lista o SHA-256 de cada pacote e sai assinado com a chave das versões', async () => {
  const { gerarManifestoAssinado } = await import('../../scripts/empacotamento/manifesto-assinado.mjs');
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-dist-'));
  fs.writeFileSync(path.join(dist, 'SSC-Instalador-Windows-2.40.0-AT.exe'), 'exe');
  fs.writeFileSync(path.join(dist, 'SSC-Linux-x64-2.40.0-MN.run'), 'run');
  fs.mkdirSync(path.join(dist, 'tmp'));
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const chave = path.join(dist, '..', `chave-${path.basename(dist)}.pem`);
  fs.writeFileSync(chave, privateKey.export({ type: 'pkcs8', format: 'pem' }));
  const chavePublica = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  /** @type {string[]} */
  const eventos = [];
  gerarManifestoAssinado({ dist, versao: '2.40.0', registrar: (evento) => eventos.push(evento) }, { caminhoDaChave: chave, chavePublica });
  const manifesto = fs.readFileSync(path.join(dist, 'SSC-2.40.0-SHA256SUMS.txt'));
  const assinatura = fs.readFileSync(path.join(dist, 'SSC-2.40.0-SHA256SUMS.txt.sig'), 'utf8');
  assert.equal(assinaturaConfere(manifesto, assinatura, chavePublica), true);
  assert.equal(sha256NoManifesto(manifesto.toString(), 'SSC-Instalador-Windows-2.40.0-AT.exe'), crypto.createHash('sha256').update('exe').digest('hex'));
  assert.equal(manifesto.toString().split('\n').filter(Boolean).length, 2, 'só os pacotes (nem pastas nem o próprio manifesto)');
  assert.deepEqual(eventos, ['manifesto_assinado']);
  // chave que não é a das versões (a pública embutida no SSC não confere): para antes de publicar
  const outra = crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' }).toString();
  assert.throws(() => gerarManifestoAssinado({ dist, versao: '2.40.0', registrar() {} }, { caminhoDaChave: chave, chavePublica: outra }), /não é a chave das versões/);
  assert.throws(() => gerarManifestoAssinado({ dist, versao: '2.40.0', registrar() {} }, { caminhoDaChave: `${chave}.nao-existe` }), /Chave das versões não encontrada/);
  fs.rmSync(chave);
});

test('empacotamento: os Termos da versão saem à parte em dist/, para o "Atualizar agora" mostrá-los antes de instalar', async () => {
  const { publicarTermosDaVersao } = await import('../../scripts/empacotamento/termos-da-versao.mjs');
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-dist-'));
  const raiz = path.join(__dirname, '..', '..');
  /** @type {string[]} */
  const eventos = [];
  publicarTermosDaVersao({ raiz, dist, versao: '2.53.0', registrar: (evento) => eventos.push(evento) });
  const publicado = fs.readFileSync(path.join(dist, 'SSC-2.53.0-TERMOS-DE-LICENCA.md'), 'utf8');
  assert.equal(publicado, fs.readFileSync(path.join(raiz, 'TERMOS-DE-LICENCA.md'), 'utf8'));
  assert.deepEqual(eventos, ['termos_publicados']);
  fs.rmSync(dist, { recursive: true, force: true });
});
