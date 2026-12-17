const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');
const { ConexaoComOServidor, ehOServidorDoSsc } = require('../../programa-de-impressao/conexao-com-o-servidor');
const { encontrarOServidor } = require('../../programa-de-impressao/encontrar-o-servidor');
const { manterConectado } = require('../../programa-de-impressao/manter-conectado');

/** @type {ServidorDeTeste} */
let servidor;
let token = '';
let ligado = true;
/** @type {Promise<void>} */
let laco = Promise.resolve();
/** @type {{ impressora: string, codigo: string | undefined, largura: number }[]} */
const impressas = [];
const pedir = (metodo, caminho, corpo) => servidor.pedir(metodo, caminho, { token, corpo });
const esperarAte = async (condicao) => {
  for (let tentativa = 0; tentativa < 100 && !(await condicao()); tentativa += 1) await new Promise((pronto) => { setTimeout(pronto, 100); });
};

before(async () => {
  servidor = new ServidorDeTeste(4173);
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
  const identidade = { id: '6f1c2b1e-2222-4a5b-9c3d-000000000002', segredo: 'c'.repeat(64) };
  const impressoras = {
    listar: async () => [{ nome: 'Termica do totem', padrao: true, situacao: 'pronta' }],
    imprimir: async (impressora, senha) => {
      impressas.push({ impressora, codigo: senha.blocos.find((bloco) => bloco.tipo === 'texto' && bloco.pt >= 29)?.texto, largura: senha.largura });
      return { ok: true, situacao: 'ok' };
    },
  };
  laco = manterConectado({
    // a busca de verdade, só que entre um endereço que não responde e o do servidor de teste
    procurarServidor: () => encontrarOServidor(['http://127.0.0.1:1', servidor.base], (endereco) => ehOServidorDoSsc(endereco)),
    criarConexao: (endereco) => new ConexaoComOServidor({ endereco, identidade }),
    informacoes: async () => ({ computador: 'TOTEM-TESTE', sistema: 'windows', versao: 'teste', impressoras: await impressoras.listar() }),
    impressoras, registro: { info: () => {}, erro: () => {} },
    esperar: (ms) => new Promise((pronto) => { setTimeout(pronto, Math.min(ms, 200)); }),
    ativo: () => ligado,
  });
});
after(async () => {
  ligado = false;
  await servidor.parar();
  await laco;
});

test('o programa acha o servidor, aparece no painel, é aprovado e imprime a senha do totem', async () => {
  await esperarAte(async () => (await pedir('GET', '/api/admin/programas-de-impressao')).corpo.length === 1);
  const [programa] = (await pedir('GET', '/api/admin/programas-de-impressao')).corpo;
  assert.deepEqual([programa.computador, programa.aprovado, programa.conectado], ['TOTEM-TESTE', false, true]);

  await pedir('POST', `/api/admin/programas-de-impressao/${programa.id}/aprovar`);
  await pedir('POST', '/api/admin/impressoras', { nome: 'Totem', programa_id: programa.id, impressora_local: 'Termica do totem', largura: 58 });
  await pedir('PUT', '/api/admin/config', { totem_impressao: '1', totem_modo_impressao: 'rede' });
  // o programa volta a pedir senhas logo depois de aprovado (a espera da aprovação, no teste, é curta)
  await new Promise((pronto) => { setTimeout(pronto, 600); });

  const senha = (await servidor.pedir('POST', '/api/totem/senha', { corpo: {} })).corpo;
  assert.deepEqual(senha.impressao, { ok: true, erro: null });
  assert.deepEqual(impressas, [{ impressora: 'Termica do totem', codigo: senha.codigo, largura: 58 }]);
});
