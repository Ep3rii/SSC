const assert = require('node:assert/strict');
const net = require('node:net');
const { after, before, test } = require('node:test');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');
const { codigoNaTermica } = require('../apoio/codigo-na-termica');

/**
 * Térmica de rede de mentira: responde à situação do papel (DLE EOT 4) e ao modelo (GS I 67), e guarda o que recebe.
 * @param {{ papel?: number, modelo?: string }} [opcoes]
 */
async function impressoraFalsa({ papel = 0x12, modelo = 'TM-T20' } = {}) {
  /** @type {Buffer[]} */
  const recebido = [];
  const servidor = net.createServer((conexao) => conexao.on('data', (trecho) => {
    recebido.push(trecho);
    if (trecho.includes(Buffer.from([0x10, 0x04, 0x04]))) conexao.write(Buffer.from([papel]));
    if (trecho.includes(Buffer.from([0x1d, 0x49, 0x43]))) conexao.write(Buffer.concat([Buffer.from(`_${modelo}`), Buffer.from([0])]));
  }));
  await new Promise((pronto) => { servidor.listen(0, '127.0.0.1', () => pronto(undefined)); });
  const porta = /** @type {net.AddressInfo} */ (servidor.address()).port;
  return {
    porta, recebido: () => Buffer.concat(recebido), limpar: () => { recebido.length = 0; },
    fechar: () => new Promise((pronto) => { servidor.close(pronto); }),
  };
}

/** @type {Awaited<ReturnType<typeof impressoraFalsa>>[]} */
let impressoras = [];
/** @type {ServidorDeTeste} */
let servidor;
let token = '';
const pedir = (metodo, caminho, corpo, comToken = token) => servidor.pedir(metodo, caminho, { token: comToken, corpo });
/** o código vai desenhado na Lexend: procura os pontos dele @param {Buffer} recebido @param {string} codigo @param {58 | 80} largura */
const imprimiuOCodigo = (recebido, codigo, largura) => recebido.includes(codigoNaTermica(codigo, largura));
const esperar = (ms) => new Promise((pronto) => { setTimeout(pronto, ms); });
let primeira = 0;
let segunda = 0;

before(async () => {
  impressoras = [await impressoraFalsa(), await impressoraFalsa({ modelo: 'i9' }), await impressoraFalsa({ papel: 0x72 })];
  // a busca do teste tenta só estas portas (na clínica, a rede local do servidor, porta 9100); a 1 nunca responde
  const candidatos = [...impressoras.map(({ porta }) => `127.0.0.1:${porta}`), '127.0.0.1:1'].join(',');
  servidor = new ServidorDeTeste(4167, { variaveis: { SSC_BUSCA_DE_IMPRESSORAS: candidatos } });
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
});
after(async () => {
  await servidor.parar();
  for (const impressora of impressoras) await impressora.fechar();
});

test('procurar na rede: acha as térmicas que respondem, com o modelo', async () => {
  const { status, corpo } = await pedir('POST', '/api/admin/impressoras/procurar');
  assert.equal(status, 200);
  assert.deepEqual(corpo.map(({ porta, modelo, cadastrada }) => [porta, modelo, cadastrada]).sort(),
    [[impressoras[0].porta, 'TM-T20', false], [impressoras[1].porta, 'i9', false], [impressoras[2].porta, 'TM-T20', false]].sort());
});

test('cadastro: a primeira vira a padrão; recusa nome vazio, endereço, porta ou largura inválidos', async () => {
  const criada = await pedir('POST', '/api/admin/impressoras', { nome: 'Totem da entrada', endereco: '127.0.0.1', porta: impressoras[0].porta, largura: 80 });
  assert.equal(criada.status, 200, JSON.stringify(criada.corpo));
  assert.equal(criada.corpo.padrao, 1);
  primeira = criada.corpo.id;
  segunda = (await pedir('POST', '/api/admin/impressoras', { nome: 'Totem do 2º andar', endereco: '127.0.0.1', porta: impressoras[1].porta, largura: 58 })).corpo.id;
  assert.equal((await pedir('GET', '/api/admin/impressoras')).corpo.find(({ id }) => id === segunda).padrao, 0);
  for (const ruim of [{ nome: '', endereco: '10.0.0.5' }, { nome: 'X', endereco: 'http://x' }, { nome: 'X', endereco: '10.0.0.5', porta: 0 },
    { nome: 'X', endereco: '10.0.0.5', largura: 70 }]) {
    assert.equal((await pedir('POST', '/api/admin/impressoras', ruim)).status, 400, JSON.stringify(ruim));
  }
  const procura = (await pedir('POST', '/api/admin/impressoras/procurar')).corpo;
  assert.equal(procura.find(({ porta }) => porta === impressoras[0].porta).cadastrada, true);
});

