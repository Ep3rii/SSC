const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');

/** Menor PNG válido (1×1 px). */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
/** Outro PNG válido (2×1 px), para o logo próprio da TV. */
const PNG_DA_TV = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAADklEQVR4nGP4z8AAQv8BD/kD/YURmXYAAAAASUVORK5CYII=', 'base64');

const servidor = new ServidorDeTeste(4181);
let token = '';
const pedir = (metodo, caminho, corpo, comToken = token) => servidor.pedir(metodo, caminho, { token: comToken, corpo });
const PERFIS = '/api/admin/aparencia/perfis';

/** @param {Buffer} conteudo @param {string} [tela] */
const enviarLogo = (conteudo, tela = '') => fetch(`${servidor.base}/api/admin/aparencia/logo${tela ? `?tela=${tela}` : ''}`, {
  method: 'POST', headers: { 'Content-Type': 'image/png', Authorization: `Bearer ${token}` }, body: conteudo,
});
const publica = async () => (await servidor.pedir('GET', '/api/config')).corpo;
const baixar = async (endereco) => Buffer.from(await (await fetch(servidor.base + endereco)).arrayBuffer());

before(async () => {
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
});
after(() => servidor.parar());

test('sem perfis, nenhum está ativo', async () => {
  const { status, corpo } = await pedir('GET', PERFIS);
  assert.equal(status, 200);
  assert.deepEqual(corpo, { perfis: [], ativo: null, alterado: false });
});

test('guarda a aparência atual como perfil (nome, cores, modos e logos) e ele fica ativo', async () => {
  await pedir('PUT', '/api/admin/config', {
    nome_clinica: 'Clínica Dia', nome_tv: 'Recepção', nomes_ocultos: 'impressao', paleta: 'vinho', tv_tema: 'claro', totem_tema: 'escuro',
  });
  await enviarLogo(PNG);
  await enviarLogo(PNG_DA_TV, 'tv');
  const criado = await pedir('POST', PERFIS, { nome: 'Dia' });
  assert.equal(criado.status, 201, JSON.stringify(criado.corpo));
  const { perfis, ativo, alterado } = (await pedir('GET', PERFIS)).corpo;
  assert.equal(perfis.length, 1);
  assert.equal(ativo, perfis[0].id);
  assert.equal(alterado, false);
  const [dia] = perfis;
  assert.equal(dia.nome, 'Dia');
  assert.equal(dia.nome_clinica, 'Clínica Dia');
  assert.deepEqual(dia.cores, ['#4A0B1F', '#B0264F', '#8C5A0F']);
  assert.deepEqual(dia.modos, { tv: 'claro', totem: 'escuro' });
  assert.deepEqual(await baixar(dia.logo), PNG, 'a prévia do perfil mostra o logo geral guardado nele');
});

