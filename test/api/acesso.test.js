const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { ServidorDeTeste, SENHA_INICIAL, SENHA_DO_ADMIN } = require('../apoio/servidor-de-teste');
const crypto = require('node:crypto');

/** O banco guarda só o SHA-256 do token (repositorio-de-sessoes.js). @param {string} token */
const hashDoToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const servidor = new ServidorDeTeste(4101);
before(() => servidor.iniciar());
after(() => servidor.parar());

test('primeiro acesso obriga a trocar a senha e apaga o arquivo', async () => {
  const arquivo = path.join(servidor.pasta, 'PRIMEIRO-ACESSO.txt');
  assert.match(fs.readFileSync(arquivo, 'utf8'), new RegExp(`^Senha inicial: ${SENHA_INICIAL}`, 'm'));
  assert.equal((await servidor.pedir('GET', '/api/config')).corpo.primeiro_acesso, true);
  const token = await servidor.entrar('admin', SENHA_INICIAL);
  const bloqueado = await servidor.pedir('GET', '/api/senhas', { token });
  assert.equal(bloqueado.status, 403);
  assert.equal(bloqueado.corpo.codigo, 'TROCAR_SENHA');
  const trocar = (atual, nova) => servidor.pedir('POST', '/api/auth/trocar-senha', { token, corpo: { atual, nova } });
  assert.equal((await trocar('errada', SENHA_DO_ADMIN)).status, 400);
  assert.equal((await trocar(SENHA_INICIAL, 'curta1')).status, 400);
  assert.equal((await trocar(SENHA_INICIAL, SENHA_INICIAL)).status, 400);
  assert.equal((await trocar(SENHA_INICIAL, SENHA_DO_ADMIN)).status, 200);
  assert.equal(fs.existsSync(arquivo), false);
  assert.equal((await servidor.pedir('GET', '/api/senhas', { token })).status, 200);
});

test('sem login responde 401, rota inexistente 404 e JSON inválido 400', async () => {
  assert.equal((await servidor.pedir('GET', '/api/senhas')).status, 401);
  assert.equal((await servidor.pedir('GET', '/api/nao-existe')).status, 404);
  const invalido = await fetch(`${servidor.base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
  assert.equal(invalido.status, 400);
});

test('páginas têm cabeçalhos de segurança', async () => {
  const { status, cabecalhos } = await servidor.pedir('GET', '/painel/');
  assert.equal(status, 200);
  assert.match(cabecalhos.get('content-security-policy') ?? '', /script-src 'self'/);
  assert.equal(cabecalhos.get('x-frame-options'), 'DENY');
  assert.equal((await servidor.pedir('GET', '/api/config')).cabecalhos.get('cache-control'), 'no-store');
});

test('sessão parada vence pelo tempo informado e pelo tempo gravado', async () => {
  const informado = await servidor.entrarComoAdmin();
  const resposta = await servidor.pedir('GET', '/api/senhas', { token: informado, cabecalhos: { 'X-SSC-Ocioso': '961' } });
  assert.equal(resposta.corpo.codigo, 'INATIVIDADE');
  assert.equal((await servidor.pedir('GET', '/api/senhas', { token: informado })).corpo.codigo, undefined);
  const gravado = await servidor.entrarComoAdmin();
  servidor.alterarBanco("UPDATE sessoes SET ultimo_uso = datetime('now','localtime','-17 minutes') WHERE token = ?", hashDoToken(gravado));
  assert.equal((await servidor.pedir('GET', '/api/senhas', { token: gravado })).corpo.codigo, 'INATIVIDADE');
});

test('atualização automática da tela não renova a sessão', async () => {
  const token = await servidor.entrarComoAdmin();
  servidor.alterarBanco("UPDATE sessoes SET ultimo_uso = datetime('now','localtime','-10 minutes') WHERE token = ?", hashDoToken(token));
  assert.equal((await servidor.pedir('GET', '/api/senhas', { token, cabecalhos: { 'X-SSC-Ocioso': '600' } })).status, 200);
  servidor.alterarBanco("UPDATE sessoes SET ultimo_uso = datetime(ultimo_uso,'-7 minutes') WHERE token = ?", hashDoToken(token));
  assert.equal((await servidor.pedir('GET', '/api/senhas', { token })).status, 401);
});

test('login dura no máximo 12 horas', async () => {
  const token = await servidor.entrarComoAdmin();
  servidor.alterarBanco("UPDATE sessoes SET criado_em = datetime('now','localtime','-13 hours') WHERE token = ?", hashDoToken(token));
  const resposta = await servidor.pedir('GET', '/api/auth/me', { token });
  assert.equal(resposta.status, 401);
  assert.equal(resposta.corpo.codigo, undefined);
});

test('bloquear e sair encerram a sessão', async () => {
  for (const rota of ['/api/auth/bloquear', '/api/auth/logout']) {
    const token = await servidor.entrarComoAdmin();
    assert.equal((await servidor.pedir('POST', '/api/auth/atividade', { token })).status, 200);
    assert.equal((await servidor.pedir('POST', rota, { token })).status, 200);
    assert.equal((await servidor.pedir('GET', '/api/auth/me', { token })).status, 401);
  }
});

test('cinco erros seguidos bloqueiam o login daquele usuário', async () => {
  const tentar = () => servidor.pedir('POST', '/api/auth/login', { corpo: { usuario: 'fulano', senha: 'errada' } });
  for (let tentativa = 0; tentativa < 5; tentativa += 1) assert.equal((await tentar()).status, 401);
  assert.equal((await tentar()).status, 429);
  assert.ok(await servidor.entrar('admin', SENHA_DO_ADMIN));
});
