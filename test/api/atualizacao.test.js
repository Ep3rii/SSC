const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { criarGithubFalso } = require('../apoio/github-falso');
const { ServidorDeTeste, SENHA_DO_ADMIN } = require('../apoio/servidor-de-teste');

// Um "GitHub" local: o teste nunca sai para a internet. Serve a versão, os instaladores e o manifesto assinado.
const github = criarGithubFalso({ porta: 4155, versao: '99.0.0', instalador: Buffer.from('instalador falso da 99.0.0') });
const variaveis = { SSC_URL_DE_ATUALIZACAO: `${github.endereco}/releases/latest`, SSC_CHAVE_PUBLICA_DAS_VERSOES: github.chavePublica };
const servidor = new ServidorDeTeste(4125, { variaveis: { ...variaveis, SSC_ATUALIZACAO_SIMULADA: '1' } });
/** A edição manual: mesmo "GitHub", mas nunca consulta. */
const manual = new ServidorDeTeste(4127, { variaveis: { ...variaveis, SSC_EDICAO: 'MN' } });
let token = '';
const pedir = (metodo, caminho, corpo, comToken = token) => servidor.pedir(metodo, caminho, { token: comToken, corpo });

before(async () => {
  await github.iniciar();
  await servidor.iniciar();
  await manual.iniciar();
  token = await servidor.entrarComoAdmin();
});
after(async () => {
  await servidor.parar();
  await manual.parar();
  await github.parar();
});

test('verificar agora: avisa a versão nova, com as novidades e o instalador deste sistema', async () => {
  const { status, corpo } = await pedir('POST', '/api/admin/atualizacao/verificar');
  assert.equal(status, 200);
  assert.equal(corpo.disponivel.versao, '99.0.0');
  assert.match(corpo.disponivel.novidades, /Novidades/);
  assert.equal(corpo.edicao, 'AT');
  assert.match(corpo.disponivel.instalador.nome, /^SSC-(Instalador-Windows|Linux-x64)-99\.0\.0-AT\.(exe|run)$/);
  assert.equal((await pedir('GET', '/api/admin/atualizacao')).corpo.disponivel.versao, '99.0.0');
});

test('"Agora não" esconde a versão; só o administrador vê e usa o aviso', async () => {
  assert.equal((await pedir('POST', '/api/admin/atualizacao/dispensar', { versao: '99.0.0' })).status, 200);
  assert.equal((await pedir('GET', '/api/admin/atualizacao')).corpo.dispensada, '99.0.0');
  assert.equal((await pedir('POST', '/api/admin/atualizacao/dispensar', { versao: '<script>' })).status, 400);
  const gerente = await servidor.criarUsuarioPronto(token, { nome: 'Gerente', usuario: 'gerente', perfil: 'gerente' });
  assert.equal((await pedir('GET', '/api/admin/atualizacao', undefined, gerente)).status, 403);
});

test('consulta desligada em Configurações: não consulta e diz que está desligada', async () => {
  await pedir('PUT', '/api/admin/config', { verificar_atualizacoes: '0' });
  github.estado.versao = '100.0.0';
  const { corpo } = await pedir('POST', '/api/admin/atualizacao/verificar');
  assert.equal(corpo.ligado, false);
  assert.equal(corpo.disponivel.versao, '99.0.0', 'ficou o resultado da última consulta');
  assert.equal((await pedir('PUT', '/api/admin/config', { verificar_atualizacoes: 'talvez' })).status, 400);
  await pedir('PUT', '/api/admin/config', { verificar_atualizacoes: '1' });
});

test('versão publicada sem a assinatura do SSC: "Atualizar agora" recusa e não instala', async () => {
  github.estado.assinada = false;
  github.estado.versao = '101.0.0';
  await pedir('POST', '/api/admin/atualizacao/verificar');
  assert.equal((await pedir('POST', '/api/admin/atualizacao/instalar', { senha: SENHA_DO_ADMIN })).status, 202);
  let situacao = (await pedir('GET', '/api/admin/atualizacao')).corpo;
  for (let tentativa = 0; tentativa < 50 && situacao.instalacao.etapa === 'baixando'; tentativa += 1) {
    await new Promise((pronto) => { setTimeout(pronto, 100); });
    situacao = (await pedir('GET', '/api/admin/atualizacao')).corpo;
  }
  assert.equal(situacao.instalacao.etapa, 'erro');
  assert.match(situacao.instalacao.erro, /não traz a assinatura do SSC/);
  github.estado.assinada = true;
});

