const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const tela = new PainelNoNavegador(4331);

before(async () => {
  await tela.iniciar();
  // a impressão de verdade abriria a janela do sistema: só contamos os pedidos
  await tela.contexto.addInitScript(() => { window.impressoes = 0; window.print = () => { window.impressoes += 1; }; });
  await tela.entrarComoAdmin();
  const token = await tela.servidor.entrarComoAdmin();
  await tela.servidor.pedir('POST', '/api/senhas', { token, corpo: { fila: 'recepcao' } });
  await tela.irPara('Relatórios');
});
after(() => tela.parar());

test('relatório do dia: indicadores com espera e atendimento, e a tabela por tipo de senha', async () => {
  const { pagina } = tela;
  assert.match(await pagina.textContent('.indicadores') ?? '', /Atendimento na recepção/);
  const porTipo = pagina.locator('section.cartao', { hasText: 'Por tipo de senha' });
  assert.match(await porTipo.textContent() ?? '', /Atendimento Normal/);
  assert.equal(await pagina.locator('section.cartao h2:text-is("Por dia")').count(), 0, 'um dia só: sem a tabela por dia');
});

test('atalho "30 dias" mostra o período e a tabela por dia; exporta planilha e dados; imprimir abre a impressão', async () => {
  const { pagina } = tela;
  await pagina.click('[data-acao="relPeriodo"][data-atalho="30"]');
  await pagina.waitForSelector('.subtitulo:has-text("De ")');
  await pagina.waitForSelector('section.cartao h2:text-is("Por dia")');
  assert.equal(await pagina.getAttribute('[data-atalho="30"]', 'aria-pressed'), 'true');
  const planilha = pagina.waitForEvent('download');
  await pagina.click('[data-acao="relPlanilha"]');
  assert.match((await planilha).suggestedFilename(), /^ssc-relatorio-\d{4}-\d{2}-\d{2}_a_\d{4}-\d{2}-\d{2}\.xlsx$/);
  const dados = pagina.waitForEvent('download');
  await pagina.click('[data-acao="relDados"]');
  assert.match((await dados).suggestedFilename(), /^ssc-senhas-.*\.csv$/);
  await pagina.click('[data-acao="relImprimir"]');
  assert.equal(await pagina.evaluate(() => window.impressoes), 1);
  assert.deepEqual(tela.errosDaPagina, []);
});
