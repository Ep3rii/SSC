const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const painel = new PainelNoNavegador(4464);
let token = '';
before(async () => {
  await painel.iniciar();
  await painel.entrarComoAdmin();
  token = await painel.servidor.entrarComoAdmin();
  await painel.pagina.click('.escolha-local .opcao-local:has-text("Guichê 1")');
  await painel.pagina.waitForSelector('#btn-local:has-text("Guichê 1")');
  painel.pagina.on('dialog', (dialogo) => dialogo.accept());
});
after(() => painel.parar());

test('atalhos: P chama a próxima e F finaliza; a dica mostra só as teclas dos botões na tela; a espera aparece na fila', async () => {
  const { pagina, servidor } = painel;
  for (let senha = 0; senha < 2; senha += 1) await servidor.pedir('POST', '/api/senhas', { token, corpo: { fila: 'recepcao' } });
  await pagina.waitForSelector('.lista-fila li:has-text("N002") .f-hora strong:has-text("min")');
  await pagina.keyboard.press('p');
  await pagina.waitForSelector('.codigo-gigante:text-is("N001")');
  const dica = await pagina.textContent('.atalhos-do-atendimento');
  assert.match(dica ?? '', /P\s*chama a próxima.*R\s*rechama.*E\s*encaminha.*A\s*ausente.*F\s*finaliza/s);
  assert.doesNotMatch(dica ?? '', /inicia o atendimento/, 'no guichê não há "Iniciar atendimento"');
  await pagina.keyboard.press('f');
  await pagina.waitForSelector('.vazio-atual');
  const senhas = (await servidor.pedir('GET', '/api/senhas', { token })).corpo;
  assert.equal(senhas.find(({ codigo }) => codigo === 'N001').status, 'finalizada');
});

test('atalho não age enquanto se digita num campo', async () => {
  const { pagina } = painel;
  await pagina.evaluate(() => {
    const campo = Object.assign(document.createElement('input'), { id: 'campo-de-teste' });
    document.body.appendChild(campo);
  });
  await pagina.focus('#campo-de-teste');
  await pagina.keyboard.press('p');
  await pagina.waitForTimeout(500);
  assert.equal(await pagina.$('.codigo-gigante'), null);
  await pagina.evaluate(() => document.getElementById('campo-de-teste')?.remove());
});

test('Rechamar trava por alguns segundos: o botão vira "Rechamada" e o R não chama de novo', async () => {
  const { pagina, servidor } = painel;
  await pagina.keyboard.press('p');
  await pagina.waitForSelector('.codigo-gigante:text-is("N002")');
  await pagina.keyboard.press('r');
  await pagina.waitForSelector('.painel-atual button:text-is("Rechamada")[disabled]');
  await pagina.keyboard.press('r');
  await pagina.waitForTimeout(400);
  const senhas = (await servidor.pedir('GET', '/api/senhas', { token })).corpo;
  assert.equal(senhas.find(({ codigo }) => codigo === 'N002').vezes_chamada, 2, 'chamada uma vez e rechamada uma vez');
});

test('sem conexão: a faixa avisa, os atalhos param, e na volta a tela traz o que mudou', async () => {
  const { pagina, servidor, contexto } = painel;
  await contexto.setOffline(true);
  await pagina.waitForSelector('#faixa-sem-conexao', { timeout: 20_000 });
  await servidor.pedir('POST', '/api/senhas', { token, corpo: { fila: 'recepcao' } });
  await pagina.keyboard.press('f');
  await contexto.setOffline(false);
  await pagina.waitForSelector('#faixa-sem-conexao', { state: 'detached', timeout: 20_000 });
  await pagina.waitForSelector('.lista-fila li:has-text("N003")', { timeout: 10_000 });
  const senhas = (await servidor.pedir('GET', '/api/senhas', { token })).corpo;
  assert.equal(senhas.find(({ codigo }) => codigo === 'N002').status, 'chamada', 'o F sem conexão não finalizou');
});

test('aviso de erro fica na tela até ser fechado', async () => {
  const { pagina } = painel;
  await pagina.evaluate(async () => {
    const { mostrarAviso } = await import('/shared/avisos-na-tela.js');
    mostrarAviso('Erro de teste', 'erro');
  });
  await pagina.waitForTimeout(4500);
  await pagina.click('.aviso.erro .aviso-fechar');
  await pagina.waitForSelector('.aviso.erro', { state: 'detached' });
});
