const assert = require('node:assert/strict');
const { test } = require('node:test');
const { FilaDosProgramas } = require('../../server/impressoras/fila-dos-programas');

const PROGRAMA = 'programa-do-totem';
const PEDIDO = { impressora: 'Térmica', senha: /** @type {any} */ ({ largura: 80, blocos: [] }), computador: 'TOTEM', linguagem: 'automatico' };
const esperar = (/** @type {number} */ ms) => new Promise((pronto) => { setTimeout(pronto, ms); });
const OK = { ok: true, erro: null, situacao: 'ok' };

test('o programa que caiu antes de chegar a senha não a leva: ela espera o próximo pedido dele', async () => {
  const fila = new FilaDosProgramas({ prazoDeRetiradaMs: 200, prazoDoResultadoMs: 1000 });
  const conexao = new AbortController();
  const pedidoQueCaiu = fila.aguardarTrabalho(PROGRAMA, 5000, conexao.signal);
  conexao.abort();
  const impressao = fila.enviar(PROGRAMA, PEDIDO);
  assert.equal(await pedidoQueCaiu, null, 'a senha não foi para a conexão que caiu');
  const trabalho = await fila.aguardarTrabalho(PROGRAMA, 1000);
  assert.ok(trabalho);
  fila.responder(PROGRAMA, trabalho.id, OK);
  assert.deepEqual(await impressao, OK);
});

test('a senha entregue a uma conexão que fechou volta para a fila e sai no próximo pedido', async () => {
  const fila = new FilaDosProgramas({ prazoDeRetiradaMs: 200, prazoDoResultadoMs: 1000 });
  const pedido = fila.aguardarTrabalho(PROGRAMA, 5000);
  const impressao = fila.enviar(PROGRAMA, PEDIDO);
  const perdido = await pedido;
  assert.ok(perdido);
  fila.devolver(perdido.id);
  assert.equal(fila.responder(PROGRAMA, perdido.id, OK), false, 'devolvido: ninguém responde por ele até sair de novo');
  const deNovo = await fila.aguardarTrabalho(PROGRAMA, 1000);
  assert.equal(deNovo?.id, perdido.id);
  fila.responder(PROGRAMA, perdido.id, OK);
  assert.deepEqual(await impressao, OK);
});

test('a segunda senha seguida espera o programa terminar a primeira, mesmo passando do prazo de retirada', async () => {
  const fila = new FilaDosProgramas({ prazoDeRetiradaMs: 100, prazoDoResultadoMs: 2000 });
  const primeiraImpressao = fila.enviar(PROGRAMA, PEDIDO);
  const primeira = await fila.aguardarTrabalho(PROGRAMA, 1000);
  const segundaImpressao = fila.enviar(PROGRAMA, PEDIDO);
  // a impressora leva mais que o prazo de retirada para imprimir a primeira
  await esperar(250);
  assert.ok(primeira);
  fila.responder(PROGRAMA, primeira.id, OK);
  const segunda = await fila.aguardarTrabalho(PROGRAMA, 1000);
  assert.ok(segunda, 'a segunda continua na fila');
  fila.responder(PROGRAMA, segunda.id, OK);
  assert.deepEqual(await Promise.all([primeiraImpressao, segundaImpressao]), [OK, OK]);
});

test('programa desligado: a senha falha no prazo de retirada, com o motivo', async () => {
  const fila = new FilaDosProgramas({ prazoDeRetiradaMs: 50, prazoDoResultadoMs: 1000 });
  await assert.rejects(fila.enviar(PROGRAMA, PEDIDO), /não respondeu/);
});
