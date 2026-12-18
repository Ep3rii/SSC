const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const painel = new PainelNoNavegador(4452);
before(async () => {
  await painel.iniciar();
  await painel.entrarComoAdmin();
});
after(() => painel.parar());

test('clique duplo em "Chamar próxima" chama uma senha só e não encerra ninguém sem atendimento', async () => {
  const { pagina, servidor } = painel;
  const token = await servidor.entrarComoAdmin();
  await pagina.click('.escolha-local .opcao-local:has-text("Guichê 1")');
  await pagina.waitForSelector('#btn-local:has-text("Guichê 1")');
  for (let senha = 0; senha < 3; senha += 1) await servidor.pedir('POST', '/api/senhas', { token, corpo: { fila: 'recepcao' } });
  await pagina.waitForSelector('.lista-fila li:has-text("N003")');
  // a confirmação "ainda não foi encaminhada" seria aceita por quem está com pressa
  pagina.on('dialog', (dialogo) => dialogo.accept());
  await pagina.dblclick('[data-acao="proxima"]');
  await pagina.waitForSelector('.codigo-gigante:text-is("N001")');
  await pagina.waitForTimeout(800);
  const senhas = (await servidor.pedir('GET', '/api/senhas', { token })).corpo;
  const situacao = Object.fromEntries(senhas.map((senha) => [senha.codigo, senha.status]));
  assert.deepEqual(situacao, { N001: 'chamada', N002: 'aguardando', N003: 'aguardando' });
  assert.deepEqual(painel.errosDaPagina, []);
});
