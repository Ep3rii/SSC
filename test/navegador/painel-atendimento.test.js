const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const painel = new PainelNoNavegador(4201);
before(async () => {
  await painel.iniciar();
  await painel.entrarComoAdmin();
});
after(() => painel.parar());

test('guichê: escolher o local, chamar, marcar ausente e desfazer', async () => {
  const { pagina, servidor } = painel;
  await pagina.click('.escolha-local .opcao-local:has-text("Guichê 1")');
  await pagina.waitForSelector('#btn-local:has-text("Guichê 1")');
  await servidor.pedir('POST', '/api/totem/senha', { corpo: {} });
  await pagina.waitForSelector('.lista-fila li:has-text("N001")');
  await pagina.click('[data-acao="proxima"]');
  await pagina.waitForSelector('.codigo-gigante:text-is("N001")');
  await pagina.click('[data-acao="status"][data-status="ausente"]');
  await pagina.locator('.aviso button', { hasText: 'Desfazer' }).click();
  await pagina.waitForSelector('.lista-fila li:has-text("N001")');
  assert.deepEqual(painel.errosDaPagina, []);
});

test('encaminhar ao consultório gera a senha C', async () => {
  const { pagina } = painel;
  await pagina.click('[data-acao="proxima"]');
  await pagina.click('[data-acao="encaminhar"]');
  await pagina.fill('#modal [name=paciente]', 'Maria da Silva');
  await pagina.click('#modal-ok');
  await painel.esperarAviso('C001');
  await pagina.waitForSelector('.vazio-atual');
});

test('trocar o local para um consultório e chamar a senha encaminhada', async () => {
  const { pagina } = painel;
  await pagina.click('#btn-local');
  await pagina.click('#menu-local .opcao-local:has-text("Consultório 1")');
  await pagina.waitForSelector('.lista-fila li:has-text("C001")');
  await pagina.click('[data-acao="proxima"]');
  await pagina.waitForSelector('.paciente-atual:text-is("Maria da Silva")');
  await pagina.click('[data-acao="status"][data-status="em_atendimento"]');
  await pagina.waitForSelector('.topo-atual h2:text-is("Em atendimento")');
  assert.deepEqual(painel.errosDaPagina, []);
});

test('emitir senha e contingência da recepção', async () => {
  const { pagina } = painel;
  await painel.irPara('Emitir senha');
  await pagina.fill('#form-emitir [name=paciente]', 'João Lima');
  await pagina.click('#form-emitir button[type=submit]');
  await pagina.waitForSelector('#resultado-emissao .codigo-grande:text-is("C002")');
  await pagina.click('[data-acao="senhaRecepcao"]:has-text("(P)")');
  await pagina.waitForSelector('#resultado-emissao .codigo-grande:text-is("P001")');
});

test('senhas do dia: lista e busca por paciente', async () => {
  const { pagina } = painel;
  await painel.irPara('Senhas do dia');
  assert.equal(await pagina.locator('#corpo-senhas tr').count(), 4);
  await pagina.fill('#busca-senhas', 'joao');
  await pagina.waitForFunction(() => document.querySelectorAll('#corpo-senhas tr').length === 1);
  await pagina.fill('#busca-senhas', 'ninguém');
  await pagina.waitForSelector('#busca-vazia:not(.oculto)');
  assert.deepEqual(painel.errosDaPagina, []);
});

test('relatórios e encerramento das pendentes', async () => {
  const { pagina } = painel;
  await painel.irPara('Relatórios');
  await pagina.waitForSelector('.grupo-recepcao .indicador:has-text("Senhas emitidas") strong:text-is("2")');
  await pagina.click('[data-acao="encerrarDia"]');
  await pagina.click('#modal-ok:has-text("Cancelar")');
  await painel.esperarAviso('cancelada');
  assert.deepEqual(painel.errosDaPagina, []);
});

test('atualização ao vivo agendada no Atendimento não apaga o que se digita em outra tela', async () => {
  const { pagina, servidor } = painel;
  await painel.irPara('Atendimento');
  await new Promise((pronto) => { setTimeout(pronto, 1600); });
  // a senha nova agenda um redesenho do Atendimento para daqui a 250 ms; antes dele, a pessoa troca de tela
  await servidor.pedir('POST', '/api/totem/senha', { corpo: {} });
  await pagina.waitForTimeout(80);
  await painel.irPara('Emitir senha');
  await pagina.fill('#form-emitir [name=paciente]', 'Ana Prado');
  await pagina.waitForTimeout(600);
  assert.equal(await pagina.inputValue('#form-emitir [name=paciente]'), 'Ana Prado');
});
