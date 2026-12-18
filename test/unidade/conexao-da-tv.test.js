const assert = require('node:assert/strict');
const { test } = require('node:test');

/** Um relógio e um agendador de mentira: o teste avança o tempo na mão. */
function tempoFalso() {
  const tempo = { agora: new Date(2026, 11, 18, 14, 5), tarefas: /** @type {{ quando: number, fazer: () => void }[]} */ ([]) };
  return {
    agora: () => tempo.agora,
    agendar: (/** @type {() => void} */ fazer, /** @type {number} */ ms) => {
      const tarefa = { quando: tempo.agora.getTime() + ms, fazer };
      tempo.tarefas.push(tarefa);
      return tarefa;
    },
    cancelar: (/** @type {unknown} */ tarefa) => { tempo.tarefas = tempo.tarefas.filter((existente) => existente !== tarefa); },
    avancar: (/** @type {number} */ ms) => {
      tempo.agora = new Date(tempo.agora.getTime() + ms);
      const vencidas = tempo.tarefas.filter(({ quando }) => quando <= tempo.agora.getTime());
      tempo.tarefas = tempo.tarefas.filter((tarefa) => !vencidas.includes(tarefa));
      vencidas.forEach(({ fazer }) => fazer());
    },
  };
}

/** @returns {Promise<{ conexao: import('../../web/tv/conexao-da-tv.js').ConexaoDaTv, mudancas: (string | null)[], tempo: ReturnType<typeof tempoFalso> }>} */
async function montar() {
  const { ConexaoDaTv } = await import('../../web/tv/conexao-da-tv.js');
  const tempo = tempoFalso();
  /** @type {(string | null)[]} null: conectada; texto: o "Atualizado às" mostrado */
  const mudancas = [];
  const conexao = new ConexaoDaTv({ ...tempo, mostrar: (/** @type {string | null} */ texto) => mudancas.push(texto) });
  return { conexao, mudancas, tempo };
}

test('TV: queda curta do tempo real não muda nada na tela; depois de 5 s, avisa com a hora da última atualização', async () => {
  const { conexao, mudancas, tempo } = await montar();
  conexao.atualizou();
  tempo.avancar(60_000);
  conexao.caiu();
  tempo.avancar(3_000);
  conexao.voltou();
  tempo.avancar(10_000);
  assert.deepEqual(mudancas, [], 'piscar o aviso a cada oscilação do Wi-Fi assustaria a sala');
  conexao.caiu();
  tempo.avancar(5_000);
  assert.deepEqual(mudancas, ['Atualizado às 14:05']);
  conexao.voltou();
  assert.deepEqual(mudancas, ['Atualizado às 14:05', null]);
});

test('TV: com o tempo real de pé mas as consultas falhando duas vezes seguidas, também avisa', async () => {
  const { conexao, mudancas } = await montar();
  conexao.falhou();
  assert.deepEqual(mudancas, []);
  conexao.falhou();
  assert.deepEqual(mudancas, ['Ainda sem nenhuma atualização'], 'a TV abriu sem conseguir carregar');
  conexao.atualizou();
  assert.deepEqual(mudancas, ['Ainda sem nenhuma atualização', null], 'uma consulta que deu certo tira o aviso');
});
