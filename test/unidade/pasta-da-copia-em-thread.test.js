const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { PastaDaCopiaEmThread } = require('../../server/manutencao/pasta-da-copia-em-thread');

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-pasta-thread-'));
const origem = path.join(pasta, 'ssc-2026-12-10.db');
const pendrive = path.join(pasta, 'pendrive');
fs.writeFileSync(origem, 'SQLite format 3\0 conteúdo do banco');
fs.mkdirSync(pendrive);

test('numa thread de verdade: copia, lista, mede e traz de volta', async () => {
  const thread = new PastaDaCopiaEmThread();
  await thread.conferirGravavel(pendrive);
  const pedido = { origem, destino: pendrive, nome: 'ssc-2026-12-10.db', cifragem: null, diasMantidos: 2 };
  assert.equal(await thread.copiar(pedido), 'ssc-2026-12-10.db');
  assert.equal(await thread.copiar(pedido), null, 'a do dia já está lá');
  assert.deepEqual((await thread.listar(pendrive)).map(({ nome }) => nome), ['ssc-2026-12-10.db']);
  assert.ok((await thread.medir(pendrive))?.total);
  const saida = path.join(pasta, 'trazido.db');
  await thread.trazer({ destino: pendrive, nome: 'ssc-2026-12-10.db', saida, decifrar: true, cifragem: null });
  assert.deepEqual(fs.readFileSync(saida), fs.readFileSync(origem));
});

test('o erro da pasta atravessa a thread com o status dele', async () => {
  const thread = new PastaDaCopiaEmThread();
  await assert.rejects(thread.conferirGravavel(path.join(pendrive, 'nao-existe')), (erro) => erro.status === 400 && /não foi encontrada/.test(erro.message));
  await assert.rejects(thread.trazer({ destino: pendrive, nome: '../segredo.db', saida: path.join(pasta, 'x'), decifrar: false, cifragem: null }),
    (erro) => erro.status === 404);
});

test('pasta da rede que não responde: o prazo vence com 504 e a thread é abandonada', async () => {
  let abandonada = false;
  // uma thread presa numa chamada ao sistema: nunca responde
  const presa = Object.assign(new EventEmitter(), { terminate: async () => { abandonada = true; return 0; } });
  const thread = new PastaDaCopiaEmThread({ criarTrabalho: () => presa });
  const inicio = Date.now();
  const executando = thread.executar('medir', '\\\\servidor\\backups', '\\\\servidor\\backups', 50);
  await assert.rejects(executando, (erro) => erro.status === 504 && /não respondeu/.test(erro.message));
  assert.ok(Date.now() - inicio < 1000);
  assert.equal(abandonada, true);
});
