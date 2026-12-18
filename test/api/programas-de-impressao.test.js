const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { X509Certificate } = require('node:crypto');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');
const { criarPedidoSeguro } = require('../../programa-de-impressao/pedido-seguro');
const { codigoDeVerificacao } = require('../../server/impressoras/codigo-de-verificacao');

/** @type {ServidorDeTeste} */
let servidor;
let token = '';
const pedir = (metodo, caminho, corpo, comToken = token) => servidor.pedir(metodo, caminho, { token: comToken, corpo });
const esperar = (ms) => new Promise((pronto) => { setTimeout(pronto, ms); });

const PROGRAMA = { id: '6f1c2b1e-1111-4a5b-9c3d-000000000001', segredo: 'a'.repeat(64) };
const IMPRESSORAS = [{ nome: 'ZDesigner TLP 2844', padrao: true, situacao: 'pronta' }, { nome: 'Microsoft Print to PDF', padrao: false, situacao: 'pronta' }];

/** O programa de impressão do totem, simulado: fala com o servidor pelas mesmas rotas do programa de verdade. */
function programaFalso({ id, segredo } = PROGRAMA) {
  const cabecalhos = { Authorization: `Programa ${id}:${segredo}` };
  return {
    conectar: (corpo = {}) => servidor.pedir('POST', '/api/programa-de-impressao/conectar',
      { cabecalhos, corpo: { computador: 'TOTEM-ENTRADA', sistema: 'windows', versao: '2.30.0', impressoras: IMPRESSORAS, ...corpo } }),
    proximoTrabalho: (espera = 3000) => servidor.pedir('GET', `/api/programa-de-impressao/trabalho?espera=${espera}`, { cabecalhos }),
    responder: (trabalhoId, resultado) => servidor.pedir('POST', `/api/programa-de-impressao/trabalho/${trabalhoId}`, { cabecalhos, corpo: resultado }),
  };
}

/** Atende o próximo trabalho com o resultado dado e devolve o que recebeu. */
async function atenderUmTrabalho(programa, resultado) {
  const { corpo } = await programa.proximoTrabalho();
  if (corpo.trabalho) await programa.responder(corpo.trabalho.id, resultado);
  return corpo.trabalho;
}

before(async () => {
  servidor = new ServidorDeTeste(4169);
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
});
after(() => servidor.parar());

test('o programa se identifica como SSC na rede (para o programa achar o servidor sozinho)', async () => {
  const { status, corpo } = await servidor.pedir('GET', '/api/programa-de-impressao/ola');
  assert.equal(status, 200);
  assert.equal(corpo.ssc, true);
});

test('programa novo fica aguardando aprovação no painel e não recebe senhas antes disso', async () => {
  const programa = programaFalso();
  const conectado = await programa.conectar();
  assert.equal(conectado.status, 200, JSON.stringify(conectado.corpo));
  assert.equal(conectado.corpo.aprovado, false);
  const recusado = await programa.proximoTrabalho();
  assert.equal(recusado.status, 403);
  assert.match(recusado.corpo.erro, /aprova/i);
  const [listado] = (await pedir('GET', '/api/admin/programas-de-impressao')).corpo;
  assert.deepEqual([listado.computador, listado.aprovado, listado.impressoras.map(({ nome }) => nome)], ['TOTEM-ENTRADA', false, IMPRESSORAS.map(({ nome }) => nome)]);
  assert.equal(listado.segredo_hash, undefined, 'o painel nunca recebe o segredo');
  assert.match(listado.ip, /127\.0\.0\.1/, 'o painel mostra de onde o computador se apresentou');
});

test('outro programa com o mesmo id e segredo diferente é recusado; quem não é administrador não aprova', async () => {
  const impostor = programaFalso({ id: PROGRAMA.id, segredo: 'b'.repeat(64) });
  assert.equal((await impostor.conectar()).status, 401);
  assert.equal((await pedir('POST', `/api/admin/programas-de-impressao/${PROGRAMA.id}/aprovar`, undefined, '')).status, 401);
});