test('Termos novos: o painel recebe o texto conferido com a assinatura, e atualizar sem aceitá-los é recusado', async () => {
  await pedir('POST', '/api/admin/atualizacao/verificar');
  const { status, corpo } = await pedir('GET', '/api/admin/atualizacao/termos');
  assert.equal(status, 200);
  assert.deepEqual([corpo.versao, corpo.aceitaAqui, corpo.precisaAceitar], ['9.9', null, true]);
  assert.match(corpo.texto, /Texto dos termos de teste/);
  const semAceite = await pedir('POST', '/api/admin/atualizacao/instalar', { senha: SENHA_DO_ADMIN });
  assert.equal(semAceite.status, 409);
  assert.match(semAceite.corpo.erro, /aceite os Termos de Licença de Uso 9\.9/);
  const outraVersao = await pedir('POST', '/api/admin/atualizacao/instalar', { senha: SENHA_DO_ADMIN, termos_aceitos: '9.8' });
  assert.equal(outraVersao.status, 409, 'o aceite vale só para a versão dos Termos que foi mostrada');
  assert.equal(fs.existsSync(path.join(servidor.pasta, 'termos-aceitos.txt')), false, 'nada registrado sem o aceite');
});

test('Termos trocados no caminho (diferentes do manifesto assinado): o painel não os mostra, e não atualiza', async () => {
  // outra versão: os Termos conferidos ficam guardados por versão
  Object.assign(github.estado, { versao: '99.1.0', termosAdulterados: true });
  await pedir('POST', '/api/admin/atualizacao/verificar');
  const { status, corpo } = await pedir('GET', '/api/admin/atualizacao/termos');
  assert.equal(status, 502);
  assert.match(corpo.erro, /Termos/);
  assert.equal((await pedir('POST', '/api/admin/atualizacao/instalar', { senha: SENHA_DO_ADMIN, termos_aceitos: '9.9' })).status, 502);
  Object.assign(github.estado, { versao: '99.0.0', termosAdulterados: false });
});

test('"Atualizar agora": pede a senha, baixa a edição AT do endereço oficial, confere e instala (aqui, simulado)', async () => {
  await pedir('POST', '/api/admin/atualizacao/verificar');
  const errada = await pedir('POST', '/api/admin/atualizacao/instalar', { senha: 'errada', termos_aceitos: '9.9' });
  assert.equal(errada.status, 403);
  const { status, corpo } = await pedir('POST', '/api/admin/atualizacao/instalar', { senha: SENHA_DO_ADMIN, termos_aceitos: '9.9' });
  assert.equal(status, 202);
  assert.equal(corpo.instalacao.etapa, 'baixando');
  const registro = fs.readFileSync(path.join(servidor.pasta, 'termos-aceitos.txt'), 'utf8');
  assert.match(registro, /^Versão dos termos: 9\.9$/m);
  assert.match(registro, /^Por: admin$/m);
  assert.match(registro, /^Forma: no painel, ao pedir o Atualizar agora/m);
  assert.equal((await pedir('GET', '/api/admin/atualizacao/termos')).corpo.precisaAceitar, false, 'aceitos uma vez, não pedem de novo');
  let situacao = corpo;
  for (let tentativa = 0; tentativa < 50 && situacao.instalacao.etapa === 'baixando'; tentativa += 1) {
    await new Promise((pronto) => { setTimeout(pronto, 100); });
    situacao = (await pedir('GET', '/api/admin/atualizacao')).corpo;
  }
  const esperada = process.platform === 'win32' ? 'instalando' : 'pronta';
  assert.equal(situacao.instalacao.etapa, esperada, JSON.stringify(situacao.instalacao));
  if (process.platform !== 'win32') assert.match(situacao.instalacao.comando, /^sudo sh .+SSC-Linux-x64-[\d.]+-AT\.run$/);
  const backups = (await pedir('GET', '/api/admin/backups')).corpo;
  const lista = Array.isArray(backups) ? backups : backups.itens ?? backups.backups;
  assert.ok(lista.some((item) => item.tipo === 'atualizacao' && /antes-da-atualizacao\.db$/.test(item.nome)), 'o banco guardado antes de instalar');
  const auditoria = (await pedir('GET', '/api/admin/auditoria?busca=atualiza')).corpo.itens.map(({ acao }) => acao);
  assert.ok((await pedir('GET', '/api/admin/auditoria?busca=Termos')).corpo.itens.some(({ acao }) => acao === 'termos_aceitos'));
  assert.ok(auditoria.includes('atualizacao_iniciada') && auditoria.includes('atualizacao_senha_incorreta'), auditoria.join(', '));
});

test('edição MN: não consulta, diz que é manual e recusa "Atualizar agora"', async () => {
  const tokenManual = await manual.entrarComoAdmin();
  const { corpo } = await manual.pedir('POST', '/api/admin/atualizacao/verificar', { token: tokenManual });
  assert.deepEqual([corpo.edicao, corpo.ligado, corpo.disponivel], ['MN', false, null]);
  const recusa = await manual.pedir('POST', '/api/admin/atualizacao/instalar', { token: tokenManual, corpo: { senha: SENHA_DO_ADMIN } });
  assert.equal(recusa.status, 409);
  assert.equal((await manual.pedir('GET', '/api/sobre', { token: tokenManual })).corpo.edicao, 'MN');
});
