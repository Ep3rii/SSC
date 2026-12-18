const assert = require('node:assert/strict');
const { X509Certificate } = require('node:crypto');
const { test } = require('node:test');
const { emitirAutoridadeDaClinica } = require('../../server/certificados/emitir-certificado');
const { codigoDeVerificacao } = require('../../server/impressoras/codigo-de-verificacao');
const { prepararCanal } = require('../../programa-de-impressao/canal-do-servidor');

const AUTORIDADE = emitirAutoridadeDaClinica('Clínica', new Date(2026, 11, 18)).certificado;
const IMPRESSAO_DIGITAL = new X509Certificate(AUTORIDADE).fingerprint256;
const criarPedido = (/** @type {string} */ autoridade) => async () => ({ ok: true, status: 200, json: async () => ({ autoridade }) });

/**
 * O servidor visto pelo HTTP: o que /api/https responde e o certificado que entrega.
 * @param {Record<string, unknown>} https @param {string} [pem]
 * @returns {typeof fetch}
 */
function servidorPorHttp(https, pem = AUTORIDADE) {
  return /** @type {typeof fetch} */ (/** @type {unknown} */ (async (/** @type {string} */ url) => {
    if (url.endsWith('/api/https')) return { ok: true, status: 200, json: async () => https };
    return { ok: true, status: 200, text: async () => pem };
  }));
}

test('primeiro contato: fixa o certificado da clínica e passa a usar a porta HTTPS no mesmo IP', async () => {
  const pedirSemCriptografia = servidorPorHttp({ ativo: true, automatico: true, porta: 3001, impressao_digital: IMPRESSAO_DIGITAL });
  const canal = await prepararCanal('http://192.168.0.10:3000', null, { pedirSemCriptografia, criarPedido });
  assert.deepEqual([canal.base, canal.autoridade, canal.nova], ['https://192.168.0.10:3001', AUTORIDADE, true]);
});

test('primeiro contato: certificado que não bate com a impressão digital informada é recusado', async () => {
  const pedirSemCriptografia = servidorPorHttp({ automatico: true, porta: 3001, impressao_digital: 'AA:BB' });
  await assert.rejects(prepararCanal('http://192.168.0.10:3000', null, { pedirSemCriptografia, criarPedido }), /não confere/);
});

test('servidor sem HTTPS automático: sem pareamento, segue em HTTP como antes da 2.42', async () => {
  const pedirSemCriptografia = servidorPorHttp({ ativo: false, automatico: false });
  const canal = await prepararCanal('http://192.168.0.10:3000', null, { pedirSemCriptografia, criarPedido });
  assert.deepEqual([canal.base, canal.autoridade, canal.nova], ['http://192.168.0.10:3000', null, false]);
});

test('depois do pareamento, nunca volta ao HTTP: um servidor sem HTTPS automático é recusado', async () => {
  const pedirSemCriptografia = servidorPorHttp({ ativo: false, automatico: false });
  await assert.rejects(prepararCanal('http://192.168.0.10:3000', AUTORIDADE, { pedirSemCriptografia, criarPedido }), /não oferece a conexão segura/);
});

test('depois do pareamento, usa o certificado fixado e não baixa outro', async () => {
  const pedirSemCriptografia = servidorPorHttp({ automatico: true, porta: 8443, impressao_digital: 'outra' }, 'não é certificado');
  const canal = await prepararCanal('http://ssc-recepcao:3000', AUTORIDADE, { pedirSemCriptografia, criarPedido });
  assert.deepEqual([canal.base, canal.nova], ['https://ssc-recepcao:8443', false]);
  assert.equal((await (await canal.pedir('x')).json()).autoridade, AUTORIDADE);
});

test('código de verificação do tablet: o mesmo valor que o app Android calcula para o mesmo certificado e id', () => {
  // o mesmo par está em app-android/.../servidor/CertificadoDaClinicaTest.kt
  assert.equal(codigoDeVerificacao(Buffer.from('certificado de exemplo', 'utf8'), '6f1c2b1e-1111-4a5b-9c3d-000000000001'), 'E06-9C2');
});
