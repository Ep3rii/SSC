const assert = require('node:assert/strict');
const { test } = require('node:test');
const { encontrarOServidor, enderecosParaProcurar } = require('../../programa-de-impressao/encontrar-o-servidor');
const { ImpressorasDoLinux } = require('../../programa-de-impressao/impressoras-do-linux');
const { ImpressorasDoWindows } = require('../../programa-de-impressao/impressoras-do-windows');
const { ProgramaDeImpressao } = require('../../programa-de-impressao/programa-de-impressao');
const { senhaDesenhada } = require('../../server/impressoras/senha-desenhada');

const SENHA = senhaDesenhada({ clinica: 'Clínica', codigo: 'N001', tipo: 'Normal', aFrente: 0, linkDoCelular: null, quando: new Date(2026, 11, 17), largura: 58 });
const registro = { info: () => {}, erro: () => {} };

test('procura o servidor: o endereço salvo primeiro, depois este computador e a rede local (/24) de cada IP privado', () => {
  const enderecos = enderecosParaProcurar({ salvo: 'http://192.168.0.10:3000', ips: ['192.168.0.25', '10.0.0.7', '8.8.8.8'], portas: [3000] });
  assert.equal(enderecos[0], 'http://192.168.0.10:3000');
  assert.equal(enderecos[1], 'http://127.0.0.1:3000');
  assert.ok(enderecos.includes('http://192.168.0.254:3000') && enderecos.includes('http://10.0.0.1:3000'));
  assert.ok(!enderecos.some((endereco) => endereco.includes('8.8.8.')), 'IP público fora da busca');
  assert.equal(new Set(enderecos).size, enderecos.length, 'sem repetir o salvo');
});

test('acha o primeiro endereço que responde como SSC', async () => {
  const perguntados = [];
  const achado = await encontrarOServidor(['http://a', 'http://b', 'http://c'], async (endereco) => {
    perguntados.push(endereco);
    return endereco === 'http://b';
  });
  assert.equal(achado, 'http://b');
  assert.equal(await encontrarOServidor(['http://x'], async () => false), null);
});

test('Windows: lista as impressoras pelo script e traduz cada motivo de falha para a recepção', async () => {
  const chamadas = [];
  const respostas = {
    'listar-impressoras-do-windows.ps1': '[{"nome":"ZDesigner TLP 2844","padrao":true,"situacao":"pronta"}]',
    'imprimir-no-windows.ps1': '{"ok":false,"motivo":"sem_papel"}',
  };
  const pedidos = [];
  const executar = async (script, argumentos) => {
    chamadas.push([script, argumentos]);
    // o pedido é apagado depois da impressão: lê agora
    if (script === 'imprimir-no-windows.ps1') pedidos.push(JSON.parse(require('node:fs').readFileSync(argumentos[0], 'utf8')));
    return respostas[script];
  };
  const windows = new ImpressorasDoWindows({ executarPowershell: executar, pastaTemporaria: require('node:os').tmpdir() });
  assert.deepEqual(await windows.listar(), [{ nome: 'ZDesigner TLP 2844', padrao: true, situacao: 'pronta' }]);
  assert.deepEqual(await windows.imprimir('ZDesigner TLP 2844', SENHA, 'Senha SSC N001'), { ok: false, erro: 'A impressora está sem papel.' });
  respostas['imprimir-no-windows.ps1'] = '{"ok":false,"motivo":"desligada"}';
  assert.match((await windows.imprimir('ZDesigner TLP 2844', SENHA, 'Senha SSC N001')).erro ?? '', /ZDesigner TLP 2844.*desligada/);
  respostas['imprimir-no-windows.ps1'] = '{"ok":true,"situacao":"pouco_papel"}';
  assert.deepEqual(await windows.imprimir('ZDesigner TLP 2844', SENHA, 'Senha SSC N001', 'tspl'), { ok: true, situacao: 'pouco_papel' });
  assert.deepEqual(pedidos.map(({ linguagem }) => linguagem), ['automatico', 'automatico', 'tspl'], 'a escolha do painel vai ao script');
});