test('aprovado e com a impressora cadastrada: a senha do totem chega desenhada ao programa e o resultado volta ao totem', async () => {
  assert.equal((await pedir('POST', `/api/admin/programas-de-impressao/${PROGRAMA.id}/aprovar`)).status, 200);
  const criada = await pedir('POST', '/api/admin/impressoras', { nome: 'Totem da entrada', programa_id: PROGRAMA.id, impressora_local: 'ZDesigner TLP 2844', largura: 58 });
  assert.equal(criada.status, 200, JSON.stringify(criada.corpo));
  await pedir('PUT', '/api/admin/config', { totem_impressao: '1', totem_modo_impressao: 'rede' });
  const programa = programaFalso();
  const trabalho = atenderUmTrabalho(programa, { ok: true, situacao: 'ok' });
  await esperar(100);
  const senha = (await servidor.pedir('POST', '/api/totem/senha', { corpo: {} })).corpo;
  assert.deepEqual(senha.impressao, { ok: true, erro: null });
  const recebido = await trabalho;
  assert.equal(recebido.impressora, 'ZDesigner TLP 2844');
  assert.equal(recebido.senha.largura, 58);
  assert.ok(recebido.senha.blocos.some((bloco) => bloco.texto === senha.codigo));
  const salva = (await pedir('GET', '/api/admin/impressoras')).corpo[0];
  assert.equal(salva.ultima_situacao, 'ok');
});

test('o tablet Android aparece como Android e recebe na conexão a impressora dele, para o totem do app abrir com ?impressora=', async () => {
  const tablet = programaFalso({ id: '6f1c2b1e-2222-4a5b-9c3d-000000000002', segredo: 'c'.repeat(64) });
  const primeira = await tablet.conectar({ computador: 'Tablet da entrada', sistema: 'android', impressoras: [{ nome: 'Bluetooth · MPT-II (8F:3A)', padrao: true }] });
  assert.deepEqual(primeira.corpo, { aprovado: false, impressoras: [] });
  const listado = (await pedir('GET', '/api/admin/programas-de-impressao')).corpo.find(({ computador }) => computador === 'Tablet da entrada');
  assert.equal(listado.sistema, 'android');
  await pedir('POST', `/api/admin/programas-de-impressao/${listado.id}/aprovar`);
  const criada = (await pedir('POST', '/api/admin/impressoras', { nome: 'Tablet', programa_id: listado.id, impressora_local: 'Bluetooth · MPT-II (8F:3A)', largura: 58 })).corpo;
  const conectado = await tablet.conectar({ computador: 'Tablet da entrada', sistema: 'android', impressoras: [{ nome: 'Bluetooth · MPT-II (8F:3A)', padrao: true }] });
  assert.deepEqual(conectado.corpo, { aprovado: true, impressoras: [{ id: criada.id, nome: 'Tablet', padrao: false }] });
  // no app, o navegador não imprime sem janela: com o modo "navegador", o servidor imprime pelo tablet mesmo assim
  await pedir('PUT', '/api/admin/config', { totem_modo_impressao: 'navegador' });
  await esperar(1600);
  const trabalho = atenderUmTrabalho(tablet, { ok: true, situacao: 'ok' });
  await esperar(100);
  const pedida = (await servidor.pedir('POST', '/api/totem/senha', { corpo: { impressora: criada.id, pelo_app: true } })).corpo;
  assert.deepEqual(pedida.impressao, { ok: true, erro: null });
  assert.equal((await trabalho).impressora, 'Bluetooth · MPT-II (8F:3A)');
  await esperar(1600);
  assert.equal((await servidor.pedir('POST', '/api/totem/senha', { corpo: { impressora: criada.id } })).corpo.impressao, null, 'fora do app, o navegador imprime');
  await pedir('PUT', '/api/admin/config', { totem_modo_impressao: 'rede' });
  await pedir('DELETE', `/api/admin/programas-de-impressao/${listado.id}`);
});

test('sem papel: o motivo do programa aparece no totem e na lista', async () => {
  const programa = programaFalso();
  const trabalho = atenderUmTrabalho(programa, { ok: false, erro: 'A impressora está sem papel.' });
  await esperar(1600);
  const senha = (await servidor.pedir('POST', '/api/totem/senha', { corpo: {} })).corpo;
  await trabalho;
  assert.deepEqual(senha.impressao, { ok: false, erro: 'A impressora está sem papel.' });
  assert.match((await pedir('GET', '/api/admin/impressoras')).corpo[0].ultimo_erro, /sem papel/);
});

