const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

/** Menor PNG válido (1×1 px): o logo do perfil "Dia". */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const tela = new PainelNoNavegador(4371);
/** @type {import('playwright-core').Page} */
let tv;

before(async () => {
  await tela.iniciar();
  await tela.entrarComoAdmin();
  tv = await tela.contexto.newPage();
  await tv.goto(`${tela.servidor.base}/tv/?som=off`);
  await tela.irPara('Configurações');
});
after(() => tela.parar());

/** @param {string} nome @returns {Promise<void>} */
async function salvarComoPerfil(nome) {
  const { pagina } = tela;
  await pagina.click('[data-perfil="criar"]');
  await pagina.fill('#modal-corpo [name=nome]', nome);
  await pagina.click('#modal-ok');
  await tela.esperarAviso(`Perfil "${nome}" salvo`);
}

/** @param {string} nome @returns {import('playwright-core').Locator} */
const cartao = (nome) => tela.pagina.locator('.cartao-perfil', { hasText: nome });

test('sem perfis, a seção explica como criar o primeiro', async () => {
  await tela.pagina.locator('#secao-perfis', { hasText: 'Nenhum perfil ainda' }).waitFor();
});

test('salvar como perfil guarda o que está no formulário, mesmo antes de "Salvar configurações"', async () => {
  const { pagina } = tela;
  await pagina.setInputFiles('#arquivo-logo', { name: 'dia.png', mimeType: 'image/png', buffer: PNG });
  await tela.esperarAviso('Logo enviado');
  // nome digitado e ainda não salvo: o perfil precisa guardá-lo
  await pagina.fill('#form-config [name=nome_clinica]', 'Clínica Dia');
  await salvarComoPerfil('Dia');
  await cartao('Dia').locator('.selo-perfil-ativo:text-is("Ativo")').waitFor();
  assert.match(await cartao('Dia').textContent() ?? '', /Clínica Dia/);
  await cartao('Dia').locator('.logo-do-perfil img[src^="/marca/perfis/"]').waitFor();
  await tv.waitForSelector('#nome-clinica:text-is("Clínica Dia")');
});

test('mudar a aparência avisa que o perfil ativo tem mudanças; aplicar outro perfil troca tudo nas telas', async () => {
  const { pagina } = tela;
  await pagina.fill('#form-config [name=nome_clinica]', 'Clínica Noite');
  await pagina.click('label.opcao-paleta:has(input[value=grafite])');
  await pagina.click('#form-config button[type=submit]');
  await tela.esperarAviso('Configurações salvas');
  await cartao('Dia').locator('.selo-perfil-ativo:text-is("Ativo, com mudanças")').waitFor();
  await pagina.locator('#secao-perfis .aviso-tema', { hasText: 'A aparência mudou' }).waitFor();
  await salvarComoPerfil('Noite');

  await cartao('Dia').locator('[data-perfil="aplicar"]').click();
  await pagina.click('#modal-ok');
  await tela.esperarAviso('Perfil "Dia" aplicado');
  await tv.waitForSelector('#nome-clinica:text-is("Clínica Dia")');
  // o formulário é redesenhado com a aparência do perfil
  assert.equal(await pagina.inputValue('#form-config [name=nome_clinica]'), 'Clínica Dia');
  assert.equal(await pagina.isChecked('#form-config [name=paleta][value=ssc]'), true);
  assert.equal(await pagina.textContent('#app-clinica'), 'Clínica Dia');
  await cartao('Dia').locator('.selo-perfil-ativo:text-is("Ativo")').waitFor();
  assert.equal(await cartao('Dia').locator('[data-perfil="aplicar"]').count(), 0, 'o perfil ativo sem mudanças não tem "Aplicar"');
});

test('renomear e excluir um perfil', async () => {
  const { pagina } = tela;
  await cartao('Noite').locator('[data-perfil="renomear"]').click();
  await pagina.fill('#modal-corpo [name=nome]', 'Plantão');
  await pagina.click('#modal-ok');
  await tela.esperarAviso('Perfil renomeado');
  await cartao('Plantão').locator('[data-perfil="excluir"]').click();
  await pagina.click('#modal-ok');
  await tela.esperarAviso('Perfil excluído');
  assert.equal(await pagina.locator('.cartao-perfil').count(), 1);
  assert.deepEqual(tela.errosDaPagina, []);
});
