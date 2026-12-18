const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { abrirBanco } = require('../../server/banco/abrir-banco');
const { gerarRelatorioDoPeriodo } = require('../../server/relatorios/relatorio-do-periodo');
const { RelatoriosEmSegundoPlano } = require('../../server/relatorios/relatorios-em-segundo-plano');
const { gerarCsvDasSenhas, listarSenhasParaExportar } = require('../../server/relatorios/senhas-do-periodo');
const { SEM_FILTROS } = require('../../server/relatorios/filtros-do-relatorio');

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ssc-relatorios-thread-'));
const banco = abrirBanco(pasta);
const PERIODO = { de: '2026-01-01', ate: '2026-12-31' };

banco.executar("INSERT INTO tipos_de_senha (id, nome, letra) VALUES (1, 'Normal', 'N')");
// mais senhas que um pedaço do CSV (2000 linhas), espalhadas pelo ano, uma com vírgula e aspas no código
banco.emTransacao(() => {
  for (let indice = 0; indice < 2500; indice += 1) {
    const dia = `2026-${String((indice % 12) + 1).padStart(2, '0')}-${String((indice % 28) + 1).padStart(2, '0')}`;
    banco.executar(`INSERT INTO senhas (codigo, fila, tipo_id, origem, status, data, criada_em, chamada_em, finalizada_em)
      VALUES (?, 'recepcao', 1, 'totem', 'finalizada', ?, ?, ?, ?)`, indice === 7 ? 'N,"7"' : `N${indice}`, dia, `${dia} 08:00:00`, `${dia} 08:10:00`, `${dia} 08:30:00`);
  }
});

test('o relatório da thread é o mesmo da conta feita na hora', async () => {
  const relatorios = new RelatoriosEmSegundoPlano({ caminhoDoBanco: path.join(pasta, 'ssc.db'), pastaTemporaria: pasta });
  const opcoes = { comparar: true, hoje: '2026-12-18' };
  const naThread = await relatorios.relatorio(PERIODO, SEM_FILTROS, opcoes);
  assert.deepEqual(naThread, JSON.parse(JSON.stringify(gerarRelatorioDoPeriodo(banco, PERIODO, SEM_FILTROS, opcoes))));
  assert.equal(naThread.porDia.reduce((soma, { emitidas }) => soma + emitidas, 0), 2500);
});

test('o CSV da thread, escrito em pedaços num arquivo, é igual ao montado de uma vez', async () => {
  const relatorios = new RelatoriosEmSegundoPlano({ caminhoDoBanco: path.join(pasta, 'ssc.db'), pastaTemporaria: pasta });
  const arquivo = await relatorios.csvDasSenhas(PERIODO, SEM_FILTROS);
  assert.equal(fs.readFileSync(arquivo, 'utf8'), gerarCsvDasSenhas(listarSenhasParaExportar(banco, PERIODO)));
  assert.equal(path.dirname(arquivo), pasta);
});

test('no máximo 2 relatórios longos ao mesmo tempo; o terceiro recebe 429 e a vaga volta quando um termina', async () => {
  /** @type {EventEmitter[]} */
  const trabalhos = [];
  const relatorios = new RelatoriosEmSegundoPlano({
    caminhoDoBanco: 'x', pastaTemporaria: pasta,
    criarTrabalho: () => {
      const trabalho = Object.assign(new EventEmitter(), { terminate: async () => 0 });
      trabalhos.push(trabalho);
      return trabalho;
    },
  });
  const primeiro = relatorios.relatorio(PERIODO, SEM_FILTROS, {});
  const segundo = relatorios.relatorio(PERIODO, SEM_FILTROS, {});
  assert.throws(() => relatorios.relatorio(PERIODO, SEM_FILTROS, {}), (erro) => erro.status === 429);
  trabalhos[0].emit('message', { pronto: 1 });
  assert.deepEqual(await primeiro, { pronto: 1 });
  trabalhos[1].emit('error', new Error('falhou'));
  await assert.rejects(segundo, /falhou/);
  const terceiro = relatorios.relatorio(PERIODO, SEM_FILTROS, {});
  trabalhos[2].emit('message', { pronto: 3 });
  assert.deepEqual(await terceiro, { pronto: 3 });
});
