const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');
const { SENHA_DO_ADMIN } = require('../apoio/servidor-de-teste');

const tela = new PainelNoNavegador(4321);

before(async () => {
  await tela.iniciar();
  await tela.entrarComoAdmin();
  await tela.irPara('Configurações');
});
after(() => tela.parar());

test('Configurações › Backups: fazer backup agora coloca a cópia na lista, com Baixar e Restaurar', async () => {
  const { pagina } = tela;
  const secao = pagina.locator('#secao-backups');
  await secao.locator('text=pasta').first().waitFor();
  await secao.locator('button:has-text("Fazer backup agora")').click();
  await tela.esperarAviso('Backup feito');
  const linha = secao.locator('tbody tr', { hasText: 'Manual' });
  await linha.waitFor();
  assert.ok(await linha.locator('button:has-text("Baixar")').isVisible());
  assert.ok(await linha.locator('button:has-text("Restaurar")').isVisible());
  const download = pagina.waitForEvent('download');
  await linha.locator('button:has-text("Baixar")').click();
  assert.match((await download).suggestedFilename(), /^ssc-.*-manual\.db$/);
});

test('restaurar pede a senha, explica o que acontece e volta à tela de login', async () => {
  const { pagina } = tela;
  await tela.servidor.pedir('POST', '/api/locais', { token: await tela.servidor.entrar('admin', SENHA_DO_ADMIN), corpo: { nome: 'Depois do backup', tipo: 'guiche' } });
  const linha = pagina.locator('#secao-backups tbody tr', { hasText: 'Manual' }).first();
  await linha.locator('button:has-text("Restaurar")').click();
  const texto = await pagina.textContent('#modal-form') ?? '';
  assert.match(texto, /depois/i);
  assert.match(texto, /Antes da restauração/);
  await pagina.fill('#modal-form [name=senha]', SENHA_DO_ADMIN);
  await pagina.click('#modal-ok');
  await pagina.waitForSelector('#tela-login:not(.oculto)');
  await tela.esperarAviso('Backup restaurado');
  await tela.entrarComoAdmin();
  await tela.irPara('Guichês e consultórios');
  assert.equal(await pagina.locator('#conteudo', { hasText: 'Depois do backup' }).count(), 0);
  assert.deepEqual(tela.errosDaPagina, []);
});
