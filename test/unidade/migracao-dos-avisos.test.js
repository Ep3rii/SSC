const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { test } = require('node:test');
const { abrirBanco } = require('../../server/banco/abrir-banco');

test('banco de antes da 2.28: a tabela dos avisos passa a aceitar vídeo e programação, sem perder os avisos', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-migracao-avisos-'));
  const antigo = new DatabaseSync(path.join(pasta, 'ssc.db'));
  antigo.exec(`CREATE TABLE avisos_da_tv (
    id INTEGER PRIMARY KEY, tipo TEXT NOT NULL CHECK (tipo IN ('texto','imagem')), titulo TEXT, mensagem TEXT, imagem TEXT,
    duracao INTEGER NOT NULL DEFAULT 10, inicio TEXT, fim TEXT, tvs TEXT, ativo INTEGER NOT NULL DEFAULT 1, ordem INTEGER NOT NULL DEFAULT 0);
    INSERT INTO avisos_da_tv (tipo, titulo, duracao, tvs, ordem) VALUES ('texto', 'Campanha', 12, '[2]', 3);`);
  antigo.close();

  const banco = abrirBanco(pasta);
  const [aviso] = banco.buscarTodos('SELECT * FROM avisos_da_tv');
  assert.deepEqual({ ...aviso }, {
    id: 1, tipo: 'texto', titulo: 'Campanha', mensagem: null, imagem: null, video: null, duracao: 12, inicio: null, fim: null, tvs: '[2]',
    dias: null, horarios: null, frequencia: 1, ativo: 1, ordem: 3,
  });
  banco.executar("INSERT INTO avisos_da_tv (tipo, titulo, video, duracao) VALUES ('video', 'Vídeo', 'abcdefabcdef.mp4', 90)");
  assert.equal(banco.contar('SELECT COUNT(*) AS total FROM avisos_da_tv'), 2);
  banco.fechar?.();
  // abrir de novo não refaz nada
  assert.equal(abrirBanco(pasta).contar('SELECT COUNT(*) AS total FROM avisos_da_tv'), 2);
});
