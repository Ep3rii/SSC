const assert = require('node:assert/strict');
const net = require('node:net');
const { after, before, test } = require('node:test');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');

const servidor = new ServidorDeTeste(4448);
/** quem já ocupa a porta HTTPS do SSC (outro programa da máquina) */
const ocupante = net.createServer();

before(async () => {
  await new Promise((pronto) => { ocupante.listen(servidor.portaHttps, '127.0.0.1', () => pronto(undefined)); });
  await servidor.iniciar();
});
after(async () => {
  await servidor.parar();
  await new Promise((pronto) => { ocupante.close(pronto); });
});

test('porta HTTPS ocupada por outro programa: o SSC continua no ar pelo HTTP e registra o motivo', async () => {
  await new Promise((pronto) => { setTimeout(pronto, 500); });
  assert.equal((await servidor.pedir('GET', '/api/config')).status, 200);
  assert.match(servidor.saida, /porta_https_ocupada/);
  assert.match(servidor.saida, new RegExp(String(servidor.portaHttps)));
});
