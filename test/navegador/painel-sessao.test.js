const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { SENHA_INICIAL, SENHA_DO_ADMIN } = require('../apoio/servidor-de-teste');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const painel = new PainelNoNavegador(4231);
before(() => painel.iniciar());
after(() => painel.parar());

test('senha errada: o erro aparece dentro do cartão de login e a senha é limpa', async () => {
  const { pagina } = painel;
  await painel.abrir();
  await pagina.waitForSelector('#tela-login:not(.oculto)');
  await pagina.fill('#form-login [name=usuario]', 'admin');
  await pagina.fill('#form-login [name=senha]', 'senha-errada-1');
  await pagina.click('#form-login button[type=submit]');
  await pagina.waitForSelector('#form-login #login-erro[role=alert]:not(:empty)');
  assert.match(await pagina.textContent('#login-erro'), /senha/i);
  assert.equal(await pagina.inputValue('#form-login [name=senha]'), '');
  assert.equal(await pagina.evaluate(() => document.activeElement?.getAttribute('name')), 'senha');
  await pagina.fill('#form-login [name=senha]', 'x');
  assert.equal(await pagina.textContent('#login-erro'), '', 'o erro some quando a pessoa volta a digitar');
});

test('primeiro acesso: aviso na tela de login e troca obrigatória da senha', async () => {
  const { pagina } = painel;
  await painel.abrir();
  await pagina.waitForSelector('#primeiro-acesso:not(.oculto)');
  assert.equal(await pagina.inputValue('#form-login [name=usuario]'), 'admin');
  await pagina.fill('#form-login [name=senha]', SENHA_INICIAL);
  await pagina.click('#form-login button[type=submit]');
  await pagina.fill('#modal [name=atual]', SENHA_INICIAL);
  await pagina.fill('#modal [name=nova]', SENHA_DO_ADMIN);
  await pagina.fill('#modal [name=confirmacao]', SENHA_DO_ADMIN);
  await pagina.click('#modal-ok');
  await painel.esperarAviso('Senha criada');
  await pagina.waitForSelector('#menu button[aria-label="Atendimento"]');
  assert.deepEqual(painel.errosDaPagina, []);
});

test('bloqueio por inatividade e desbloqueio na mesma tela', async () => {
  const { pagina } = painel;
  await painel.irPara('Relatórios');
  await pagina.evaluate(async () => { (await import('/painel/sessao/inatividade.js')).definirLimite(4 / 60); });
  await pagina.waitForSelector('#tela-bloqueio:not(.oculto)', { timeout: 15_000 });
  assert.equal(await pagina.evaluate(() => document.querySelector('#tela-app').inert), true);
  await pagina.evaluate(async () => { (await import('/painel/sessao/inatividade.js')).definirLimite(15); });
  await pagina.fill('#form-bloqueio [name=senha]', 'errada');
  await pagina.click('#form-bloqueio button[type=submit]');
  await pagina.waitForSelector('#bloqueio-erro:text-is("Senha incorreta.")');
  await pagina.fill('#form-bloqueio [name=senha]', SENHA_DO_ADMIN);
  await pagina.click('#form-bloqueio button[type=submit]');
  await pagina.waitForSelector('#tela-bloqueio.oculto', { state: 'attached' });
  await pagina.waitForSelector('#conteudo h1:text-is("Relatórios")');
});

test('tela estreita: menu em gaveta abre, navega e fecha', async () => {
  const { pagina } = painel;
  await pagina.setViewportSize({ width: 600, height: 800 });
  await pagina.click('#btn-menu');
  await pagina.waitForSelector('#lateral.gaveta');
  await pagina.click('#menu button[aria-label="Agenda"]');
  await pagina.waitForSelector('#conteudo h1:text-is("Agenda")');
  assert.equal(await pagina.locator('#lateral.gaveta').count(), 0);
  assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  assert.deepEqual(painel.errosDaPagina, []);
});

test('fechar o navegador exige a senha de novo', async () => {
  const novaJanela = await painel.contexto.newPage();
  await novaJanela.goto(`${painel.servidor.base}/painel/`);
  await novaJanela.waitForSelector('#tela-login:not(.oculto)');
  await novaJanela.close();
});
