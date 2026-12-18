const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

const PROGRAMA = { id: '6f1c2b1e-3333-4a5b-9c3d-000000000003', segredo: 'd'.repeat(64) };
const cabecalhos = { Authorization: `Programa ${PROGRAMA.id}:${PROGRAMA.segredo}` };

/** @type {PainelNoNavegador} */
let tela;

before(async () => {
  tela = new PainelNoNavegador(4347);
  await tela.iniciar();
  await tela.entrarComoAdmin();
  // o programa do computador do totem se apresenta, como faria ao ser instalado
  await tela.servidor.pedir('POST', '/api/programa-de-impressao/conectar', {
    cabecalhos,
    corpo: { computador: 'TOTEM-ENTRADA', sistema: 'windows', versao: '2.30.0',
      impressoras: [{ nome: 'ZDesigner TLP 2844', padrao: true, situacao: 'pronta' }, { nome: 'HP DeskJet', padrao: false, situacao: 'desligada' }] },
  });
  await tela.irPara('Configurações');
});
after(() => tela.parar());

test('computador novo aparece aguardando aprovação; aprovar já pede a impressora e o papel', async () => {
  const { pagina } = tela;
  const computador = pagina.locator('.computadores-do-totem li:has-text("TOTEM-ENTRADA")');
  await computador.locator('text=Aguardando aprovação').waitFor();
  await computador.locator('[data-computador="aprovar"]').click();
  assert.equal(await pagina.inputValue('#modal-corpo [name=impressora_local]'), 'ZDesigner TLP 2844', 'a padrão do computador já vem escolhida');
  assert.match(await pagina.textContent('#modal-corpo') ?? '', /HP DeskJet \(desligada\)/);
  await pagina.selectOption('#modal-corpo [name=largura]', '58');
  assert.equal(await pagina.inputValue('#modal-corpo [name=linguagem]'), 'automatico');
  await pagina.selectOption('#modal-corpo [name=linguagem]', 'epl');
  await pagina.click('#modal-ok');
  await tela.esperarAviso('Impressora salva');
  await pagina.locator('#secao-impressoras td:has-text("TOTEM-ENTRADA")').waitFor();
  assert.match(await pagina.textContent('#secao-impressoras td:has-text("TOTEM-ENTRADA")') ?? '', /ZDesigner TLP 2844.*58 mm.*EPL/s);
  assert.equal(await computador.locator('text=Aguardando aprovação').count(), 0);
  assert.deepEqual(tela.errosDaPagina, []);
});

test('excluir o computador tira também a impressora dele', async () => {
  const { pagina } = tela;
  await pagina.locator('.computadores-do-totem li:has-text("TOTEM-ENTRADA") [data-computador="excluir"]').click();
  await pagina.click('#modal-ok');
  await tela.esperarAviso('Computador excluído');
  await pagina.locator('#secao-impressoras td:has-text("TOTEM-ENTRADA")').waitFor({ state: 'detached' });
  assert.equal(await pagina.locator('.computadores-do-totem li').count(), 0);
});

test('o tablet com o app SSC Totem aparece como Android, e a janela da impressora fala do tablet', async () => {
  const { pagina } = tela;
  const tablet = { id: '6f1c2b1e-4444-4a5b-9c3d-000000000004', segredo: 'e'.repeat(64) };
  await tela.servidor.pedir('POST', '/api/programa-de-impressao/conectar', {
    cabecalhos: { Authorization: `Programa ${tablet.id}:${tablet.segredo}` },
    corpo: { computador: 'Tablet da entrada', sistema: 'android', versao: '2.31.0', impressoras: [{ nome: 'Bluetooth · MPT-II (8F:3A)', padrao: true, situacao: 'pronta' }] },
  });
  await tela.irPara('Configurações');
  const item = pagina.locator('.computadores-do-totem li:has-text("Tablet da entrada")');
  await item.waitFor();
  assert.match(await item.textContent() ?? '', /Android · 1 impressora · app 2\.31\.0/);
  await item.locator('[data-computador="aprovar"]').click();
  await pagina.locator('#modal-titulo:has-text("Impressora do tablet do totem")').waitFor();
  assert.match(await pagina.textContent('#modal-corpo') ?? '', /Tablet .*Tablet da entrada.*linguagem/s);
  assert.equal(await pagina.locator('#modal-corpo [name=linguagem]').count(), 0, 'no tablet a linguagem é escolhida no app');
  await pagina.click('#modal-form [data-acao="fecharModal"]');
  assert.deepEqual(tela.errosDaPagina, []);
});

test('ao abrir as Configurações, o painel desenha o logo da senha impressa em pontos e manda ao servidor', async () => {
  const token = await tela.servidor.entrarComoAdmin();
  /** @returns {Promise<{ pronto: boolean }>} */
  const situacao = async () => (await tela.servidor.pedir('GET', '/api/admin/aparencia/logo-impresso', { token })).corpo;
  for (let tentativa = 0; tentativa < 50 && !(await situacao()).pronto; tentativa += 1) await new Promise((pronto) => { setTimeout(pronto, 100); });
  assert.equal((await situacao()).pronto, true);
  assert.deepEqual(tela.errosDaPagina, []);
});
