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
  assert.match(await pagina.textContent('.grupo-recepcao') ?? '', /Tempo médio de atendimento/);
  assert.equal(await pagina.locator('.grupo-recepcao .indicador.destaque').count(), 2, 'espera e pessoas aguardando em destaque');
  assert.match(await pagina.textContent('.grupo-recepcao') ?? '', /Sem dados anteriores|a mais que ontem|Mesmo número de ontem/);
  assert.doesNotMatch(await pagina.textContent('#conteudo') ?? '', /Metas|Sem meta|melhorou|piorou/);
  assert.match(await pagina.textContent('.grupo-agenda') ?? '', /Nenhum agendamento no período/);
  assert.match(await pagina.textContent('.grupo-agenda') ?? '', /Filtros aplicados à agenda: período e profissional/);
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

test('período "Todo o histórico": do primeiro dia com dados até hoje', async () => {
  const { pagina } = tela;
  await tela.escolher('Período', 'Este ano');
  const hoje = await pagina.evaluate(() => new Date().toLocaleDateString('sv-SE'));
  await pagina.waitForFunction((inicio) => document.querySelector('#rel-de')?.value === inicio, `${hoje.slice(0, 4)}-01-01`);
  const primeiro = await pagina.getAttribute('#rel-periodo', 'data-primeiro');
  assert.equal(primeiro, hoje, 'as senhas do teste são de hoje');
  await tela.escolher('Período', 'Todo o histórico');
  await pagina.waitForFunction((dia) => document.querySelector('#rel-de')?.value === dia, primeiro);
  assert.equal(await pagina.inputValue('#rel-ate'), hoje);
  assert.deepEqual(tela.errosDaPagina, []);
});

test('filtros: fila Consultório esconde a recepção; o filtro aparece no subtítulo e "Limpar filtros" volta tudo; há comparação', async () => {
  const { pagina } = tela;
  await tela.escolher('Período', 'Hoje');
  // a tela é redesenhada: espera o período de um dia antes de mexer no filtro
  await pagina.waitForFunction(() => !document.querySelector('.subtitulo')?.textContent?.startsWith('De '));
  await pagina.waitForSelector('.comparacao-do-relatorio:has-text("Comparação com o dia anterior, usando os mesmos filtros.")');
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

test('pessoas aguardando: hoje é a fila de agora; num dia passado, as senhas que ficaram sem encerrar pedem ação', async () => {
  const { pagina } = tela;
  await tela.abrir('relatorios');
  await tela.escolher('Período', 'Hoje');
  await pagina.waitForSelector('.grupo-recepcao .indicador:has-text("Pessoas aguardando") .comparacao:has-text("Na fila agora")');
  await tela.escolher('Período', 'Ontem');
  await pagina.waitForSelector('.grupo-recepcao .indicador:has-text("Senhas não encerradas")');
  assert.equal(await pagina.locator('.grupo-recepcao .pede-acao').count(), 0, 'ontem não ficou nada aguardando');
  assert.ok(await pagina.locator('.grupo-recepcao .info').count() >= 2, 'explicações no "i"');
  assert.deepEqual(tela.errosDaPagina, []);
});

test('profissional desabilitado com a recepção (ou um guichê): atende só no consultório', async () => {
  const { pagina } = tela;
  await tela.abrir('relatorios');
  await pagina.waitForSelector('.grupo-recepcao');
  await tela.escolher('Filtrar por fila', 'Recepção');
  await pagina.waitForSelector('.filtro.bloqueado:has-text("Profissional") select[disabled]', { state: 'attached' });
  assert.match(await pagina.textContent('.filtro.bloqueado') ?? '', /Não se aplica à recepção/);
  await pagina.click('[data-acao="relLimparFiltros"]');
  await pagina.waitForSelector('.filtro:has-text("Profissional"):not(.bloqueado)');
  assert.deepEqual(tela.errosDaPagina, []);
});

test('o "i" abre e fecha ao tocar, fecha com Esc, tem área de toque de 24 px e não sai da tela', async () => {
  const { pagina } = tela;
  await pagina.setViewportSize({ width: 390, height: 844 });
  await tela.abrir('relatorios');
  await pagina.waitForSelector('.grupo-recepcao .info');
  const icones = pagina.locator('.grupo-recepcao .info');
  const ultimo = icones.last();
  await ultimo.scrollIntoViewIfNeeded();
  await ultimo.click();
  assert.equal(await ultimo.getAttribute('aria-expanded'), 'true');
  const balao = await ultimo.evaluate((icone) => {
    const estilo = getComputedStyle(icone, '::after');
    const caixa = icone.getBoundingClientRect();
    const toque = getComputedStyle(icone, '::before');
    return { conteudo: estilo.content, lado: icone.dataset.lado, alvo: caixa.width - 2 * parseFloat(toque.left) };
  });
  assert.match(balao.conteudo, /Média|Senhas|Consultas/);
  assert.ok(balao.alvo >= 23.5, `área de toque ${balao.alvo}px`);
  await pagina.keyboard.press('Escape');
  assert.equal(await ultimo.getAttribute('aria-expanded'), 'false');
  await ultimo.click();
  await pagina.click('h1');
  assert.equal(await ultimo.getAttribute('aria-expanded'), 'false', 'toque fora fecha');
  await pagina.setViewportSize({ width: 1280, height: 900 });
  assert.deepEqual(tela.errosDaPagina, []);
});

test('impressão / PDF: cabeçalho com clínica, período, filtros e quem gerou; sem os controles e os "i"', async () => {
  const { pagina } = tela;
  await tela.abrir('relatorios');
  await pagina.waitForSelector('.grupo-recepcao');
  await pagina.emulateMedia({ media: 'print' });
  assert.ok(await pagina.isVisible('.cabecalho-da-impressao'));
  assert.match(await pagina.textContent('.cabecalho-da-impressao') ?? '', /Relatório de atendimento[\s\S]*Período[\s\S]*Filtros[\s\S]*Gerado em[\s\S]*por Administrador/);
  for (const escondido of ['.barra-do-relatorio', '.cabecalho-da-tela', '.grupo-recepcao .info', '.fechamento']) {
    assert.equal(await pagina.isVisible(escondido), false, escondido);
  }
  await pagina.emulateMedia({ media: 'screen' });
  assert.equal(await pagina.isVisible('.cabecalho-da-impressao'), false, 'na tela, o cabeçalho do papel não aparece');
});
