const assert = require('node:assert/strict');
const http = require('node:http');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');
const { SENHA_DO_ADMIN } = require('../apoio/servidor-de-teste');

// Um "GitHub" local com os instaladores da versão nova (edição AT) para Windows e Linux x64.
const PORTA_DO_GITHUB_FALSO = 4159;
const GITHUB_FALSO = `http://127.0.0.1:${PORTA_DO_GITHUB_FALSO}`;
const INSTALADOR = Buffer.from('instalador falso da 99.2.0');
const githubFalso = http.createServer((pedido, resposta) => {
  if (pedido.url?.startsWith('/download/')) {
    resposta.end(INSTALADOR);
    return;
  }
  resposta.setHeader('Content-Type', 'application/json');
  const nomes = ['SSC-Instalador-Windows-99.2.0-AT.exe', 'SSC-Linux-x64-99.2.0-AT.run'];
  resposta.end(JSON.stringify({
    tag_name: 'v99.2.0', html_url: 'https://github.com/Ep3rii/SSC/releases/tag/v99.2.0', published_at: '2026-12-20T15:00:00Z', body: '## SSC 99.2.0',
    assets: nomes.map((name) => ({ name, browser_download_url: `${GITHUB_FALSO}/download/${name}`, size: INSTALADOR.length })),
  }));
});
// a instalação é simulada: o servidor baixa e confere de verdade, mas não roda o instalador
const tela = new PainelNoNavegador(4343, { variaveis: { SSC_URL_DE_ATUALIZACAO: `${GITHUB_FALSO}/releases/latest`, SSC_ATUALIZACAO_SIMULADA: '1' } });

before(async () => {
  await new Promise((pronto) => { githubFalso.listen(PORTA_DO_GITHUB_FALSO, '127.0.0.1', pronto); });
  await tela.iniciar();
  const token = await tela.servidor.entrarComoAdmin();
  await tela.servidor.pedir('POST', '/api/admin/atualizacao/verificar', { token });
  await tela.entrarComoAdmin();
});
after(async () => {
  await tela.parar();
  await new Promise((pronto) => { githubFalso.close(pronto); });
});

test('edição AT: "Atualizar agora" na faixa pede a senha e instala (Windows) ou mostra o comando (Linux)', async () => {
  const { pagina } = tela;
  const rotulo = process.platform === 'win32' ? 'Atualizar agora' : 'Baixar no servidor';
  await pagina.click(`#faixa-atualizacao button:has-text("${rotulo}")`);
  await pagina.waitForSelector('#modal-titulo:has-text("Atualizar para o SSC 99.2.0")');
  await pagina.fill('#modal [name=senha]', SENHA_DO_ADMIN);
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
