const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const painel = new PainelNoNavegador(4439);
let token = '';

before(async () => {
  await painel.iniciar();
  await painel.entrarComoAdmin();
  token = await painel.servidor.entrarComoAdmin();
});
after(() => painel.parar());

test('inativo sem histórico: Excluir; com histórico: Arquivar, que vai para "Arquivados" e volta com Desarquivar', async () => {
  const { pagina, servidor } = painel;
  const pedir = (metodo, caminho, corpo) => servidor.pedir(metodo, caminho, { token, corpo });
  const engano = (await pedir('POST', '/api/tipos-de-senha', { nome: 'Engano', letra: 'K', ativo: false })).corpo;
  const usado = (await pedir('POST', '/api/tipos-de-senha', { nome: 'Exames', letra: 'X' })).corpo;
  await pedir('POST', '/api/senhas', { fila: 'recepcao', tipo_id: usado.id });
  await pedir('PUT', `/api/tipos-de-senha/${usado.id}`, { ...usado, ativo: false });
  await painel.irPara('Tipos de senha');
  assert.equal(await pagina.locator('[data-acao="excluirCadastro"]').count(), 1, 'só o sem histórico');
  assert.equal(await pagina.locator('[data-acao="arquivarCadastro"]').count(), 1, 'só o com histórico');
  assert.equal(await pagina.locator('[data-acao="excluirCadastro"]').getAttribute('data-id'), String(engano.id));
  await pagina.click('[data-acao="excluirCadastro"]');
  // a confirmação de perigo começa no Voltar: um Enter apressado não exclui
  assert.equal(await pagina.evaluate(() => document.activeElement?.textContent), 'Voltar');
  assert.match(await pagina.getAttribute('#modal-ok', 'class') ?? '', /perigo/);
  await pagina.click('#modal-ok:has-text("Excluir")');
  await painel.esperarAviso('foi excluído');
  await pagina.waitForFunction(() => !document.querySelector('[data-acao="excluirCadastro"]'));
  await pagina.click('[data-acao="arquivarCadastro"]');
  await pagina.click('#modal-ok:has-text("Arquivar")');
  await painel.esperarAviso('foi arquivado');
  await pagina.waitForSelector('.cadastros-arquivados summary:text-is("Arquivados (1)")');
  assert.equal(await pagina.locator('.tabela td:has-text("Exames")').count(), 0, 'saiu da tabela');
  await pagina.click('.cadastros-arquivados summary');
  await pagina.click('[data-acao="desarquivarCadastro"]');
  await painel.esperarAviso('voltou como inativo');
  await pagina.waitForSelector('.tabela td:has-text("Exames")');
  assert.deepEqual(painel.errosDaPagina, []);
});