test('impressão de teste: chega à impressora e a situação fica guardada', async () => {
  const resposta = await pedir('POST', `/api/admin/impressoras/${primeira}/teste`);
  assert.equal(resposta.status, 200, JSON.stringify(resposta.corpo));
  await esperar(50);
  assert.ok(imprimiuOCodigo(impressoras[0].recebido(), 'TESTE', 80));
  const salva = (await pedir('GET', '/api/admin/impressoras')).corpo.find(({ id }) => id === primeira);
  assert.equal(salva.ultima_situacao, 'ok');
});

test('totem com impressora de rede: o servidor imprime na padrão, ou na escolhida pelo endereço do totem', async () => {
  await pedir('PUT', '/api/admin/config', { totem_modo_impressao: 'rede', totem_impressao: '1' });
  assert.equal((await servidor.pedir('GET', '/api/config')).corpo.totem_modo_impressao, 'rede');
  impressoras[0].limpar();
  const senha = (await servidor.pedir('POST', '/api/totem/senha', { corpo: {} })).corpo;
  assert.deepEqual(senha.impressao, { ok: true, erro: null });
  await esperar(50);
  assert.ok(imprimiuOCodigo(impressoras[0].recebido(), senha.codigo, 80));
  await esperar(1600);
  const noSegundo = (await servidor.pedir('POST', '/api/totem/senha', { corpo: { impressora: segunda } })).corpo;
  await esperar(50);
  assert.ok(imprimiuOCodigo(impressoras[1].recebido(), noSegundo.codigo, 58));
});

test('impressora sem papel: a senha sai na tela do totem, com o motivo; a situação fica para a recepção ver', async () => {
  const semPapel = (await pedir('POST', '/api/admin/impressoras', { nome: 'Sem papel', endereco: '127.0.0.1', porta: impressoras[2].porta })).corpo;
  await esperar(1600);
  const { status, corpo } = await servidor.pedir('POST', '/api/totem/senha', { corpo: { impressora: semPapel.id } });
  assert.equal(status, 200);
  assert.match(corpo.codigo, /^N\d{3}$/);
  assert.equal(corpo.impressao.ok, false);
  assert.match(corpo.impressao.erro, /sem papel/);
  const salva = (await pedir('GET', '/api/admin/impressoras')).corpo.find(({ id }) => id === semPapel.id);
  assert.match(salva.ultimo_erro, /sem papel/);
  await pedir('PUT', '/api/admin/config', { totem_modo_impressao: 'navegador' });
  await esperar(1600);
  assert.equal((await servidor.pedir('POST', '/api/totem/senha', { corpo: {} })).corpo.impressao, null, 'pelo navegador, o servidor não imprime');
});