test('mudar a aparência marca o perfil ativo como alterado; aplicar outro perfil volta tudo, logos inclusive', async () => {
  const dia = (await pedir('GET', PERFIS)).corpo.perfis[0];
  await pedir('PUT', '/api/admin/config', { nome_clinica: 'Clínica Noite', nome_tv: '', nomes_ocultos: '', paleta: 'grafite', tv_tema: 'escuro' });
  await pedir('DELETE', '/api/admin/aparencia/logo?tela=tv');
  await pedir('DELETE', '/api/admin/aparencia/logo');
  assert.equal((await pedir('GET', PERFIS)).corpo.alterado, true);
  assert.equal((await pedir('POST', PERFIS, { nome: 'Noite' })).status, 201);

  const aplicado = await pedir('POST', `${PERFIS}/${dia.id}/aplicar`);
  assert.equal(aplicado.status, 200, JSON.stringify(aplicado.corpo));
  const config = await publica();
  assert.equal(config.nome_clinica, 'Clínica Dia');
  assert.equal(config.nomes.tv, 'Recepção');
  assert.equal(config.nomes.impressao, '');
  assert.equal(config.tv_tema, 'claro');
  assert.equal(config.totem_tema, 'escuro');
  assert.deepEqual(await baixar(config.logo_da_clinica), PNG);
  assert.deepEqual(await baixar(config.logos.tv), PNG_DA_TV);
  assert.match(await (await fetch(`${servidor.base}/aparencia.css`)).text(), /--marinho:\s*#4A0B1F/i);
  const situacao = (await pedir('GET', PERFIS)).corpo;
  assert.equal(situacao.ativo, dia.id);
  assert.equal(situacao.alterado, false);
});

test('aplicar um perfil sem logos remove os logos atuais', async () => {
  const noite = (await pedir('GET', PERFIS)).corpo.perfis.find(({ nome }) => nome === 'Noite');
  assert.equal(noite.logo, null);
  await pedir('POST', `${PERFIS}/${noite.id}/aplicar`);
  const config = await publica();
  assert.equal(config.logo_da_clinica, null);
  assert.equal(config.logos.tv, null);
  assert.equal(config.nome_clinica, 'Clínica Noite');
});

test('atualizar regrava o perfil com a aparência atual; renomear só troca o nome', async () => {
  const noite = (await pedir('GET', PERFIS)).corpo.perfis.find(({ nome }) => nome === 'Noite');
  await pedir('PUT', '/api/admin/config', { paleta: 'oceano' });
  assert.equal((await pedir('GET', PERFIS)).corpo.alterado, true);
  assert.equal((await pedir('POST', `${PERFIS}/${noite.id}/atualizar`)).status, 200);
  let situacao = (await pedir('GET', PERFIS)).corpo;
  assert.equal(situacao.alterado, false);
  assert.deepEqual(situacao.perfis.find(({ id }) => id === noite.id).cores, ['#0B3A44', '#0E7C86', '#2456A6']);
  assert.equal((await pedir('PUT', `${PERFIS}/${noite.id}`, { nome: 'Plantão noturno' })).status, 200);
  situacao = (await pedir('GET', PERFIS)).corpo;
  assert.equal(situacao.perfis.find(({ id }) => id === noite.id).nome, 'Plantão noturno');
  assert.equal(situacao.alterado, false);
});

test('recusa nome vazio, longo demais ou repetido', async () => {
  for (const nome of ['', '   ', 'x'.repeat(41), 'dia']) {
    const resposta = await pedir('POST', PERFIS, { nome });
    assert.equal(resposta.status, 400, nome);
    assert.ok(resposta.corpo.erro, nome);
  }
});

test('excluir o perfil ativo deixa nenhum ativo; a aparência atual continua', async () => {
  const { perfis, ativo } = (await pedir('GET', PERFIS)).corpo;
  assert.equal((await pedir('DELETE', `${PERFIS}/${ativo}`)).status, 200);
  const depois = (await pedir('GET', PERFIS)).corpo;
  assert.equal(depois.perfis.length, perfis.length - 1);
  assert.equal(depois.ativo, null);
  assert.equal((await publica()).nome_clinica, 'Clínica Noite');
  assert.equal((await pedir('POST', `${PERFIS}/${ativo}/aplicar`)).status, 404);
});

test('cada ação fica na auditoria; só o administrador mexe nos perfis', async () => {
  const { itens } = (await pedir('GET', '/api/admin/auditoria?acao=perfil_de_aparencia')).corpo;
  const registros = itens.map(({ detalhe }) => detalhe).join('\n');
  for (const trecho of ['"Dia" criado', '"Dia" aplicado', '"Noite" atualizado', 'renomeado para "Plantão noturno"', 'excluído']) {
    assert.ok(registros.includes(trecho), trecho);
  }
  const tokenDoGerente = await servidor.criarUsuarioPronto(token, { nome: 'Gil', usuario: 'gil', perfil: 'gerente' });
  assert.equal((await pedir('GET', PERFIS, undefined, tokenDoGerente)).status, 403);
  assert.equal((await pedir('POST', PERFIS, { nome: 'Outro' }, tokenDoGerente)).status, 403);
});

test('o logo guardado num perfil só é servido pelo endereço do próprio perfil, sem caminho livre', async () => {
  assert.equal((await fetch(`${servidor.base}/marca/perfis/..%2Fssc.db`)).status, 404);
  assert.equal((await fetch(`${servidor.base}/marca/perfis/abc`)).status, 404);
});
