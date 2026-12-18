const assert = require('node:assert/strict');
const { test } = require('node:test');
const { LimiteDeTentativas } = require('../../server/autenticacao/limite-de-tentativas');

const MINUTO_MS = 60_000;

function criarLimiteComRelogioManual() {
  const tempo = { atual: 0 };
  const limite = new LimiteDeTentativas({ relogio: () => new Date(tempo.atual) });
  const errar = (vezes, usuario = 'ana') => { for (let i = 0; i < vezes; i += 1) limite.registrarFalha('10.0.0.1', usuario); };
  return { limite, tempo, errar };
}

test('o bloqueio dobra a cada repetição e não atinge outros usuários', () => {
  const { limite, tempo, errar } = criarLimiteComRelogioManual();
  errar(4);
  assert.equal(limite.segundosBloqueado('10.0.0.1', 'ana'), 0);
  errar(1);
  assert.equal(limite.segundosBloqueado('10.0.0.1', 'ANA'), 60);
  assert.equal(limite.segundosBloqueado('10.0.0.1', 'beto'), 0);
  tempo.atual += MINUTO_MS;
  assert.equal(limite.segundosBloqueado('10.0.0.1', 'ana'), 0);
  errar(5);
  assert.equal(limite.segundosBloqueado('10.0.0.1', 'ana'), 120);
});

test('vinte erros do mesmo IP bloqueiam todos os usuários por 15 minutos', () => {
  const { limite, errar } = criarLimiteComRelogioManual();
  for (let i = 0; i < 20; i += 1) errar(1, `usuario${i}`);
  assert.equal(limite.segundosBloqueado('10.0.0.1', 'qualquer'), 15 * 60);
  assert.equal(limite.segundosBloqueado('10.0.0.2', 'qualquer'), 0);
});

test('força bruta trocando de IP: depois de 10 erros na mesma conta, ela aceita uma tentativa a cada 30 s, de qualquer IP', () => {
  const { limite, tempo } = criarLimiteComRelogioManual();
  // cada IP erra só 3 vezes: o bloqueio por usuário + IP nunca chega
  for (let ip = 1; ip <= 4; ip += 1) for (let vez = 0; vez < 3; vez += 1) limite.registrarFalha(`10.0.0.${ip}`, 'admin');
  assert.equal(limite.segundosBloqueado('10.0.0.99', 'admin'), 30, 'um IP novo também espera');
  assert.equal(limite.segundosBloqueado('10.0.0.99', 'ana'), 0, 'as outras contas não');
  tempo.atual += 30_000;
  assert.equal(limite.segundosBloqueado('10.0.0.99', 'admin'), 0);
  limite.registrarFalha('10.0.0.50', 'admin');
  assert.equal(limite.segundosBloqueado('10.0.0.51', 'ADMIN'), 30);
  // passada a janela de 15 minutos sem erros, a conta volta ao normal
  tempo.atual += 15 * MINUTO_MS;
  limite.registrarFalha('10.0.0.60', 'admin');
  assert.equal(limite.segundosBloqueado('10.0.0.61', 'admin'), 0);
});
