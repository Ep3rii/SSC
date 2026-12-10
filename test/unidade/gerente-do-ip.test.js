const assert = require('node:assert/strict');
const { test } = require('node:test');
const { GerenteDoIp } = require('../../server/rede/gerente-do-ip');
const { lerRespostaDoScript } = require('../../server/rede/script-de-rede-do-windows');

const REDE_COM_DHCP = { nome: 'Ethernet', ip: '192.168.0.10', gateway: '192.168.0.1', dhcp: true, virtual: false, semFio: false };

/** Script de rede falso: responde na hora e lembra o que foi pedido. */
function scriptFalso({ rede = REDE_COM_DHCP, codigo = 0 } = {}) {
  const pedidos = [];
  let fixadoPeloSsc = false;
  return {
    pedidos,
    estado: { existe: () => fixadoPeloSsc },
    script: {
      ler: async () => ({ rede: fixadoPeloSsc ? { ...rede, dhcp: false } : rede, erro: null }),
      fixar: async (ip) => { pedidos.push(['fixar', ip]); fixadoPeloSsc = codigo === 0; return { codigo, mensagem: 'O IP foi fixado.' }; },
      voltarAoAutomatico: async () => { pedidos.push(['automatico']); fixadoPeloSsc = false; return { codigo, mensagem: 'Voltou ao automático.' }; },
    },
  };
}

/** @param {ReturnType<typeof scriptFalso>} falso */
function criarGerente(falso) {
  const auditados = [];
  const gerente = new GerenteDoIp({
    script: falso.script, estadoFixado: falso.estado, descobrirIp: async () => null,
    relogio: () => new Date('2026-12-09T12:00:00Z'),
    logger: { info() {}, erro() {} },
    auditoria: { registrar: (evento) => auditados.push(evento) },
    notificador: { redeAlterada() {} },
  });
  return { gerente, auditados };
}

const AUTOR = { id: 1, usuario: 'admin', nome: 'Administrador', perfil: 'admin' };

test('resposta do script: lê a rede do arquivo INI que ele grava, em UTF-16', () => {
  const texto = '﻿[Rede]\r\nNome=Ethernet 2\r\nIp=192.168.18.2\r\nGateway=192.168.18.1\r\nDhcp=1\r\nVirtual=0\r\nSemFio=0\r\n';
  assert.deepEqual(lerRespostaDoScript(texto), {
    rede: { nome: 'Ethernet 2', ip: '192.168.18.2', gateway: '192.168.18.1', dhcp: true, virtual: false, semFio: false },
    erro: null,
  });
  assert.deepEqual(lerRespostaDoScript('[Rede]\r\n'), { rede: null, erro: null });
  assert.deepEqual(lerRespostaDoScript('[Rede]\r\nErro=Acesso negado\r\n'), { rede: null, erro: 'Acesso negado' });
});

test('sem script (Linux ou desenvolvimento): a seção só informa que não dá para fixar por aqui', async () => {
  const gerente = new GerenteDoIp({
    script: null, estadoFixado: { existe: () => false }, descobrirIp: async () => '10.0.0.7', relogio: () => new Date(),
    logger: { info() {}, erro() {} }, auditoria: { registrar() {} }, notificador: { redeAlterada() {} },
  });
  assert.deepEqual(await gerente.situacao(), {
    suportado: false, rede: null, fixadoPeloSsc: false, podeFixar: false, operacao: null, erro: null, ipDoServidor: '10.0.0.7',
  });
  await assert.rejects(gerente.iniciar('fixar', AUTOR), /não pode ser mudada por este painel/);
});

test('fixar: só com IP automático; roda em segundo plano e registra o resultado na auditoria', async () => {
  const falso = scriptFalso();
  const { gerente, auditados } = criarGerente(falso);
  const antes = await gerente.situacao();
  assert.equal(antes.podeFixar, true);
  assert.equal(antes.fixadoPeloSsc, false);
  const operacao = await gerente.iniciar('fixar', AUTOR);
  assert.equal(operacao.situacao, 'andamento');
  await assert.rejects(gerente.iniciar('fixar', AUTOR), /já está em andamento/);
  await gerente.aguardar();
  assert.deepEqual(falso.pedidos, [['fixar', '192.168.0.10']]);
  const depois = await gerente.situacao();
  assert.equal(depois.fixadoPeloSsc, true);
  assert.equal(depois.podeFixar, false);
  assert.equal(depois.operacao?.situacao, 'ok');
  assert.deepEqual(auditados.map(({ acao, autor }) => [acao, autor.usuario]), [['ip_fixado', 'admin']]);
});

test('voltar ao automático: só quando foi o SSC que fixou', async () => {
  const falso = scriptFalso();
  const { gerente, auditados } = criarGerente(falso);
  await assert.rejects(gerente.iniciar('automatico', AUTOR), /só volta ao automático o IP que o SSC fixou/);
  await gerente.iniciar('fixar', AUTOR);
  await gerente.aguardar();
  await gerente.iniciar('automatico', AUTOR);
  await gerente.aguardar();
  assert.equal((await gerente.situacao()).fixadoPeloSsc, false);
  assert.deepEqual(auditados.map(({ acao }) => acao), ['ip_fixado', 'ip_automatico']);
});

test('rede virtual, sem rede ou IP já fixo pela clínica: não oferece fixar', async () => {
  for (const rede of [{ ...REDE_COM_DHCP, virtual: true }, { ...REDE_COM_DHCP, dhcp: false }, null]) {
    const { gerente } = criarGerente(scriptFalso({ rede }));
    assert.equal((await gerente.situacao()).podeFixar, false, JSON.stringify(rede));
    await assert.rejects(gerente.iniciar('fixar', AUTOR), /não permite fixar/);
  }
});

test('o script desfez a mudança (a rede não voltou): o resultado e a auditoria dizem isso', async () => {
  const falso = scriptFalso({ codigo: 3 });
  const { gerente, auditados } = criarGerente(falso);
  await gerente.iniciar('fixar', AUTOR);
  await gerente.aguardar();
  const { operacao } = await gerente.situacao();
  assert.equal(operacao?.situacao, 'desfeito');
  assert.deepEqual(auditados.map(({ acao }) => acao), ['ip_fixar_falhou']);
});
