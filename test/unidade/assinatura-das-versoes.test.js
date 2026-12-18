const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { test } = require('node:test');
const { CHAVE_PUBLICA_DAS_VERSOES, assinaturaConfere, nomesDoManifesto, sha256NoManifesto } = require('../../server/atualizacoes/assinatura-das-versoes');

test('manifesto da versão: nomes fixos, assinatura Ed25519 e o SHA-256 de cada arquivo', () => {
  assert.deepEqual(nomesDoManifesto('2.40.0'), { manifesto: 'SSC-2.40.0-SHA256SUMS.txt', assinatura: 'SSC-2.40.0-SHA256SUMS.txt.sig' });
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const chave = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const manifesto = Buffer.from(`${'a'.repeat(64)}  SSC-Instalador-Windows-2.40.0-AT.exe\n${'b'.repeat(64)} *SSC-Linux-x64-2.40.0-AT.run\n`);
  const assinatura = crypto.sign(null, manifesto, privateKey).toString('base64');
  assert.equal(assinaturaConfere(manifesto, assinatura, chave), true);
  assert.equal(assinaturaConfere(Buffer.concat([manifesto, Buffer.from(' ')]), assinatura, chave), false, 'manifesto alterado');
  assert.equal(assinaturaConfere(manifesto, 'nao-e-base64!', chave), false);
  const outra = crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' }).toString();
  assert.equal(assinaturaConfere(manifesto, assinatura, outra), false, 'assinada por outra chave');
  assert.equal(sha256NoManifesto(manifesto.toString(), 'SSC-Instalador-Windows-2.40.0-AT.exe'), 'a'.repeat(64));
  assert.equal(sha256NoManifesto(manifesto.toString(), 'SSC-Linux-x64-2.40.0-AT.run'), 'b'.repeat(64));
  assert.equal(sha256NoManifesto(manifesto.toString(), 'Outro.exe'), null);
  assert.match(CHAVE_PUBLICA_DAS_VERSOES, /^-----BEGIN PUBLIC KEY-----\n[A-Za-z0-9+/=]+\n-----END PUBLIC KEY-----\n$/);
});
