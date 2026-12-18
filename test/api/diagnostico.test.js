const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { SENHA_DO_ADMIN, ServidorDeTeste } = require('../apoio/servidor-de-teste');

/** @type {ServidorDeTeste} */
let servidor;
let token = '';

before(async () => {
  servidor = new ServidorDeTeste(4462);
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
});
after(() => servidor.parar());

test('o administrador baixa o diagnóstico: versões, rede, banco, backups, programas e o fim do log', async () => {
  const resposta = await servidor.pedir('GET', '/api/admin/diagnostico', { token });
  assert.equal(resposta.status, 200);
  assert.match(resposta.cabecalhos.get('content-disposition') ?? '', /attachment; filename="ssc-diagnostico-\d{12}\.json"/);
  const diagnostico = JSON.parse(resposta.texto);
  assert.equal(diagnostico.ssc.versao, require('../../package.json').version);
  assert.equal(diagnostico.rede.porta_https, servidor.portaHttps);
  assert.ok(diagnostico.rede.certificado_do_servidor.enderecos.includes('IP Address:127.0.0.1'));
  assert.equal(typeof diagnostico.banco.senhas, 'number');
  assert.ok(Array.isArray(diagnostico.backups.mais_recentes));
  assert.deepEqual(diagnostico.programas_de_impressao, []);
  assert.ok(diagnostico.registros.desta_execucao.some((linha) => linha.includes('"servidor_no_ar"')));
});

test('o diagnóstico não leva o token da sessão nem senhas, e fica na auditoria', async () => {
  const { texto } = await servidor.pedir('GET', '/api/admin/diagnostico', { token });
  assert.equal(texto.includes(token), false);
  assert.equal(texto.includes(SENHA_DO_ADMIN), false);
  assert.equal(/senha_?inicial|tlsProprio|chave/i.test(texto), false);
  const auditoria = (await servidor.pedir('GET', '/api/admin/auditoria?categoria=configuracoes', { token })).corpo.itens;
  assert.ok(auditoria.some(({ acao }) => acao === 'diagnostico_baixado'));
});

test('só o administrador: gerente e atendente não baixam', async () => {
  const gerente = await servidor.criarUsuarioPronto(token, { nome: 'Gerente', usuario: 'gerente.diag', perfil: 'gerente' });
  assert.equal((await servidor.pedir('GET', '/api/admin/diagnostico', { token: gerente })).status, 403);
  assert.equal((await servidor.pedir('GET', '/api/admin/diagnostico')).status, 401);
});
