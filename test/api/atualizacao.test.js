const assert = require('node:assert/strict');
const http = require('node:http');
const { after, before, test } = require('node:test');
const { ServidorDeTeste, SENHA_DO_ADMIN } = require('../apoio/servidor-de-teste');

// Um "GitHub" local: o teste nunca sai para a internet. Serve a versão e também os instaladores.
const PORTA_DO_GITHUB_FALSO = 4155;
const GITHUB_FALSO = `http://127.0.0.1:${PORTA_DO_GITHUB_FALSO}`;
const INSTALADOR = Buffer.from('instalador falso da 99.0.0');
let versaoPublicada = 'v99.0.0';
/** Instaladores da versão publicada nas duas edições, para Windows e Linux x64 (os sistemas dos testes). */
const anexos = () => ['SSC-Instalador-Windows', 'SSC-Linux-x64'].flatMap((base) => ['AT', 'MN'].map((edicao) => {
  const name = `${base}-${versaoPublicada.slice(1)}-${edicao}.${base.includes('Windows') ? 'exe' : 'run'}`;
  return { name, browser_download_url: `${GITHUB_FALSO}/download/${name}`, size: INSTALADOR.length };
}));
const githubFalso = http.createServer((pedido, resposta) => {
  if (pedido.url?.startsWith('/download/')) {
    resposta.end(INSTALADOR);
    return;
  }
  resposta.setHeader('Content-Type', 'application/json');
  resposta.end(JSON.stringify({
    tag_name: versaoPublicada, html_url: `https://github.com/Ep3rii/SSC/releases/tag/${versaoPublicada}`, published_at: '2026-12-20T15:00:00Z',
    body: '## Novidades\n- Item', assets: anexos(),
  }));
});
const servidor = new ServidorDeTeste(4125, { variaveis: { SSC_URL_DE_ATUALIZACAO: `${GITHUB_FALSO}/releases/latest`, SSC_ATUALIZACAO_SIMULADA: '1' } });
/** A edição manual: mesmo "GitHub", mas nunca consulta. */
const manual = new ServidorDeTeste(4127, { variaveis: { SSC_URL_DE_ATUALIZACAO: `${GITHUB_FALSO}/releases/latest`, SSC_EDICAO: 'MN' } });
let token = '';
const pedir = (metodo, caminho, corpo, comToken = token) => servidor.pedir(metodo, caminho, { token: comToken, corpo });

before(async () => {
  await new Promise((pronto) => { githubFalso.listen(PORTA_DO_GITHUB_FALSO, '127.0.0.1', pronto); });
  await servidor.iniciar();
  await manual.iniciar();
  token = await servidor.entrarComoAdmin();
});
after(async () => {
  await servidor.parar();
  await manual.parar();
  await new Promise((pronto) => { githubFalso.close(pronto); });
});

test('verificar agora: avisa a versão nova, com as novidades e o instalador deste sistema', async () => {
  const { status, corpo } = await pedir('POST', '/api/admin/atualizacao/verificar');
  assert.equal(status, 200);
  assert.equal(corpo.disponivel.versao, '99.0.0');
  assert.match(corpo.disponivel.novidades, /Novidades/);
  assert.equal(corpo.edicao, 'AT');
  assert.match(corpo.disponivel.instalador.nome, /^SSC-(Instalador-Windows|Linux-x64)-99\.0\.0-AT\.(exe|run)$/);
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

test('"Atualizar agora": pede a senha, baixa a edição AT do endereço oficial, confere e instala (aqui, simulado)', async () => {
  await pedir('POST', '/api/admin/atualizacao/verificar');
  const errada = await pedir('POST', '/api/admin/atualizacao/instalar', { senha: 'errada' });
  assert.equal(errada.status, 403);
  const { status, corpo } = await pedir('POST', '/api/admin/atualizacao/instalar', { senha: SENHA_DO_ADMIN });
  assert.equal(status, 202);
  assert.equal(corpo.instalacao.etapa, 'baixando');
  let situacao = corpo;
  for (let tentativa = 0; tentativa < 50 && situacao.instalacao.etapa === 'baixando'; tentativa += 1) {
    await new Promise((pronto) => { setTimeout(pronto, 100); });
    situacao = (await pedir('GET', '/api/admin/atualizacao')).corpo;
  }
  const esperada = process.platform === 'win32' ? 'instalando' : 'pronta';
  assert.equal(situacao.instalacao.etapa, esperada, JSON.stringify(situacao.instalacao));
  if (process.platform !== 'win32') assert.match(situacao.instalacao.comando, /^sudo sh .+SSC-Linux-x64-[\d.]+-AT\.run$/);
  const auditoria = (await pedir('GET', '/api/admin/auditoria?busca=atualiza')).corpo.itens.map(({ acao }) => acao);
  assert.ok(auditoria.includes('atualizacao_iniciada') && auditoria.includes('atualizacao_senha_incorreta'), auditoria.join(', '));
});

test('edição MN: não consulta, diz que é manual e recusa "Atualizar agora"', async () => {
  const tokenManual = await manual.entrarComoAdmin();
  const { corpo } = await manual.pedir('POST', '/api/admin/atualizacao/verificar', { token: tokenManual });
  assert.deepEqual([corpo.edicao, corpo.ligado, corpo.disponivel], ['MN', false, null]);
  const recusa = await manual.pedir('POST', '/api/admin/atualizacao/instalar', { token: tokenManual, corpo: { senha: SENHA_DO_ADMIN } });
  assert.equal(recusa.status, 409);
  assert.equal((await manual.pedir('GET', '/api/sobre', { token: tokenManual })).corpo.edicao, 'MN');
});