test('como imprimir: a linguagem escolhida no painel vai ao programa junto com a senha, e o teste a mostra', async () => {
  const computador = programaFalso({ id: '6f1c2b1e-5555-4a5b-9c3d-000000000005', segredo: 'f'.repeat(64) });
  await computador.conectar({ computador: 'TOTEM-ETIQUETA', impressoras: [{ nome: 'TSC TE200', padrao: true, situacao: 'pronta' }] });
  const id = (await pedir('GET', '/api/admin/programas-de-impressao')).corpo.find(({ computador: nome }) => nome === 'TOTEM-ETIQUETA').id;
  await pedir('POST', `/api/admin/programas-de-impressao/${id}/aprovar`);
  const base = { nome: 'Etiquetas', programa_id: id, impressora_local: 'TSC TE200', largura: 58 };
  const invalida = await pedir('POST', '/api/admin/impressoras', { ...base, linguagem: 'pcl' });
  assert.equal(invalida.status, 400);
  assert.match(invalida.corpo.erro, /tspl/);
  const criada = (await pedir('POST', '/api/admin/impressoras', { ...base, linguagem: 'tspl' })).corpo;
  assert.equal(criada.linguagem, 'tspl');
  const trabalho = atenderUmTrabalho(computador, { ok: true, situacao: 'ok' });
  await esperar(100);
  assert.equal((await pedir('POST', `/api/admin/impressoras/${criada.id}/teste`)).corpo.ok, true);
  const recebido = await trabalho;
  assert.equal(recebido.linguagem, 'tspl');
  assert.ok(recebido.senha.blocos.some((bloco) => /TSPL.*58 mm/.test(bloco.texto ?? '')), 'o teste mostra a linguagem e o papel');
  const sem = (await pedir('POST', '/api/admin/impressoras', { ...base, nome: 'Sem escolha' })).corpo;
  assert.equal(sem.linguagem, 'automatico', 'sem escolha: automático');
  await pedir('DELETE', `/api/admin/programas-de-impressao/${id}`);
});

test('logo na senha: o painel manda o logo em pontos, e o programa 2.33 o recebe na senha', async () => {
  const situacao = (await pedir('GET', '/api/admin/aparencia/logo-impresso')).corpo;
  assert.deepEqual(situacao, { fonte: '/shared/marca/ssc-logo-horizontal-preto.svg', pronto: false, pontosPorMm: 12, larguraMaxima: 720, alturaMaxima: 168 });
  const pontos = Buffer.alloc(2 * 4, 0xff).toString('base64');
  const mudou = await pedir('PUT', '/api/admin/aparencia/logo-impresso', { fonte: '/marca/logo-da-clinica?v=antigo', largura: 16, altura: 4, pontos });
  assert.equal(mudou.status, 409, 'o logo mudou enquanto o painel o desenhava');
  const torto = await pedir('PUT', '/api/admin/aparencia/logo-impresso', { fonte: situacao.fonte, largura: 16, altura: 5, pontos });
  assert.equal(torto.status, 400);
  assert.equal((await pedir('PUT', '/api/admin/aparencia/logo-impresso', { fonte: situacao.fonte, largura: 16, altura: 4, pontos })).corpo.pronto, true);

  const novo = programaFalso({ id: '6f1c2b1e-6666-4a5b-9c3d-000000000006', segredo: '9'.repeat(64) });
  await novo.conectar({ computador: 'TOTEM-LOGO', versao: '2.33.0' });
  const id = (await pedir('GET', '/api/admin/programas-de-impressao')).corpo.find(({ computador }) => computador === 'TOTEM-LOGO').id;
  await pedir('POST', `/api/admin/programas-de-impressao/${id}/aprovar`);
  const impressora = (await pedir('POST', '/api/admin/impressoras', { nome: 'Com logo', programa_id: id, impressora_local: 'ZDesigner TLP 2844', largura: 80 })).corpo;
  const trabalho = atenderUmTrabalho(novo, { ok: true, situacao: 'ok' });
  await esperar(100);
  await pedir('POST', `/api/admin/impressoras/${impressora.id}/teste`);
  const [primeiro] = (await trabalho).senha.blocos;
  assert.deepEqual({ ...primeiro, pontos: undefined }, { tipo: 'imagem', largura: 16, altura: 4, pontos: undefined, larguraMm: 56, alturaMm: 14, antesMm: 0 });
  await pedir('DELETE', `/api/admin/programas-de-impressao/${id}`);
});

test('programa desligado: a senha sai na tela na hora, com o motivo, sem prender o totem', async () => {
  await esperar(1600);
  const inicio = Date.now();
  const senha = (await servidor.pedir('POST', '/api/totem/senha', { corpo: {} })).corpo;
  assert.equal(senha.impressao.ok, false);
  assert.match(senha.impressao.erro, /TOTEM-ENTRADA/);
  assert.ok(Date.now() - inicio < 8000, 'não espera o prazo inteiro do resultado');
});

