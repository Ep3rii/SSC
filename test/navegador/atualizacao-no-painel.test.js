const assert = require('node:assert/strict');
const http = require('node:http');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');

// Um "GitHub" local: o teste nunca sai para a internet.
const PORTA_DO_GITHUB_FALSO = 4157;
const githubFalso = http.createServer((pedido, resposta) => {
  resposta.setHeader('Content-Type', 'application/json');
  resposta.end(JSON.stringify({
    tag_name: 'v99.1.0', html_url: 'https://github.com/Ep3rii/SSC/releases/tag/v99.1.0', published_at: '2026-12-20T15:00:00Z',
    body: '## SSC 99.1.0\n- **Novo:** relatório <b>melhor</b>', assets: [],
  }));
});
const tela = new PainelNoNavegador(4341, { variaveis: { SSC_URL_DE_ATUALIZACAO: `http://127.0.0.1:${PORTA_DO_GITHUB_FALSO}/releases/latest` } });

before(async () => {
  await new Promise((pronto) => { githubFalso.listen(PORTA_DO_GITHUB_FALSO, '127.0.0.1', pronto); });
  await tela.iniciar();
  // o servidor consulta 30 s depois de subir; o teste pede a consulta na hora
  const token = await tela.servidor.entrarComoAdmin();
  await tela.servidor.pedir('POST', '/api/admin/atualizacao/verificar', { token });
  await tela.entrarComoAdmin();
});
after(async () => {
  await tela.parar();
  await new Promise((pronto) => { githubFalso.close(pronto); });
});

test('o administrador vê a faixa da versão nova, as novidades (sem HTML de fora) e o link da versão', async () => {
  const { pagina } = tela;
  const faixa = pagina.locator('#faixa-atualizacao');
  await faixa.locator('text=SSC 99.1.0 disponível').waitFor();
  assert.equal(await faixa.locator('a[target="_blank"][rel="noopener noreferrer"]').count(), 1);
  await faixa.locator('button:has-text("Ver novidades")').click();
  const novidades = pagina.locator('.novidades-da-versao');
  await novidades.waitFor();
  assert.match(await novidades.innerHTML(), /<strong>Novo:<\/strong> relatório &lt;b&gt;melhor&lt;\/b&gt;/);
  await pagina.click('#modal-ok');
});

test('"Agora não" esconde a faixa, e a seção Atualizações continua mostrando a versão nova', async () => {
  const { pagina } = tela;
  await pagina.click('#faixa-atualizacao button:has-text("Agora não")');
  await pagina.waitForSelector('#faixa-atualizacao', { state: 'hidden' });
  await tela.irPara('Configurações');
  const secao = pagina.locator('#secao-atualizacoes');
  await secao.locator('text=Versão 99.1.0 disponível').waitFor();
  assert.ok(await secao.locator('#verificar-atualizacoes').isChecked());
  assert.equal(await pagina.isVisible('#faixa-atualizacao'), false);
  assert.deepEqual(tela.errosDaPagina, []);
});
