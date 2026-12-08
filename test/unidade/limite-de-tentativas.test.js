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
