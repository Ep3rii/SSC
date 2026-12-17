const assert = require('node:assert/strict');
const { test } = require('node:test');
const { procurarImpressoras, vizinhosNaRede } = require('../../server/impressoras/procurar-impressoras');

test('vizinhos na rede: a /24 de cada IP privado do servidor, sem ele mesmo; IP público ou de VPN de fora não entra', () => {
  const vizinhos = vizinhosNaRede(['192.168.0.10', '8.8.8.8', '10.1.2.3']);
  assert.equal(vizinhos.length, 253 * 2);
  assert.ok(vizinhos.includes('192.168.0.1') && vizinhos.includes('192.168.0.254') && vizinhos.includes('10.1.2.200'));
  assert.ok(!vizinhos.includes('192.168.0.10') && !vizinhos.some((ip) => ip.startsWith('8.8.8.')));
});

test('procura: só as que aceitam a porta, com o modelo quando ele vem', async () => {
  const candidatos = ['10.0.0.5', '10.0.0.6', '10.0.0.7'].map((endereco) => ({ endereco, porta: 9100 }));
  const encontradas = await procurarImpressoras({
    candidatos,
    portaAberta: async (endereco) => endereco !== '10.0.0.6',
    modelo: async (endereco) => { if (endereco === '10.0.0.7') throw new Error('sem resposta'); return 'TM-T20'; },
  });
  assert.deepEqual(encontradas, [{ endereco: '10.0.0.5', porta: 9100, modelo: 'TM-T20' }, { endereco: '10.0.0.7', porta: 9100, modelo: null }]);
});
