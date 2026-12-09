const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const TELAS_DO_PAINEL = [
  'Atendimento', 'Agenda', 'Emitir senha', 'Senhas do dia', 'Relatórios', 'Profissionais',
  'Guichês e consultórios', 'Tipos de senha', 'Usuários', 'Configurações', 'Auditoria',
];
const painel = new PainelNoNavegador(4291);

/** @returns {Promise<number>} largura do conteúdo da página, em px */
const larguraDaPagina = () => painel.pagina.evaluate(() => document.documentElement.scrollWidth);

before(async () => {
  await painel.iniciar();
  await painel.entrarComoAdmin();
});
after(() => painel.parar());

test('nenhuma tela do painel fica mais larga que a tela em tablet (800 px) e celular (390 px)', async () => {
  const { pagina } = painel;
  for (const largura of [800, 390]) {
    await pagina.setViewportSize({ width: largura, height: 900 });
    for (const tela of TELAS_DO_PAINEL) {
      await pagina.click('#btn-menu');
      await pagina.locator(`#menu button[aria-label="${tela}"]`).click();
      await pagina.waitForSelector(`#conteudo h1:text-is("${tela}")`);
      assert.ok(await larguraDaPagina() <= largura, `${tela} em ${largura} px tem ${await larguraDaPagina()} px`);
    }
  }
  assert.deepEqual(painel.errosDaPagina, []);
});

test('páginas públicas no celular cabem na tela', async () => {
  await painel.pagina.setViewportSize({ width: 390, height: 844 });
  for (const caminho of ['/', '/certificado/', '/offline.html', '/totem/']) {
    await painel.abrirTela(caminho);
    await painel.pagina.waitForLoadState('networkidle');
    assert.ok(await larguraDaPagina() <= 390, `${caminho} tem ${await larguraDaPagina()} px`);
  }
});
