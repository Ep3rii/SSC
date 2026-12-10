const assert = require('node:assert/strict');
const http = require('node:http');
const { after, before, test } = require('node:test');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');

// Um "GitHub" local: o teste nunca sai para a internet.
const PORTA_DO_GITHUB_FALSO = 4155;
let versaoPublicada = 'v99.0.0';
const githubFalso = http.createServer((pedido, resposta) => {
  resposta.setHeader('Content-Type', 'application/json');
  resposta.end(JSON.stringify({
    tag_name: versaoPublicada, html_url: `https://github.com/Ep3rii/SSC/releases/tag/${versaoPublicada}`, published_at: '2026-12-20T15:00:00Z',
    body: '## Novidades\n- Item', assets: [{ name: 'SSC-Linux-x64.run', browser_download_url: 'https://exemplo/linux' },
      { name: 'SSC-Instalador-Windows.exe', browser_download_url: 'https://exemplo/windows' }],
  }));
});
const servidor = new ServidorDeTeste(4125, { variaveis: { SSC_URL_DE_ATUALIZACAO: `http://127.0.0.1:${PORTA_DO_GITHUB_FALSO}/releases/latest` } });
let token = '';
const pedir = (metodo, caminho, corpo, comToken = token) => servidor.pedir(metodo, caminho, { token: comToken, corpo });

before(async () => {
  await new Promise((pronto) => { githubFalso.listen(PORTA_DO_GITHUB_FALSO, '127.0.0.1', pronto); });
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
});
after(async () => {
  await servidor.parar();
  await new Promise((pronto) => { githubFalso.close(pronto); });
});

test('verificar agora: avisa a versão nova, com as novidades e o instalador deste sistema', async () => {
  const { status, corpo } = await pedir('POST', '/api/admin/atualizacao/verificar');
  assert.equal(status, 200);
  assert.equal(corpo.disponivel.versao, '99.0.0');
  assert.match(corpo.disponivel.novidades, /Novidades/);
  assert.match(corpo.disponivel.instalador.nome, /^SSC-(Instalador-Windows\.exe|Linux-x64\.run)$/);
  assert.equal((await pedir('GET', '/api/admin/atualizacao')).corpo.disponivel.versao, '99.0.0');
});

test('"Agora não" esconde a versão; só o administrador vê e usa o aviso', async () => {
  assert.equal((await pedir('POST', '/api/admin/atualizacao/dispensar', { versao: '99.0.0' })).status, 200);
  assert.equal((await pedir('GET', '/api/admin/atualizacao')).corpo.dispensada, '99.0.0');
  assert.equal((await pedir('POST', '/api/admin/atualizacao/dispensar', { versao: '<script>' })).status, 400);
  const gerente = await servidor.criarUsuarioPronto(token, { nome: 'Gerente', usuario: 'gerente', perfil: 'gerente' });
  assert.equal((await pedir('GET', '/api/admin/atualizacao', undefined, gerente)).status, 403);
});

test('consulta desligada em Configurações: não consulta e diz que está desligada', async () => {
  await pedir('PUT', '/api/admin/config', { verificar_atualizacoes: '0' });
  versaoPublicada = 'v100.0.0';
  const { corpo } = await pedir('POST', '/api/admin/atualizacao/verificar');
  assert.equal(corpo.ligado, false);
  assert.equal(corpo.disponivel.versao, '99.0.0', 'ficou o resultado da última consulta');
  assert.equal((await pedir('PUT', '/api/admin/config', { verificar_atualizacoes: 'talvez' })).status, 400);
  await pedir('PUT', '/api/admin/config', { verificar_atualizacoes: '1' });
});
