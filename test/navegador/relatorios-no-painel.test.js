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
  assert.match(await pagina.textContent('.grupo-recepcao') ?? '', /Atendimento médio/);
  const porTipo = pagina.locator('section.cartao', { hasText: 'Por tipo de senha' });
  assert.match(await porTipo.textContent() ?? '', /Atendimento Normal/);
  assert.equal(await pagina.locator('section.cartao h2:text-is("Por dia")').count(), 0, 'um dia só: sem a tabela por dia');
});

test('período "Últimos 30 dias" mostra a tabela por dia; exporta planilha e dados; imprimir abre a impressão', async () => {
  const { pagina } = tela;
  await tela.escolher('Período', 'Últimos 30 dias');
  await pagina.waitForSelector('.subtitulo:has-text("De ")');
  await pagina.waitForSelector('section.cartao h2:text-is("Por dia")');
  assert.equal(await pagina.inputValue('#rel-periodo'), '30');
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

test('filtros: fila Consultório esconde a recepção; o filtro aparece no subtítulo e "Limpar filtros" volta tudo; há comparação', async () => {
  const { pagina } = tela;
  await tela.escolher('Período', 'Hoje');
  // a tela é redesenhada: espera o período de um dia antes de mexer no filtro
  await pagina.waitForFunction(() => !document.querySelector('.subtitulo')?.textContent?.startsWith('De '));
  await pagina.waitForSelector('.comparacao-do-relatorio:has-text("variação em relação a")');
  await tela.escolher('Filtrar por fila', 'Consultório');
  await pagina.waitForSelector('.subtitulo:has-text("Consultório")');
  assert.equal(await pagina.locator('.grupo-recepcao').count(), 0);
  assert.equal(await pagina.locator('.grupo-consultorio').count(), 1);
  const pedido = pagina.waitForRequest((requisicao) => requisicao.url().includes('/api/relatorios.xlsx'));
  await pagina.click('[data-acao="relPlanilha"]');
  assert.match((await pedido).url(), /fila=consultorio/, 'a planilha segue os filtros');
  await pagina.click('[data-acao="relLimparFiltros"]');
  await pagina.waitForSelector('.grupo-recepcao');
  assert.equal(await pagina.locator('[data-acao="relLimparFiltros"]').count(), 0);
  assert.deepEqual(tela.errosDaPagina, []);
});
