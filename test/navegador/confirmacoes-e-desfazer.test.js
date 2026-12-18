const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const painel = new PainelNoNavegador(4474);
let token = '';
before(async () => {
  await painel.iniciar();
  await painel.entrarComoAdmin();
  token = await painel.servidor.entrarComoAdmin();
  await painel.pagina.click('.escolha-local .opcao-local:has-text("Guichê 1")');
  await painel.pagina.waitForSelector('#btn-local:has-text("Guichê 1")');
});
after(() => painel.parar());

const situacao = async (codigo) => (await painel.servidor.pedir('GET', '/api/senhas', { token })).corpo.find((senha) => senha.codigo === codigo)?.status;

test('cancelar uma senha da fila: janela com o código, botão de perigo, foco em "Manter na fila"', async () => {
  const { pagina, servidor } = painel;
  await servidor.pedir('POST', '/api/senhas', { token, corpo: { fila: 'recepcao' } });
  await pagina.hover('.lista-fila li:has-text("N001")');
  await pagina.click('.lista-fila li:has-text("N001") .f-cancelar');
  await pagina.waitForSelector('#modal-titulo:text-is("Cancelar a senha N001?")');
  assert.equal(await pagina.evaluate(() => document.activeElement?.textContent), 'Manter na fila');
  assert.match(await pagina.getAttribute('#modal-ok', 'class') ?? '', /perigo/);
  await pagina.keyboard.press('Enter');
  await pagina.waitForSelector('#modal.oculto', { state: 'attached' });
  assert.equal(await situacao('N001'), 'aguardando', 'Enter no "Manter na fila" não cancela');
});

test('Finalizar sem querer: o aviso traz "Desfazer", e a senha volta a ficar com o guichê', async () => {
  const { pagina } = painel;
  await pagina.keyboard.press('p');
  await pagina.waitForSelector('.codigo-gigante:text-is("N001")');
  await pagina.keyboard.press('f');
  await pagina.locator('.aviso', { hasText: 'N001 finalizada' }).waitFor();
  await pagina.click('.aviso .aviso-acao:has-text("Desfazer")');
  await pagina.waitForSelector('.codigo-gigante:text-is("N001")');
  assert.equal(await situacao('N001'), 'chamada');
});

test('chamar a próxima com a atual ainda não encaminhada pergunta antes, com botões que dizem o que fazem', async () => {
  const { pagina, servidor } = painel;
  await servidor.pedir('POST', '/api/senhas', { token, corpo: { fila: 'recepcao' } });
  await pagina.waitForSelector('.lista-fila li:has-text("N002")');
  await pagina.keyboard.press('p');
  await pagina.waitForSelector('#modal-titulo:text-is("N001 ainda não foi encaminhada")');
  assert.equal(await pagina.textContent('#modal-ok'), 'Finalizar N001 e chamar N002');
  await pagina.click('[data-acao="fecharModal"]');
  assert.equal(await situacao('N001'), 'chamada', 'Voltar não finaliza');
});

test('Configurações: alteração não salva avisa no rodapé e ao trocar de tela; reduzir o prazo da LGPD pede confirmação', async () => {
  const { pagina, servidor } = painel;
  await painel.irPara('Configurações');
  await pagina.fill('#form-config [name=nome_clinica]', 'Clínica Mudada');
  await pagina.waitForSelector('#config-pendente:not([hidden])');
  await pagina.click('#menu button[aria-label="Atendimento"]');
  await pagina.waitForSelector('#modal-titulo:text-is("Sair sem salvar?")');
  await pagina.click('[data-acao="fecharModal"]');
  assert.equal(await pagina.inputValue('#form-config [name=nome_clinica]'), 'Clínica Mudada', 'continua na tela, com o que foi digitado');

  await pagina.evaluate(() => {
    const prazo = /** @type {HTMLSelectElement} */ (document.querySelector('#form-config [name=retencao_dias]'));
    prazo.value = '90';
    prazo.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await pagina.click('#form-config button[type=submit]');
  await pagina.waitForSelector('#modal-titulo:text-is("Reduzir o prazo de retenção?")');
  await pagina.click('[data-acao="fecharModal"]');
  assert.equal((await servidor.pedir('GET', '/api/admin/config', { token })).corpo.retencao_dias, '365', 'não salvou');
  await pagina.click('#form-config button[type=submit]');
  await pagina.click('#modal-ok');
  await painel.esperarAviso('Configurações salvas');
  assert.equal((await servidor.pedir('GET', '/api/admin/config', { token })).corpo.retencao_dias, '90');
  assert.equal(await pagina.isHidden('#config-pendente'), true);
  await painel.irPara('Atendimento');
  assert.deepEqual(painel.errosDaPagina, []);
});
