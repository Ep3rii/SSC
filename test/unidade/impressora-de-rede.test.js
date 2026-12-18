const assert = require('node:assert/strict');
const net = require('node:net');
const { after, test } = require('node:test');
const { ImpressoraDeRede } = require('../../server/impressoras/impressora-de-rede');

/**
 * Uma térmica de rede de mentira: responde ao pedido de situação do papel (DLE EOT 4) com `papel` e guarda o resto.
 * @param {number | null} papel o byte da resposta; null = não responde (impressora sem esse comando)
 */
async function impressoraFalsa(papel) {
  /** @type {Buffer[]} */
  const recebido = [];
  const servidor = net.createServer((conexao) => {
    conexao.on('data', (trecho) => {
      recebido.push(trecho);
      if (papel !== null && trecho.includes(Buffer.from([0x10, 0x04, 0x04]))) conexao.write(Buffer.from([papel]));
    });
  });
  await new Promise((pronto) => { servidor.listen(0, '127.0.0.1', () => pronto(undefined)); });
  const porta = /** @type {net.AddressInfo} */ (servidor.address()).port;
  return { porta, recebido: () => Buffer.concat(recebido), fechar: () => new Promise((pronto) => { servidor.close(pronto); }) };
}

const abertas = [];
after(async () => { for (const impressora of abertas) await impressora.fechar(); });

test('com papel: confere a situação e manda o cupom inteiro', async () => {
  const falsa = await impressoraFalsa(0x12);
  abertas.push(falsa);
  const impressora = new ImpressoraDeRede({ esperaDaSituacaoMs: 300 });
  assert.equal(await impressora.situacao('127.0.0.1', falsa.porta), 'ok');
  await impressora.imprimir('127.0.0.1', falsa.porta, Buffer.from('CUPOM'));
  await new Promise((pronto) => { setTimeout(pronto, 50); });
  assert.ok(falsa.recebido().includes(Buffer.from('CUPOM')));
});

test('sem papel: não imprime e explica; papel acabando ainda imprime', async () => {
  const semPapel = await impressoraFalsa(0x12 | 0x60);
  const acabando = await impressoraFalsa(0x12 | 0x0c);
  abertas.push(semPapel, acabando);
  const impressora = new ImpressoraDeRede({ esperaDaSituacaoMs: 300 });
  await assert.rejects(impressora.imprimir('127.0.0.1', semPapel.porta, Buffer.from('CUPOM')), /sem papel/);
  assert.ok(!semPapel.recebido().includes(Buffer.from('CUPOM')));
  assert.equal(await impressora.situacao('127.0.0.1', acabando.porta), 'pouco_papel');
  await impressora.imprimir('127.0.0.1', acabando.porta, Buffer.from('CUPOM'));
});

test('impressora que não informa o papel imprime mesmo assim; desligada vira erro claro', async () => {
  const muda = await impressoraFalsa(null);
  abertas.push(muda);
  const impressora = new ImpressoraDeRede({ esperaDaSituacaoMs: 200, tempoLimiteMs: 1000 });
  assert.equal(await impressora.situacao('127.0.0.1', muda.porta), 'sem_resposta');
  await impressora.imprimir('127.0.0.1', muda.porta, Buffer.from('CUPOM'));
  const desligada = await impressoraFalsa(null);
  await desligada.fechar();
  await assert.rejects(impressora.imprimir('127.0.0.1', desligada.porta, Buffer.from('CUPOM')), /não respondeu/);
});

test('impressora que derruba a conexão no meio (RST): a impressão falha com o motivo, sem derrubar o servidor', async () => {
  // desligada ou reiniciada no meio do cupom: o erro da conexão chega depois do "connect"
  const servidor = net.createServer((conexao) => { conexao.on('data', () => conexao.resetAndDestroy()); });
  await new Promise((pronto) => { servidor.listen(0, '127.0.0.1', () => pronto(undefined)); });
  abertas.push({ fechar: () => new Promise((pronto) => { servidor.close(pronto); }) });
  const porta = /** @type {net.AddressInfo} */ (servidor.address()).port;
  const impressora = new ImpressoraDeRede({ esperaDaSituacaoMs: 300 });
  const situacao = await impressora.situacao('127.0.0.1', porta).catch((erro) => erro);
  assert.ok(situacao === 'sem_resposta' || situacao instanceof Error, String(situacao));
  await assert.rejects(impressora.imprimir('127.0.0.1', porta, Buffer.alloc(64 * 1024, 0x41)), /impressora|conexão/i);
  assert.ok(await impressora.modelo('127.0.0.1', porta).then(() => true, () => true), 'a pergunta do modelo também termina');
});
