const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const tela = new PainelNoNavegador(4447);
let token = '';
/** @type {Record<string, number>} */
const locais = {};
const pedir = (metodo, caminho, corpo) => tela.servidor.pedir(metodo, caminho, { token, corpo });

before(async () => {
  await tela.iniciar();
  token = await tela.servidor.entrarComoAdmin();
  await tela.servidor.cadastrarLocaisDeExemplo(token);
  for (const local of (await pedir('GET', '/api/locais')).corpo) locais[local.nome] = local.id;
  await pedir('PUT', '/api/admin/config', { nome_clinica: 'Clínica Teste' });
});
after(() => tela.parar());

/** Emite e chama uma senha da recepção no local. @param {string} local @returns {Promise<string>} o código */
async function chamarNo(local) {
  await pedir('POST', '/api/senhas', { fila: 'recepcao' });
  return (await pedir('POST', '/api/senhas/proxima', { local_id: locais[local] })).corpo.codigo;
}

test('painel de guichês: um bloco por local; a chamada cresce até cobrir o quadro e o bloco fica com a senha', async () => {
  const { pagina } = tela;
  await pagina.setViewportSize({ width: 1600, height: 900 });
  await tela.abrirTela('/tv/?estilo=guiches&som=off');
  await pagina.waitForSelector('.quadro .posto');
  assert.equal(await pagina.locator('.quadro .posto').count(), Object.keys(locais).length);
  assert.equal(await pagina.isVisible('#atual'), false, 'a chamada grande do estilo padrão não aparece');
  const codigo = await chamarNo('Guichê 1');
  await pagina.waitForSelector(`.chamada-do-posto.aberta .codigo:text-is("${codigo}")`);
  await pagina.waitForSelector('.chamada-do-posto', { state: 'detached', timeout: 20_000 });
  const bloco = pagina.locator('.quadro .posto.recente');
  assert.equal(await bloco.locator('.nome').textContent(), 'Guichê 1');
  assert.equal(await bloco.locator('.codigo').textContent(), codigo);
  assert.match(await bloco.locator('.quando').textContent() ?? '', /^agora$/);
  assert.deepEqual(tela.errosDaPagina, []);
});

test('recepção serena: sem avisos, as boas-vindas da clínica; a chamada vem num cartão e fica na faixa', async () => {
  const { pagina } = tela;
  await tela.abrirTela('/tv/?estilo=serena&som=off');
  await pagina.waitForSelector('.boas-vindas [data-nome-da-clinica]:text-is("Clínica Teste")');
  assert.equal(await pagina.isVisible('.topo'), false, 'a faixa da clínica faz o papel do topo');
  const codigo = await chamarNo('Guichê 2');
  await pagina.waitForSelector(`.cartao-da-chamada.aberto .codigo:text-is("${codigo}")`);
  assert.equal(await pagina.locator('.palco.chamando').count(), 1, 'os avisos escurecem durante a chamada');
  await pagina.waitForSelector('.cartao-da-chamada:not(.aberto)', { state: 'attached', timeout: 20_000 });
  assert.equal(await pagina.textContent('.faixa .agora .codigo'), codigo);
  assert.equal(await pagina.textContent('.faixa .agora .local'), 'Guichê 2');
  assert.ok(await pagina.locator('.faixa .anteriores li').count() >= 1, 'a chamada do teste anterior vai para as anteriores');
  assert.deepEqual(tela.errosDaPagina, []);
});

test('recepção serena: os avisos ocupam a tela toda, sem esperar o intervalo depois da chamada', async () => {
  const { pagina } = tela;
  await pedir('POST', '/api/avisos-da-tv', { tipo: 'texto', titulo: 'Vacinação contra a gripe', mensagem: 'Sala 4, das 8h às 16h.', duracao: 20, ativo: true });
  await tela.abrirTela('/tv/?estilo=serena&som=off');
  await pagina.waitForSelector('#aviso:not(.oculto) .aviso-titulo:text-is("Vacinação contra a gripe")', { timeout: 10_000 });
  assert.equal(await pagina.isVisible('.boas-vindas'), false);
  assert.deepEqual(tela.errosDaPagina, []);
});
