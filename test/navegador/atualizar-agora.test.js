const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');
const { criarGithubFalso } = require('../apoio/github-falso');
const { SENHA_DO_ADMIN } = require('../apoio/servidor-de-teste');

// Um "GitHub" local com os instaladores da versão nova e o manifesto assinado. A instalação é simulada: o servidor
// baixa e confere de verdade, mas não roda o instalador.
const github = criarGithubFalso({ porta: 4159, versao: '99.2.0', instalador: Buffer.from('instalador falso da 99.2.0') });
const tela = new PainelNoNavegador(4343, { variaveis: {
  SSC_URL_DE_ATUALIZACAO: `${github.endereco}/releases/latest`, SSC_CHAVE_PUBLICA_DAS_VERSOES: github.chavePublica, SSC_ATUALIZACAO_SIMULADA: '1',
} });

before(async () => {
  await github.iniciar();
  await tela.iniciar();
  const token = await tela.servidor.entrarComoAdmin();
  await tela.servidor.pedir('POST', '/api/admin/atualizacao/verificar', { token });
  await tela.entrarComoAdmin();
});
after(async () => {
  await tela.parar();
  await github.parar();
});

test('edição AT: "Atualizar agora" na faixa mostra os Termos novos, pede o aceite e a senha e instala (Windows) ou mostra o comando (Linux)', async () => {
  const { pagina } = tela;
  const rotulo = process.platform === 'win32' ? 'Atualizar agora' : 'Baixar no servidor';
  await pagina.click(`#faixa-atualizacao button:has-text("${rotulo}")`);
  await pagina.waitForSelector('#modal-titulo:has-text("Atualizar para o SSC 99.2.0")');
  // os Termos mudaram (nenhum aceite nesta instalação): o texto aparece, e sem marcar o aceite a janela não segue
  assert.match(await pagina.textContent('#modal .termos-da-versao') ?? '', /Texto dos termos de teste/);
  await pagina.fill('#modal [name=senha]', SENHA_DO_ADMIN);
  await pagina.click('#modal-ok');
  assert.equal(await pagina.isVisible('#modal-titulo:has-text("Atualizar para o SSC 99.2.0")'), true, 'continua aberta sem o aceite');
  await pagina.check('#modal [name=aceito_os_termos]');
  await pagina.click('#modal-ok');
  if (process.platform === 'win32') {
    await pagina.waitForSelector('#cortina-de-atualizacao:has-text("Instalando a versão nova")');
  } else {
    await pagina.waitForSelector('.comando-de-atualizacao:has-text("sudo sh")');
  }
  assert.deepEqual(tela.errosDaPagina, []);
});

test('o "Sobre o SSC" e a seção Atualizações mostram a edição AT', async () => {
  const { pagina } = tela;
  await pagina.evaluate(() => document.getElementById('cortina-de-atualizacao')?.remove());
  await pagina.keyboard.press('Escape');
  await tela.irPara('Configurações');
  await pagina.locator('#secao-atualizacoes').locator('text=99.2.0').first().waitFor();
  assert.match(await pagina.textContent('#secao-atualizacoes') ?? '', /Versão em uso: \d+\.\d+\.\d+ AT/);
  await pagina.locator('[data-acao="sobre"]').dispatchEvent('click');
  await pagina.waitForSelector('#modal:has-text("Edição AT: com atualização pelo painel")');
  assert.deepEqual(tela.errosDaPagina, []);
});
