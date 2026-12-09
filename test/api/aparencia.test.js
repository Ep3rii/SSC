const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');

/** Menor PNG válido (1×1 px). */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const servidor = new ServidorDeTeste(4141);
let token = '';
const pedir = (metodo, caminho, corpo) => servidor.pedir(metodo, caminho, { token, corpo });

/** @param {Buffer | string} conteudo @param {string} tipo @param {string} [comToken] */
const enviarLogo = (conteudo, tipo, comToken = token) => fetch(`${servidor.base}/api/admin/aparencia/logo`, {
  method: 'POST', headers: { 'Content-Type': tipo, Authorization: `Bearer ${comToken}` }, body: conteudo,
});
const temaAtual = async () => (await fetch(`${servidor.base}/aparencia.css`)).text();

before(async () => {
  // o instalador deixa a personalização escolhida na pasta de dados; o servidor aplica ao iniciar
  fs.writeFileSync(path.join(servidor.pasta, 'personalizacao-da-instalacao.json'), JSON.stringify({ nome_clinica: 'Clínica Bem Estar', paleta: 'vinho' }));
  fs.writeFileSync(path.join(servidor.pasta, 'personalizacao-logo.png'), PNG);
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
});
after(() => servidor.parar());

test('aplica a personalização escolhida na instalação e apaga os arquivos dela', async () => {
  const publica = (await servidor.pedir('GET', '/api/config')).corpo;
  assert.equal(publica.nome_clinica, 'Clínica Bem Estar');
  assert.match(publica.logo_da_clinica, /^\/marca\/logo-da-clinica\?v=[0-9a-f]+$/);
  assert.match(await temaAtual(), /--marinho:\s*#4A0B1F/i);
  assert.equal(fs.existsSync(path.join(servidor.pasta, 'personalizacao-da-instalacao.json')), false);
  assert.equal(fs.existsSync(path.join(servidor.pasta, 'personalizacao-logo.png')), false);
  const registros = (await pedir('GET', '/api/admin/auditoria?acao=personalizacao_da_instalacao')).corpo;
  assert.ok(JSON.stringify(registros).includes('personalizacao_da_instalacao'));
});

test('paleta pronta e personalizada viram as cores das telas', async () => {
  await pedir('PUT', '/api/admin/config', { paleta: 'grafite' });
  assert.match(await temaAtual(), /--marinho:\s*#1F2933/i);
  await pedir('PUT', '/api/admin/config', { paleta: 'personalizada', cor_principal: '#123456', cor_destaque: '#0A7D6B' });
  const tema = await temaAtual();
  assert.match(tema, /--marinho:\s*#123456/i);
  assert.match(tema, /--verde:\s*#0A7D6B/i);
  assert.deepEqual((await pedir('GET', '/api/admin/config')).corpo._tema.ajustes, []);
});

test('cor clara demais é escurecida para manter a leitura, e o painel é avisado', async () => {
  await pedir('PUT', '/api/admin/config', { paleta: 'personalizada', cor_principal: '#123456', cor_destaque: '#FFE066' });
  const { ajustes } = (await pedir('GET', '/api/admin/config')).corpo._tema;
  assert.equal(ajustes.length, 1);
  assert.match(ajustes[0], /destaque/i);
  assert.doesNotMatch(await temaAtual(), /--verde:\s*#FFE066/i);
});

test('recusa cor e paleta inválidas (nada de CSS injetado)', async () => {
  for (const ruim of [{ cor_principal: 'red;} body{display:none' }, { cor_destaque: '#12345' }, { paleta: 'arco-iris' }]) {
    assert.equal((await pedir('PUT', '/api/admin/config', ruim)).status, 400, JSON.stringify(ruim));
  }
});

test('logo: aceita PNG, JPEG ou WebP até 1 MB; recusa outros formatos; pode ser removido', async () => {
  assert.equal((await enviarLogo(PNG, 'image/png')).status, 200);
  const endereco = (await servidor.pedir('GET', '/api/config')).corpo.logo_da_clinica;
  const imagem = await fetch(servidor.base + endereco);
  assert.equal(imagem.headers.get('content-type'), 'image/png');
  assert.equal(imagem.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await enviarLogo('<svg onload="alert(1)"/>', 'image/svg+xml')).status, 400);
  assert.equal((await enviarLogo(Buffer.from('<html>não é imagem</html>'), 'image/png')).status, 400);
  assert.equal((await enviarLogo(Buffer.concat([PNG, Buffer.alloc(1024 * 1024)]), 'image/png')).status, 413);
  assert.equal((await pedir('DELETE', '/api/admin/aparencia/logo')).status, 200);
  assert.equal((await servidor.pedir('GET', '/api/config')).corpo.logo_da_clinica, null);
  assert.equal((await fetch(servidor.base + endereco)).status, 404);
});

test('só o administrador muda o logo', async () => {
  const tokenDoGerente = await servidor.criarUsuarioPronto(token, { nome: 'Gil', usuario: 'gil', perfil: 'gerente' });
  assert.equal((await enviarLogo(PNG, 'image/png', tokenDoGerente)).status, 403);
});
