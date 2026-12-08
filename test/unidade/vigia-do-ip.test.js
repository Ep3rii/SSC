const assert = require('node:assert/strict');
const { test } = require('node:test');
const { VigiaDoIp } = require('../../server/rede/vigia-do-ip');

function criarVigia(ipInicial, interfaceDeRede = 'Ethernet') {
  const rede = { ip: ipInicial, interfaceDeRede };
  const valores = new Map();
  const configuracoes = { lerValor: (chave) => valores.get(chave) ?? null, salvarValor: (chave, valor) => valores.set(chave, valor) };
  const vigia = new VigiaDoIp({
    configuracoes, listarIps: () => (rede.ip ? [{ ...rede }] : []), descobrirIpDaRota: async () => rede.ip,
  });
  return { vigia, rede, valores };
}

test('avisa uma vez quando o IP muda e para depois de confirmado', async () => {
  const { vigia, rede } = criarVigia('192.168.0.10');
  assert.equal(await vigia.verificar(), null);
  rede.ip = '192.168.0.99';
  assert.deepEqual(await vigia.verificar(), { anterior: '192.168.0.10', atual: '192.168.0.99' });
  assert.equal(await vigia.verificar(), null);
  vigia.confirmarNovoIp();
  assert.equal(await vigia.verificar(), null);
  assert.equal(vigia.alerta, null);
});

test('VPN, IP público e falta de rede não geram aviso nem viram referência', async () => {
  assert.equal(criarVigia('10.8.0.2', 'Minha VPN').valores.size, 0);
  for (const [ip, interfaceDeRede] of [['10.8.0.2', 'Minha VPN'], ['200.1.2.3', 'Ethernet'], [null, 'Ethernet']]) {
    const { vigia, valores } = criarVigia(ip, interfaceDeRede);
    assert.equal(await vigia.verificar(), null);
    assert.equal(valores.size, 0);
  }
});
