const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { SENHA_DO_ADMIN, ServidorDeTeste } = require('../apoio/servidor-de-teste');
const { criarPedidoSeguro } = require('../../programa-de-impressao/pedido-seguro');

/** O servidor que "queimou" e o computador novo, cada um com a sua autoridade certificadora. */
const antigo = new ServidorDeTeste(4466);
const novo = new ServidorDeTeste(4468);
let tokenDoAntigo = '';
let tokenDoNovo = '';

before(async () => {
  await Promise.all([antigo.iniciar(), novo.iniciar()]);
  [tokenDoAntigo, tokenDoNovo] = await Promise.all([antigo.entrarComoAdmin(), novo.entrarComoAdmin()]);
});
after(() => Promise.all([antigo.parar(), novo.parar()]));

test('servidor queimou: o backup do antigo, restaurado num computador novo, traz os logos, a mídia da TV e a autoridade da clínica', async () => {
  fs.mkdirSync(path.join(antigo.pasta, 'midia-da-tv'), { recursive: true });
  fs.writeFileSync(path.join(antigo.pasta, 'midia-da-tv', 'campanha.mp4'), Buffer.alloc(4096, 7));
  fs.mkdirSync(path.join(antigo.pasta, 'marca'), { recursive: true });
  fs.writeFileSync(path.join(antigo.pasta, 'marca', 'logo-da-clinica'), 'logo da clínica');
  const autoridadeAntiga = (await antigo.pedir('GET', '/api/https')).corpo.impressao_digital;
  const pemAntigo = (await antigo.pedir('GET', '/certificado/ssc-certificado-clinica.pem')).texto;

  const { nome } = (await antigo.pedir('POST', '/api/admin/backups', { token: tokenDoAntigo })).corpo;
  const arquivo = Buffer.from(await (await fetch(`${antigo.base}/api/admin/backups/${nome}`, { headers: { Authorization: `Bearer ${tokenDoAntigo}` } })).arrayBuffer());

  const enviado = await fetch(`${novo.base}/api/admin/backups/enviar`, { method: 'POST', headers: { Authorization: `Bearer ${tokenDoNovo}` }, body: arquivo });
  assert.equal(enviado.status, 200);
  const restaurado = await novo.pedir('POST', `/api/admin/backups/${(await enviado.json()).nome}/restaurar`, { token: tokenDoNovo, corpo: { senha: SENHA_DO_ADMIN } });
  assert.equal(restaurado.status, 200, JSON.stringify(restaurado.corpo));
  assert.equal(restaurado.corpo.certificado, true);
  assert.ok(restaurado.corpo.arquivos >= 4, `voltaram ${restaurado.corpo.arquivos} arquivos`);

  assert.deepEqual(fs.readFileSync(path.join(novo.pasta, 'midia-da-tv', 'campanha.mp4')), Buffer.alloc(4096, 7));
  assert.equal(fs.readFileSync(path.join(novo.pasta, 'marca', 'logo-da-clinica'), 'utf8'), 'logo da clínica');
  assert.equal((await novo.pedir('GET', '/api/https')).corpo.impressao_digital, autoridadeAntiga, 'a mesma autoridade de antes');
  // quem confiava na autoridade antiga (TV, tablet, programa do totem) conversa com o computador novo por HTTPS
  const resposta = await criarPedidoSeguro(pemAntigo)(`https://127.0.0.1:${novo.portaHttps}/api/programa-de-impressao/ola`);
  assert.equal(resposta.status, 200);
});

test('o banco em uso não guarda os arquivos: o próximo backup os leva de novo, os de agora', async () => {
  const token = await novo.entrarComoAdmin();
  const { nome } = (await novo.pedir('POST', '/api/admin/backups', { token })).corpo;
  const { DatabaseSync } = require('node:sqlite');
  const emUso = new DatabaseSync(path.join(novo.pasta, 'ssc.db'), { readOnly: true });
  assert.equal(emUso.prepare("SELECT name FROM sqlite_master WHERE name = 'arquivos_do_backup'").get(), undefined);
  emUso.close();
  const backup = new DatabaseSync(path.join(novo.pasta, 'backups', nome), { readOnly: true });
  const caminhos = backup.prepare('SELECT caminho FROM arquivos_do_backup ORDER BY caminho').all().map(({ caminho }) => caminho);
  backup.close();
  assert.ok(caminhos.includes('midia-da-tv/campanha.mp4') && caminhos.includes('https/ac.key'), caminhos.join(', '));
});