test('modo quiosque: atalho para Windows (.bat) e Linux (.sh) que abre o totem em tela cheia com impressão silenciosa', async () => {
  const windows = await fetch(`${servidor.base}/api/admin/totem/atalho?sistema=windows&impressora=${segunda}`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(windows.status, 200);
  assert.match(windows.headers.get('content-disposition') ?? '', /attachment; filename="SSC-Totem\.bat"/);
  const bat = await windows.text();
  assert.match(bat, /--kiosk .*--kiosk-printing/);
  assert.match(bat, new RegExp(`http://[\\d.]+:4167/totem/\\?impressora=${segunda}`));
  assert.match(bat, /\r\n/, 'o .bat tem as quebras de linha do Windows');
  const linux = await fetch(`${servidor.base}/api/admin/totem/atalho?sistema=linux`, { headers: { Authorization: `Bearer ${token}` } });
  const sh = await linux.text();
  assert.match(sh, /^#!\/bin\/sh\n/);
  assert.match(sh, /--kiosk .*--kiosk-printing/);
  assert.match(sh, /TOTEM="http:\/\/[\d.]+:4167\/totem\/"/);
  assert.equal((await fetch(`${servidor.base}/api/admin/totem/atalho?sistema=mac`, { headers: { Authorization: `Bearer ${token}` } })).status, 400);
});

test('TV e totem no mesmo computador: um atalho para cada tela ou um só, cada janela no seu monitor', async () => {
  /** @param {string} consulta */
  const baixar = (consulta) => fetch(`${servidor.base}/api/admin/totem/atalho?${consulta}`, { headers: { Authorization: `Bearer ${token}` } });
  const ambos = await baixar('sistema=windows&telas=tv-e-totem&tv_em=segunda&totem_em=principal');
  assert.equal(ambos.status, 200);
  assert.match(ambos.headers.get('content-disposition') ?? '', /filename="SSC-TV-e-Totem\.bat"/);
  const bat = await ambos.text();
  assert.match(bat, /call :abrir segunda "%LocalAppData%\\SSC-TV" "[^"]*--autoplay-policy=no-user-gesture-required[^"]*" "http:\/\/[\d.]+:4167\/tv\?som=auto"/);
  assert.match(bat, /call :abrir principal "%LocalAppData%\\SSC-Totem" "[^"]*--kiosk-printing[^"]*" "http:\/\/[\d.]+:4167\/totem\/"/);
  assert.ok(bat.indexOf(':abrir segunda') < bat.indexOf(':abrir principal'), 'o totem abre por último e fica com o foco do toque');
  const tv = await baixar('sistema=linux&telas=tv&tv_em=segunda');
  assert.match(tv.headers.get('content-disposition') ?? '', /filename="ssc-tv\.sh"/);
  const sh = await tv.text();
  assert.match(sh, /abrir segunda "\$HOME\/.config\/ssc-tv" "\$TV"/);
  assert.doesNotMatch(sh, /kiosk-printing/, 'a TV não imprime');
  assert.equal((await baixar('sistema=windows&telas=cozinha')).status, 400);
  assert.equal((await baixar('sistema=windows&telas=tv&tv_em=terceira')).status, 400);
});

test('o atalho da TV abre a TV cadastrada escolhida, com os locais e o estilo dela', async () => {
  /** @param {string} consulta */
  const baixar = (consulta) => fetch(`${servidor.base}/api/admin/totem/atalho?${consulta}`, { headers: { Authorization: `Bearer ${token}` } });
  const tv = (await pedir('POST', '/api/tvs', { nome: 'TV do térreo' })).corpo;
  const sh = await (await baixar(`sistema=linux&telas=tv&tv=${tv.id}`)).text();
  assert.match(sh, /TV="http:\/\/[\d.]+:4167\/tv\/\?tela=tv-do-terreo&som=auto"/);
  const semEscolha = await (await baixar('sistema=linux&telas=tv')).text();
  assert.match(semEscolha, /TV="http:\/\/[\d.]+:4167\/tv\?som=auto"/, 'sem TV escolhida, todas as chamadas');
  assert.equal((await baixar('sistema=linux&telas=tv&tv=9999')).status, 404);
});

test('só o administrador mexe nas impressoras', async () => {
  const gerente = await servidor.criarUsuarioPronto(token, { nome: 'Gerente', usuario: 'gerente', perfil: 'gerente' });
  assert.equal((await pedir('GET', '/api/admin/impressoras', undefined, gerente)).status, 403);
  assert.equal((await pedir('DELETE', `/api/admin/impressoras/${segunda}`)).status, 200);
});

test('largura do papel do totem: 58 ou 80 mm, e o totem recebe a escolha', async () => {
  assert.equal((await servidor.pedir('GET', '/api/config')).corpo.totem_papel, '80');
  assert.equal((await pedir('PUT', '/api/admin/config', { totem_papel: '58' })).status, 200);
  assert.equal((await servidor.pedir('GET', '/api/config')).corpo.totem_papel, '58');
  const invalida = await pedir('PUT', '/api/admin/config', { totem_papel: '110' });
  assert.equal(invalida.status, 400);
  assert.match(invalida.corpo.erro, /papel/i);
});