test('Linux: lista pelo CUPS (a padrão marcada, as desativadas como desligadas) e imprime o PDF no tamanho da senha', async () => {
  /** @type {[string, string[], Buffer | undefined][]} */
  const chamadas = [];
  const saidas = {
    'lpstat -e': 'Termica\nEscritorio\n',
    'lpstat -d': 'system default destination: Termica\n',
    'lpstat -p': 'printer Escritorio disabled since qua 17 dez 2026\nprinter Termica is idle.  enabled since qua 17 dez 2026\n',
    lp: 'request id is Termica-12 (1 file(s))\n',
    'lpstat -o': '',
  };
  const executar = async (comando, argumentos, entrada) => {
    chamadas.push([comando, argumentos, entrada]);
    return saidas[`${comando} ${argumentos[0] ?? ''}`.trim()] ?? saidas[comando] ?? '';
  };
  const linux = new ImpressorasDoLinux({ executar, esperar: async () => {} });
  assert.deepEqual(await linux.listar(), [
    { nome: 'Termica', padrao: true, situacao: 'pronta' },
    { nome: 'Escritorio', padrao: false, situacao: 'desligada' },
  ]);
  assert.deepEqual(await linux.imprimir('Termica', SENHA, 'Senha SSC N001'), { ok: true, situacao: 'ok' });
  const [, argumentos, pdf] = chamadas.find(([comando]) => comando === 'lp') ?? [];
  assert.ok(argumentos?.includes('Termica'));
  assert.ok(argumentos?.some((argumento) => /^media=Custom\.58x\d+mm$/.test(argumento)), String(argumentos));
  assert.ok(pdf?.toString('latin1').startsWith('%PDF'));
  assert.match((await linux.imprimir('Escritorio', SENHA, 'Senha SSC N001')).erro ?? '', /desligada/);
  assert.match((await linux.imprimir('Outra', SENHA, 'Senha SSC N001')).erro ?? '', /"Outra" não está instalada/);
});

test('o programa imprime cada senha que o servidor manda e devolve o resultado', async () => {
  const respostas = [];
  const impressas = [];
  const conexao = {
    proximoTrabalho: async () => ({ id: `t${respostas.length + 1}`, impressora: 'Termica', senha: SENHA, ...(respostas.length ? { linguagem: 'escpos' } : {}) }),
    responder: async (id, resultado) => { respostas.push([id, resultado]); },
  };
  const impressoras = {
    imprimir: async (nome, senha, documento, linguagem) => { impressas.push([nome, documento, linguagem]); return { ok: true, situacao: 'ok' }; },
  };
  const programa = new ProgramaDeImpressao({ conexao, impressoras, registro });
  await programa.atenderProximo();
  await programa.atenderProximo();
  // o primeiro trabalho vem de um servidor anterior à 2.33, sem a linguagem: automático
  assert.deepEqual(impressas, [['Termica', 'Senha SSC N001', 'automatico'], ['Termica', 'Senha SSC N001', 'escpos']]);
  assert.deepEqual(respostas, [['t1', { ok: true, situacao: 'ok' }], ['t2', { ok: true, situacao: 'ok' }]]);
});

test('uma falha inesperada ao imprimir vira resposta com o motivo, sem derrubar o programa', async () => {
  const respostas = [];
  const conexao = { proximoTrabalho: async () => ({ id: 't2', impressora: 'X', senha: SENHA }), responder: async (id, resultado) => { respostas.push(resultado); } };
  const impressoras = { imprimir: async () => { throw new Error('spooler parado'); } };
  await new ProgramaDeImpressao({ conexao, impressoras, registro }).atenderProximo();
  assert.equal(respostas[0].ok, false);
  assert.match(respostas[0].erro, /spooler parado/);
});
