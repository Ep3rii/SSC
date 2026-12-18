const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { PainelNoNavegador } = require('./apoio/painel-no-navegador');
const { SENHA_DO_ADMIN } = require('../apoio/servidor-de-teste');

const tela = new PainelNoNavegador(4321);

before(async () => {
  await tela.iniciar();
  await tela.entrarComoAdmin();
  await tela.irPara('Configurações');
});
after(() => tela.parar());

test('Configurações › Backups: fazer backup agora coloca a cópia na lista, com Baixar e Restaurar', async () => {
  const { pagina } = tela;
  const secao = pagina.locator('#secao-backups');
  await secao.locator('text=pasta').first().waitFor();
  await secao.locator('button:has-text("Fazer backup agora")').click();
  await tela.esperarAviso('Backup feito');
  const linha = secao.locator('tbody tr', { hasText: 'Manual' });
  await linha.waitFor();
  assert.ok(await linha.locator('button:has-text("Baixar")').isVisible());
  assert.ok(await linha.locator('button:has-text("Restaurar")').isVisible());
  const download = pagina.waitForEvent('download');
  await linha.locator('button:has-text("Baixar")').click();
  assert.match((await download).suggestedFilename(), /^ssc-.*-manual\.db$/);
});

test('restaurar pede a senha, explica o que acontece e volta à tela de login', async () => {
  const { pagina } = tela;
  await tela.servidor.pedir('POST', '/api/locais', { token: await tela.servidor.entrar('admin', SENHA_DO_ADMIN), corpo: { nome: 'Depois do backup', tipo: 'guiche' } });
  const linha = pagina.locator('#secao-backups tbody tr', { hasText: 'Manual' }).first();
  await linha.locator('button:has-text("Restaurar")').click();
  const texto = await pagina.textContent('#modal-form') ?? '';
  assert.match(texto, /depois/i);
  assert.match(texto, /Antes da restauração/);
  await pagina.fill('#modal-form [name=senha]', SENHA_DO_ADMIN);
  await pagina.click('#modal-ok');
  await pagina.waitForSelector('#tela-login:not(.oculto)');
  await tela.esperarAviso('Backup restaurado');
  await tela.entrarComoAdmin();
  await tela.irPara('Guichês e consultórios');
  assert.equal(await pagina.locator('#conteudo', { hasText: 'Depois do backup' }).count(), 0);
  assert.deepEqual(tela.errosDaPagina, []);
});

test('cópia fora do servidor: escolher a pasta copia na hora; pen drive tirado mostra a faixa de aviso no topo', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { pagina } = tela;
  const pendrive = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-pendrive-painel-'));
  await tela.irPara('Configurações');
  await pagina.fill('#destino-do-backup', pendrive);
  await pagina.click('[data-backup="salvarDestino"]');
  await tela.esperarAviso('Cópia em dia');
  await pagina.waitForSelector('#secao-backups .situacao-da-copia:has-text("Última cópia")');
  assert.ok(await pagina.isVisible('#secao-backups .espaco-em-disco'));
  fs.rmSync(pendrive, { recursive: true, force: true });
  await pagina.click('[data-backup="copiarAgora"]');
  await tela.esperarAviso('A cópia não foi feita');
  await pagina.waitForSelector('#faixa-backup:not(.oculto):has-text("falhou")');
  await pagina.click('[data-backup="desligarCopia"]');
  await pagina.waitForSelector('#faixa-backup.oculto', { state: 'attached' });
  assert.deepEqual(tela.errosDaPagina, []);
});

test('coluna Origem: onde está e quem fez; o backup que só ficou na cópia é trazido para o servidor', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { pagina, servidor } = tela;
  const token = await servidor.entrarComoAdmin();
  const pendrive = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-pendrive-origem-painel-'));
  const situacao = (await servidor.pedir('PUT', '/api/admin/backups/destino', { token, corpo: { destino: pendrive } })).corpo;
  const { pasta, itens } = (await servidor.pedir('GET', '/api/admin/backups', { token })).corpo;
  fs.copyFileSync(path.join(pasta, itens.find(({ locais }) => locais.includes('servidor')).nome), path.join(pendrive, 'SSC-backups', 'ssc-2020-01-01.db'));
  assert.ok(situacao.destino);
  await tela.abrir('config');
  const origens = pagina.locator('#secao-backups td[data-rotulo="Origem"]');
  await origens.first().waitFor();
  const textos = await origens.allTextContents();
  assert.ok(textos.some((texto) => /Servidor e cópia\s*pelo sistema/.test(texto)), textos.join(' | '));
  assert.ok(textos.some((texto) => /por Administrador \(admin\)/.test(texto)), textos.join(' | '));
  assert.ok(textos.some((texto) => /Só na cópia/.test(texto)), textos.join(' | '));
  await pagina.click('[data-backup="trazer"][data-nome="ssc-2020-01-01.db"]');
  await tela.esperarAviso('Backup trazido para o servidor');
  await servidor.pedir('PUT', '/api/admin/backups/destino', { token, corpo: { destino: '' } });
  assert.deepEqual(tela.errosDaPagina, []);
});

test('cópia protegida com senha e "Enviar backup" de uma cópia cifrada, que pede a senha dela', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { pagina, servidor } = tela;
  const token = await servidor.entrarComoAdmin();
  const pendrive = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-pendrive-cifrado-painel-'));
  await servidor.pedir('PUT', '/api/admin/backups/destino', { token, corpo: { destino: pendrive } });
  await tela.abrir('config');
  await pagina.click('[data-backup="senhaDaCopia"]');
  await pagina.fill('#modal [name=senha_da_copia]', 'Cofre-da-Clinica-2026');
  await pagina.fill('#modal [name=repetida]', 'Cofre-da-Clinica-2026');
  await pagina.fill('#modal [name=senha]', SENHA_DO_ADMIN);
  await pagina.click('#modal-ok');
  await tela.esperarAviso('protegidas com senha');
  await pagina.waitForSelector('#secao-backups :text("Protegida com senha")');
  fs.rmSync(path.join(pendrive, 'SSC-backups'), { recursive: true, force: true });
  await servidor.pedir('POST', '/api/admin/backups/copiar', { token });
  const cifrada = fs.readdirSync(path.join(pendrive, 'SSC-backups')).find((nome) => nome.endsWith('.cifrado'));
  assert.ok(cifrada);
  await pagina.setInputFiles('#arquivo-de-backup', path.join(pendrive, 'SSC-backups', cifrada));
  await pagina.fill('#modal [name=senha_da_copia]', 'Cofre-da-Clinica-2026');
  await pagina.click('#modal-ok');
  await tela.esperarAviso('Backup recebido e conferido');
  await servidor.pedir('PUT', '/api/admin/backups/copia/senha', { token, corpo: { senha_da_copia: '', senha: SENHA_DO_ADMIN } });
  await servidor.pedir('PUT', '/api/admin/backups/destino', { token, corpo: { destino: '' } });
  fs.rmSync(pendrive, { recursive: true, force: true });
  assert.deepEqual(tela.errosDaPagina, []);
});
