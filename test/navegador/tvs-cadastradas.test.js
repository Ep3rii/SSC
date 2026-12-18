const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const tela = new PainelNoNavegador(4385);
/** @type {Record<string, number>} */
const locais = {};
let token = '';

before(async () => {
  await tela.iniciar();
  await tela.entrarComoAdmin();
  token = await tela.servidor.entrarComoAdmin();
  for (const local of (await tela.servidor.pedir('GET', '/api/locais', { token })).corpo) locais[local.nome] = local.id;
  await tela.irPara('TVs');
});
after(() => tela.parar());

/** Emite uma senha na recepção e a chama no guichê. @param {string} guiche @returns {Promise<string>} o código chamado */
async function chamarNo(guiche) {
  const [normal] = (await tela.servidor.pedir('GET', '/api/tipos-de-senha', { token })).corpo;
  await tela.servidor.pedir('POST', '/api/senhas', { token, corpo: { fila: 'recepcao', tipo_id: normal.id } });
  return (await tela.servidor.pedir('POST', '/api/senhas/proxima', { token, corpo: { local_id: locais[guiche] } })).corpo.codigo;
}

test('cadastrar uma TV só do Guichê 1, sem som: o endereço aparece na lista', async () => {
  const { pagina } = tela;
  await pagina.locator('.secao-das-tvs', { hasText: 'Nenhuma TV cadastrada' }).waitFor();
  await pagina.click('[data-acao="editarTv"]');
  await pagina.fill('#modal-corpo [name=nome]', 'TV da Recepção');
  await pagina.check('#modal-corpo [name=quais_locais][value=alguns]');
  await pagina.check(`#modal-corpo [name=local_${locais['Guichê 1']}]`);
  await pagina.selectOption('#modal-corpo [name=som]', 'mudo').catch(() => tela.escolher('Som', 'Sem som'));
  await pagina.click('#modal-ok');
  await tela.esperarAviso('TV salva');
  await pagina.locator('.endereco-da-tv:text-is("/tv/?tela=tv-da-recepcao")').waitFor();
  assert.match(await pagina.textContent('.secao-das-tvs tbody') ?? '', /Guichê 1/);
});

test('a TV cadastrada mostra só as chamadas do Guichê 1; sem cadastro, /tv mostra todas', async () => {
  const daRecepcao = await tela.contexto.newPage();
  await daRecepcao.goto(`${tela.servidor.base}/tv/?tela=tv-da-recepcao&som=off`);
  const todas = await tela.contexto.newPage();
  await todas.goto(`${tela.servidor.base}/tv/?som=off`);
  const doGuiche2 = await chamarNo('Guichê 2');
  const doGuiche1 = await chamarNo('Guichê 1');
  await daRecepcao.waitForSelector(`#atual .codigo:text-is("${doGuiche1}")`);
  await todas.waitForSelector(`#historico .h-codigo:text-is("${doGuiche2}")`);
  assert.equal(await daRecepcao.locator(`text="${doGuiche2}"`).count(), 0, 'a chamada do Guichê 2 não aparece na TV da recepção');
  assert.equal(await daRecepcao.textContent('#mensagem-rodape'), 'Fique atento à TV', 'TV sem som não promete voz');
  assert.equal(await daRecepcao.isVisible('#aviso-da-tela'), false);
  await Promise.all([daRecepcao.close(), todas.close()]);
});

test('endereço de TV que não existe: mostra todas as chamadas e avisa no rodapé', async () => {
  const desconhecida = await tela.contexto.newPage();
  await desconhecida.goto(`${tela.servidor.base}/tv/?tela=tv-apagada&som=off`);
  await desconhecida.waitForSelector('#aviso-da-tela:not(.oculto)');
  assert.ok(await desconhecida.locator('#historico li, #atual .codigo').count() > 0);
  await desconhecida.close();
  assert.deepEqual(tela.errosDaPagina, []);
});

test('estilo da tela: escolhido na TV, aparece na lista e a TV recebe', async () => {
  const { pagina } = tela;
  await tela.irPara('TVs');
  await pagina.click('.secao-das-tvs [data-acao="editarTv"][data-id]');
  assert.equal(await pagina.inputValue('#modal-corpo [name=estilo]'), 'padrao');
  await pagina.selectOption('#modal-corpo [name=estilo]', 'guiches').catch(() => tela.escolher('Estilo da tela', 'Painel de guichês'));
  await pagina.click('#modal-ok');
  await tela.esperarAviso('TV salva');
  await pagina.locator('.secao-das-tvs tbody td:text-is("Painel de guichês")').waitFor();
  assert.equal((await tela.servidor.pedir('GET', '/api/tv?tela=tv-da-recepcao')).corpo.tela.estilo, 'guiches');
  assert.deepEqual(tela.errosDaPagina, []);
});