test('resultado de uma senha só vale do programa que a retirou', async () => {
  const intruso = programaFalso({ id: '6f1c2b1e-1111-4a5b-9c3d-0000000000ff', segredo: 'c'.repeat(64) });
  await intruso.conectar({ computador: 'INTRUSO' });
  const programa = programaFalso();
  const trabalho = programa.proximoTrabalho();
  await esperar(100);
  const emissao = servidor.pedir('POST', '/api/totem/senha', { corpo: {} });
  const { corpo } = await trabalho;
  assert.ok(corpo.trabalho);
  // um programa não aprovado (ou outro qualquer) não responde pelo trabalho alheio
  assert.equal((await intruso.responder(corpo.trabalho.id, { ok: false, erro: 'falso' })).status, 403);
  await programa.responder(corpo.trabalho.id, { ok: true, situacao: 'ok' });
  assert.deepEqual((await emissao).corpo.impressao, { ok: true, erro: null });
  await pedir('DELETE', '/api/admin/programas-de-impressao/6f1c2b1e-1111-4a5b-9c3d-0000000000ff');
});

test('conexão do programa que cai durante a espera: a senha seguinte espera o próximo pedido e sai impressa', async () => {
  const conexao = new AbortController();
  const queCaiu = fetch(`${servidor.base}/api/programa-de-impressao/trabalho?espera=20000`, {
    headers: { Authorization: `Programa ${PROGRAMA.id}:${PROGRAMA.segredo}` }, signal: conexao.signal,
  }).catch(() => null);
  await esperar(100);
  conexao.abort();
  await queCaiu;
  // o totem aceita uma senha a cada 1,5 s por aparelho
  await esperar(1600);
  const emissao = servidor.pedir('POST', '/api/totem/senha', { corpo: {} });
  await esperar(100);
  const { corpo } = await programaFalso().proximoTrabalho();
  assert.ok(corpo.trabalho, 'a senha não foi para a conexão que caiu');
  await programaFalso().responder(corpo.trabalho.id, { ok: true, situacao: 'ok' });
  assert.deepEqual((await emissao).corpo.impressao, { ok: true, erro: null });
});

test('muitos computadores aguardando aprovação: o próximo desconhecido é recusado até o painel aprovar ou excluir', async () => {
  const novos = Array.from({ length: 12 }, (_, indice) => programaFalso({
    id: `6f1c2b1e-2222-4a5b-9c3d-${String(indice).padStart(12, '0')}`, segredo: 'b'.repeat(64),
  }));
  const respostas = [];
  for (const novo of novos) respostas.push((await novo.conectar({ computador: 'TOTEM-FALSO' })).status);
  assert.ok(respostas.includes(429), respostas.join(','));
  const recusada = await novos.at(-1).conectar();
  assert.match(recusada.corpo.erro, /aguardando aprovação/);
  for (const programa of (await pedir('GET', '/api/admin/programas-de-impressao')).corpo.filter(({ aprovado }) => !aprovado)) {
    await pedir('DELETE', `/api/admin/programas-de-impressao/${programa.id}`);
  }
});

test('excluir o programa remove as impressoras dele', async () => {
  assert.equal((await pedir('DELETE', `/api/admin/programas-de-impressao/${PROGRAMA.id}`)).status, 200);
  assert.deepEqual((await pedir('GET', '/api/admin/impressoras')).corpo, []);
  assert.deepEqual((await pedir('GET', '/api/admin/programas-de-impressao')).corpo, []);
});

test('o painel mostra quem se apresentou pela conexão segura e, no tablet, o código para conferir na tela do app', async () => {
  const autoridade = (await servidor.pedir('GET', '/certificado/ssc-certificado-clinica.pem')).texto;
  const tablet = { id: '6f1c2b1e-3333-4a5b-9c3d-000000000003', segredo: 'd'.repeat(64) };
  const resposta = await criarPedidoSeguro(autoridade)(`https://127.0.0.1:${servidor.portaHttps}/api/programa-de-impressao/conectar`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Programa ${tablet.id}:${tablet.segredo}` },
    body: JSON.stringify({ computador: 'Tablet da entrada', sistema: 'android', versao: '2.42.0', impressoras: [] }),
  });
  assert.equal(resposta.status, 200);
  await programaFalso({ id: '6f1c2b1e-3333-4a5b-9c3d-000000000004', segredo: 'e'.repeat(64) }).conectar({ sistema: 'android' });

  const lista = (await pedir('GET', '/api/admin/programas-de-impressao')).corpo;
  const seguro = lista.find(({ id }) => id === tablet.id);
  const semCriptografia = lista.find(({ id }) => id.endsWith('04'));
  assert.equal(seguro.conexao_segura, true);
  assert.equal(seguro.codigo_de_verificacao, codigoDeVerificacao(new X509Certificate(autoridade).raw, tablet.id));
  assert.deepEqual([semCriptografia.conexao_segura, semCriptografia.codigo_de_verificacao], [false, null]);
  for (const { id } of [seguro, semCriptografia]) await pedir('DELETE', `/api/admin/programas-de-impressao/${id}`);
});
