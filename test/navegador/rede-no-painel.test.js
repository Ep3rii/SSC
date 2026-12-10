const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');
const { SENHA_DO_ADMIN } = require('../apoio/servidor-de-teste');

// Rede simulada: os botões mudam o estado como no Windows instalado, sem tocar na rede do computador.
const tela = new PainelNoNavegador(4311, { variaveis: { SSC_REDE_SIMULADA: '1' } });

before(async () => {
  await tela.iniciar();
  await tela.entrarComoAdmin();
  await tela.irPara('Configurações');
});
after(() => tela.parar());

test('Configurações › Rede mostra a conexão, o IP e oferece mantê-lo fixo', async () => {
  const { pagina } = tela;
  const secao = pagina.locator('#secao-rede');
  await secao.locator('text=192.168.0.50').waitFor();
  assert.match(await secao.textContent() ?? '', /Ethernet \(simulada\)/);
  assert.match(await secao.textContent() ?? '', /automático/i);
  assert.ok(await secao.locator('button:has-text("Manter sempre este IP")').isVisible());
  assert.equal(await secao.locator('button:has-text("Voltar ao IP automático")').count(), 0);
});

test('senha errada não muda nada; com a senha certa, o IP fica fixo e o botão de voltar aparece', async () => {
  const { pagina } = tela;
  const secao = pagina.locator('#secao-rede');
  await secao.locator('button:has-text("Manter sempre este IP")').click();
  await pagina.fill('#modal-form [name=senha]', 'senha-errada');
  await pagina.click('.modal button:has-text("Manter este IP")');
  await pagina.waitForSelector('.aviso.erro:has-text("Senha incorreta")');
  assert.ok(await pagina.isVisible('#modal-form'), 'a janela continua aberta para tentar de novo');
  await pagina.fill('#modal-form [name=senha]', SENHA_DO_ADMIN);
  await pagina.click('.modal button:has-text("Manter este IP")');
  await secao.locator('text=Aplicando').waitFor();
  await secao.locator('button:has-text("Voltar ao IP automático")').waitFor({ timeout: 10_000 });
  assert.match(await secao.textContent() ?? '', /fixo/i);
  assert.equal(await secao.locator('button:has-text("Manter sempre este IP")').count(), 0);
});

test('voltar ao IP automático avisa que o endereço pode mudar e desfaz o que o SSC fixou', async () => {
  const { pagina } = tela;
  const secao = pagina.locator('#secao-rede');
  await secao.locator('button:has-text("Voltar ao IP automático")').click();
  assert.match(await pagina.textContent('.modal') ?? '', /TV.*totem|endereço pode mudar/s);
  await pagina.fill('#modal-form [name=senha]', SENHA_DO_ADMIN);
  await pagina.click('.modal button:has-text("Voltar ao automático")');
  await secao.locator('button:has-text("Manter sempre este IP")').waitFor({ timeout: 10_000 });
  assert.deepEqual(tela.errosDaPagina, []);
});
