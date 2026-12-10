const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { ServidorDeTeste, SENHA_DO_ADMIN } = require('../apoio/servidor-de-teste');

// Rede simulada: o servidor faz tudo como no Windows instalado, sem mexer na rede do computador.
const servidor = new ServidorDeTeste(4161, { variaveis: { SSC_REDE_SIMULADA: '1' } });
const semRede = new ServidorDeTeste(4171);
let token = '';
const pedir = (metodo, caminho, corpo, comToken = token) => servidor.pedir(metodo, caminho, { token: comToken, corpo });

/** A mudança roda em segundo plano: espera ela terminar. @returns {Promise<any>} */
async function esperarMudanca() {
  for (let tentativa = 0; tentativa < 50; tentativa++) {
    const { corpo } = await pedir('GET', '/api/admin/rede/ip');
    if (corpo.operacao?.situacao !== 'andamento') return corpo;
    await new Promise((resolver) => { setTimeout(resolver, 100); });
  }
  throw new Error('A mudança de rede não terminou em 5 s.');
}

before(async () => {
  await Promise.all([servidor.iniciar(), semRede.iniciar()]);
  token = await servidor.entrarComoAdmin();
});
after(() => Promise.all([servidor.parar(), semRede.parar()]));

test('situação da rede: IP automático, e o painel pode oferecer "Manter sempre este IP"', async () => {
  const { status, corpo } = await pedir('GET', '/api/admin/rede/ip');
  assert.equal(status, 200);
  assert.equal(corpo.suportado, true);
  assert.equal(corpo.rede.ip, '192.168.0.50');
  assert.equal(corpo.rede.dhcp, true);
  assert.equal(corpo.podeFixar, true);
  assert.equal(corpo.fixadoPeloSsc, false);
});

test('só o administrador vê e muda a rede, e precisa confirmar a própria senha', async () => {
  const gerente = await servidor.criarUsuarioPronto(token, { nome: 'Gerente', usuario: 'gerente', perfil: 'gerente' });
  assert.equal((await pedir('GET', '/api/admin/rede/ip', undefined, gerente)).status, 403);
  assert.equal((await pedir('POST', '/api/admin/rede/ip', { acao: 'fixar', senha: 'Definitiva-Teste-27' }, gerente)).status, 403);
  const errada = await pedir('POST', '/api/admin/rede/ip', { acao: 'fixar', senha: 'errada' });
  assert.equal(errada.status, 403);
  assert.match(errada.corpo.erro, /senha/i);
  assert.equal((await pedir('POST', '/api/admin/rede/ip', { acao: 'formatar', senha: SENHA_DO_ADMIN })).status, 400);
});

test('fixar e depois voltar ao automático, com tudo registrado na auditoria', async () => {
  const inicio = await pedir('POST', '/api/admin/rede/ip', { acao: 'fixar', senha: SENHA_DO_ADMIN });
  assert.equal(inicio.status, 202);
  assert.equal(inicio.corpo.situacao, 'andamento');
  assert.equal((await pedir('POST', '/api/admin/rede/ip', { acao: 'fixar', senha: SENHA_DO_ADMIN })).status, 409);
  const fixado = await esperarMudanca();
  assert.equal(fixado.operacao.situacao, 'ok');
  assert.equal(fixado.fixadoPeloSsc, true);
  assert.equal(fixado.rede.dhcp, false);
  assert.equal(fixado.podeFixar, false);
  assert.equal((await pedir('POST', '/api/admin/rede/ip', { acao: 'automatico', senha: SENHA_DO_ADMIN })).status, 202);
  const automatico = await esperarMudanca();
  assert.equal(automatico.fixadoPeloSsc, false);
  assert.equal(automatico.rede.dhcp, true);
  const registros = JSON.stringify((await pedir('GET', '/api/admin/auditoria?categoria=configuracoes')).corpo);
  assert.match(registros, /ip_fixado/);
  assert.match(registros, /ip_automatico/);
});

test('fora do Windows instalado (Linux): a seção só informa, sem botões', async () => {
  const tokenSemRede = await semRede.entrarComoAdmin();
  const { corpo } = await semRede.pedir('GET', '/api/admin/rede/ip', { token: tokenSemRede });
  assert.equal(corpo.suportado, false);
  assert.equal(corpo.podeFixar, false);
  const pedido = await semRede.pedir('POST', '/api/admin/rede/ip', { token: tokenSemRede, corpo: { acao: 'fixar', senha: SENHA_DO_ADMIN } });
  assert.equal(pedido.status, 400);
  assert.match(pedido.corpo.erro, /roteador/);
});
