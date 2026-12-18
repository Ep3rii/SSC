const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const tela = new PainelNoNavegador(4456);
let token = '';
before(async () => {
  await tela.iniciar();
  token = await tela.servidor.entrarComoAdmin();
  await tela.servidor.cadastrarLocaisDeExemplo(token);
});
after(() => tela.parar());

test('chamada feita com a TV sem rede é anunciada quando a TV volta', async () => {
  const { pagina, servidor, contexto } = tela;
  await tela.abrirTela('/tv/?som=off');
  await pagina.waitForSelector('#conexao.oculto', { state: 'attached' });
  const guiche = (await servidor.pedir('GET', '/api/locais', { token })).corpo.find((local) => local.tipo === 'guiche');
  await contexto.setOffline(true);
  await pagina.waitForSelector('#conexao:not(.oculto)', { timeout: 20_000 });
  // as chamadas esmaecem e o aviso diz até quando a tela vale, em letra que se lê de longe
  assert.equal(await pagina.evaluate(() => document.body.classList.contains('tv-sem-conexao')), true);
  assert.match(await pagina.textContent('#conexao-hora') ?? '', /^Atualizado às \d\d:\d\d$/);
  assert.ok(await pagina.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#conexao strong') ?? document.body).fontSize)) >= 28);
  await servidor.pedir('POST', '/api/senhas', { token, corpo: { fila: 'recepcao' } });
  await servidor.pedir('POST', '/api/senhas/proxima', { token, corpo: { local_id: guiche.id } });
  await contexto.setOffline(false);
  await pagina.waitForSelector('#destaque:not(.oculto) .codigo:text-is("N001")', { timeout: 20_000 });
  assert.equal(await pagina.evaluate(() => document.body.classList.contains('tv-sem-conexao')), false, 'de volta, sem esmaecer');
  assert.equal(await pagina.isHidden('#conexao'), true);
  assert.deepEqual(tela.errosDaPagina.filter((erro) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch|NetworkError/i.test(String(erro))), []);
});

test('depois de uma atualização do SSC, a TV recarrega sozinha (sem teclado, ninguém a recarregaria)', async () => {
  const { pagina, servidor } = tela;
  await tela.abrirTela('/tv/?som=off');
  await pagina.waitForSelector('#conexao.oculto', { state: 'attached' });
  await pagina.evaluate(() => { /** @type {any} */ (window).antesDaAtualizacao = true; });
  // o servidor "atualizado" passa a responder outra versão; o aviso de configuração faz a TV conferir
  await pagina.route('**/api/config', async (rota) => {
    // a TV recarrega no meio: um pedido que a página já abandonou não tem mais a quem responder
    const resposta = await rota.fetch().catch(() => null);
    if (resposta) await rota.fulfill({ response: resposta, json: { ...(await resposta.json()), versao: '99.9.9' } }).catch(() => {});
  });
  await servidor.pedir('PUT', '/api/admin/config', { token, corpo: { nome_clinica: 'Clínica Atualizada' } });
  await pagina.waitForFunction(() => !(/** @type {any} */ (window).antesDaAtualizacao), null, { timeout: 15_000 });
  await pagina.unroute('**/api/config');
});
