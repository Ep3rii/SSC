const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { cifragemDaSenha, cifrarArquivo, decifrarArquivo, decifrarConteudo, ehCifrado } = require('../../server/manutencao/backup-cifrado');

test('cópia cifrada (AES-256-GCM): sem a senha não se lê; com ela volta igual; alterada ou com outra senha, recusa', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-cifrado-'));
  const original = path.join(pasta, 'ssc.db');
  // maior que um pedaço de leitura, para passar por mais de uma volta
  const conteudo = Buffer.concat([Buffer.from('SQLite format 3\u0000'), crypto.randomBytes(3 * 1024 * 1024 + 123)]);
  fs.writeFileSync(original, conteudo);
  const cifragem = cifragemDaSenha('Cofre-da-Clinica-2026');
  assert.match(cifragem.sal, /^[0-9a-f]{32}$/);
  assert.match(cifragem.chave, /^[0-9a-f]{64}$/);
  const cifrado = path.join(pasta, 'ssc.db.cifrado');
  cifrarArquivo(original, cifrado, cifragem);
  const bytes = fs.readFileSync(cifrado);
  assert.equal(ehCifrado(bytes), true);
  assert.equal(bytes.includes(Buffer.from('SQLite format 3')), false, 'nada do banco aparece no arquivo');
  const devolta = path.join(pasta, 'devolta.db');
  decifrarArquivo(cifrado, devolta, cifragem);
  assert.ok(fs.readFileSync(devolta).equals(conteudo));
  assert.ok(decifrarConteudo(bytes, 'Cofre-da-Clinica-2026').equals(conteudo), 'em outro computador, só com a senha');
  assert.throws(() => decifrarConteudo(bytes, 'outra-senha'), /senha da cópia está errada ou o arquivo foi alterado/);
  const alterado = Buffer.from(bytes);
  alterado[alterado.length - 40] ^= 1;
  assert.throws(() => decifrarConteudo(alterado, 'Cofre-da-Clinica-2026'), /senha da cópia está errada ou o arquivo foi alterado/);
  assert.equal(ehCifrado(conteudo), false);
  fs.rmSync(pasta, { recursive: true, force: true });
});
