const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { version } = require('../../package.json');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const tela = new PainelNoNavegador(4381);
before(async () => {
  await tela.iniciar();
  await tela.entrarComoAdmin();
});
after(() => tela.parar());

test('"Sobre o SSC" no menu do usuário: versão, titular e links dos documentos, numa janela só de leitura', async () => {
  const { pagina } = tela;
  await pagina.locator('[data-acao="sobre"]').dispatchEvent('click');
  const janela = pagina.locator('#modal:not(.oculto)');
  await janela.waitFor();
  assert.equal(await pagina.textContent('#modal-titulo'), 'Sobre o SSC');
  const texto = await pagina.textContent('#modal-corpo') ?? '';
  assert.match(texto, new RegExp(`Versão ${version.replaceAll('.', '\\.')}`));
  assert.match(texto, /Euzébio Pereira da Silva Filho/);
  assert.match(texto, /Licença de uso perpétua, por unidade/);
  for (const [rotulo, endereco] of [['Termos de Licença de Uso', '/sobre/termos'], ['Privacidade (LGPD)', '/sobre/privacidade'], ['Componentes de terceiros', '/sobre/terceiros']]) {
    assert.equal(await pagina.getAttribute(`#modal-corpo a:text-is("${rotulo}")`, 'href'), endereco, rotulo);
  }
  assert.equal(await pagina.isVisible('#modal [data-acao="fecharModal"]'), false, 'só o botão Fechar');
  await pagina.click('#modal-ok');
  await pagina.locator('#modal.oculto').waitFor({ state: 'attached' });
  assert.deepEqual(tela.errosDaPagina, []);
});

test('a página dos Termos abre com as cores da clínica e o texto formatado', async () => {
  const termos = await tela.contexto.newPage();
  await termos.goto(`${tela.servidor.base}/sobre/termos`);
  await termos.waitForSelector('h1:text-is("Termos de Licença de Uso do SSC")');
  assert.ok(await termos.locator('.texto-do-documento h2').count() >= 10);
  await termos.close();
});

test('no celular, a gaveta do menu mostra a escolha do modo e o "Sobre o SSC"', async () => {
  const { pagina } = tela;
  await pagina.setViewportSize({ width: 390, height: 800 });
  await pagina.click('#btn-menu');
  await pagina.click('#botao-tema');
  await pagina.locator('.escolha-de-tema [data-modo="escuro"]').click();
  assert.equal(await pagina.getAttribute('html', 'data-tema'), 'escuro');
  assert.equal(await pagina.isVisible('[data-acao="sobre"]'), true);
  await pagina.click('#botao-tema');
  await pagina.locator('.escolha-de-tema [data-modo="automatico"]').click();
});
