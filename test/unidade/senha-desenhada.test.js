const assert = require('node:assert/strict');
const { test } = require('node:test');
const { senhaDesenhada } = require('../../server/impressoras/senha-desenhada');
const { modulosDoQrCode } = require('../../server/acompanhamento/qr-code');

const QUANDO = new Date(2026, 11, 17, 9, 5);
const BASE = { clinica: 'Clínica São José', codigo: 'N017', tipo: 'Atendimento Normal', aFrente: 2, linkDoCelular: null, quando: QUANDO };

/** @param {ReturnType<typeof senhaDesenhada>} senha */
const textos = (senha) => senha.blocos.filter((bloco) => bloco.tipo === 'texto').map((bloco) => bloco.texto);

test('a senha desenhada tem o mesmo conteúdo da impressa pelo navegador, com acentos', () => {
  const senha = senhaDesenhada({ ...BASE, largura: 80 });
  assert.equal(senha.largura, 80);
  assert.deepEqual(textos(senha), ['Clínica São José', 'SUA SENHA', 'N017', 'Atendimento Normal', '2 pessoas à sua frente', 'Acompanhe a chamada na TV.', '17/12/2026 às 09:05']);
  const codigo = senha.blocos.find((bloco) => bloco.tipo === 'texto' && bloco.texto === 'N017');
  assert.deepEqual(codigo && { pt: codigo.pt, negrito: codigo.negrito }, { pt: 50, negrito: true });
  assert.ok(senha.blocos.some((bloco) => bloco.tipo === 'tracejado'));
});

test('papel de 58 mm: letras menores; prefixo de 2 letras diminui o código; o teste não mostra pessoas à frente', () => {
  const senha = senhaDesenhada({ ...BASE, codigo: 'MM001', aFrente: null, largura: 58 });
  const codigo = senha.blocos.find((bloco) => bloco.tipo === 'texto' && bloco.texto === 'MM001');
  assert.equal(codigo?.pt, 29);
  assert.ok(!textos(senha).some((texto) => /frente|próximo/.test(texto)));
});

test('com o link do celular: o QR vai como módulos (1 = preto), quadrado, com o texto embaixo', () => {
  const senha = senhaDesenhada({ ...BASE, linkDoCelular: 'http://192.168.0.10:3000/s/abc', largura: 58 });
  const qr = senha.blocos.find((bloco) => bloco.tipo === 'qr');
  assert.ok(qr && qr.tipo === 'qr');
  assert.equal(qr.ladoMm, 24);
  assert.ok(qr.modulos.every((linha) => linha.length === qr.modulos.length && /^[01]+$/.test(linha)));
  assert.ok(textos(senha).includes('Acompanhe a fila pelo celular'));
});

test('módulos do QR: o canto de posicionamento é um quadrado preto de 7 módulos', () => {
  const modulos = modulosDoQrCode('SSC');
  assert.equal(modulos[0].slice(0, 7), '1111111');
  assert.equal(modulos[1].slice(0, 7), '1000001');
});

test('programas e apps anteriores à 2.33 não recebem o logo (o do Linux não conhece o bloco e quebraria)', () => {
  const { paraAVersao } = require('../../server/impressoras/senha-desenhada');
  const logo = { largura: 8, altura: 1, pontos: Buffer.from([0xff]).toString('base64') };
  const senha = senhaDesenhada({ ...BASE, largura: 80, logo });
  assert.equal(paraAVersao(senha, '2.33.0').blocos[0].tipo, 'imagem');
  assert.equal(paraAVersao(senha, '2.40.1').blocos[0].tipo, 'imagem');
  assert.equal(paraAVersao(senha, '2.30.0').blocos[0].tipo, 'texto');
  assert.equal(paraAVersao(senha, null).blocos[0].tipo, 'texto');
});
