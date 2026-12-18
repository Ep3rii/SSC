const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');
const { SENHA_DO_ADMIN } = require('../apoio/servidor-de-teste');

const painel = new PainelNoNavegador(4221);
before(async () => {
  await painel.iniciar();
  await painel.entrarComoAdmin();
});
after(() => painel.parar());

test('locais e usuários: cadastrar pelas janelas', async () => {
  const { pagina } = painel;
  await painel.irPara('Guichês e consultórios');
  await pagina.click('[data-acao="editarLocal"]');
  await pagina.fill('#modal [name=nome]', 'Guichê 7');
  await pagina.click('#modal-ok');
  await pagina.waitForSelector('.tabela td:has-text("Guichê 7")');
  await painel.irPara('Usuários');
  await pagina.click('[data-acao="editarUsuario"]');
  await pagina.fill('#modal [name=nome]', 'Bruna Costa');
  await pagina.fill('#modal [name=usuario]', 'bruna');
  await pagina.fill('#modal [name=senha]', 'Provisoria-55');
  // criar um usuário dá acesso à clínica: pede a senha de quem está no painel
  await pagina.fill('#modal [name=senha_confirmada]', SENHA_DO_ADMIN);
  await pagina.click('#modal-ok');
  await pagina.waitForSelector('.tabela td:text-is("bruna")');
  assert.deepEqual(painel.errosDaPagina, []);
});

test('configurações salvam e mudam o nome no menu', async () => {
  const { pagina } = painel;
  await painel.irPara('Configurações');
  await pagina.fill('#form-config [name=nome_clinica]', 'Clínica Sorriso');
  await painel.escolher('Bloquear o painel', '30 minutos');
  await pagina.click('#form-config button[type=submit]');
  await painel.esperarAviso('Configurações salvas');
  await pagina.waitForSelector('#app-clinica:text-is("Clínica Sorriso")');
});

test('auditoria: filtrar por categoria e verificar a integridade', async () => {
  const { pagina } = painel;
  await painel.irPara('Auditoria');
  await painel.escolher('Categoria', 'Usuários');
  await pagina.waitForSelector('.tabela-aud td:has-text("Criou usuário")');
  await pagina.click('[data-acao="audVerificar"]');
  await pagina.waitForSelector('.faixa-integridade.ok');
  assert.deepEqual(painel.errosDaPagina, []);
});

test('trocar a própria senha e entrar de novo', async () => {
  const { pagina } = painel;
  await painel.clicarNoMenuDoUsuario('trocarSenha');
  await pagina.fill('#modal [name=atual]', 'Definitiva-2026');
  await pagina.fill('#modal [name=nova]', 'Outra-Senha-2027');
  await pagina.fill('#modal [name=confirmacao]', 'Outra-Senha-2027');
  await pagina.click('#modal-ok');
  await painel.esperarAviso('Senha alterada');
  await painel.clicarNoMenuDoUsuario('sair');
  await pagina.fill('#form-login [name=usuario]', 'admin');
  await pagina.fill('#form-login [name=senha]', 'Outra-Senha-2027');
  await pagina.click('#form-login button[type=submit]');
  await pagina.waitForSelector('#tela-app:not(.oculto)');
});

test('Configurações › TV: a velocidade, a voz e o tempo do destaque escolhidos chegam à TV; "Ouvir exemplo" não dá erro', async () => {
  const { pagina } = painel;
  await painel.irPara('Configurações');
  await painel.escolher('Velocidade da voz', 'Normal');
  await painel.escolher('Tempo da chamada em destaque', '10 segundos');
  assert.ok(await pagina.locator('#voz-da-tv option[value=""]').count(), 'automática sempre na lista');
  await pagina.click('#ouvir-voz');
  await pagina.click('#form-config button[type=submit]');
  await painel.esperarAviso('Configurações salvas');
  assert.equal((await painel.servidor.pedir('GET', '/api/config')).corpo.tv_voz_velocidade, 1);
  assert.equal((await painel.servidor.pedir('GET', '/api/config')).corpo.tv_destaque_ms, 10_000);
  assert.deepEqual(painel.errosDaPagina, []);
});

test('Auditoria › Período: Este ano e Todo o histórico (do primeiro registro até hoje)', async () => {
  const { pagina } = painel;
  await painel.irPara('Auditoria');
  await painel.escolher('Período', 'Este ano');
  const hoje = await pagina.evaluate(() => new Date().toLocaleDateString('sv-SE'));
  await pagina.waitForFunction((inicio) => document.querySelector('#aud-de')?.value === inicio, `${hoje.slice(0, 4)}-01-01`);
  const primeiro = await pagina.getAttribute('#aud-periodo', 'data-primeiro');
  await painel.escolher('Período', 'Todo o histórico');
  await pagina.waitForFunction((dia) => document.querySelector('#aud-de')?.value === dia, primeiro);
  assert.equal(await pagina.inputValue('#aud-ate'), hoje);
  // o histórico do teste começa hoje: o seletor mostra o atalho comum de mesmo período ("Hoje")
  assert.equal(await pagina.inputValue('#aud-periodo'), primeiro === hoje ? 'hoje' : 'tudo');
  assert.deepEqual(painel.errosDaPagina, []);
});
