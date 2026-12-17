const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');

/** Menor PNG válido (1×1 px). */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const servidor = new ServidorDeTeste(4165);
let token = '';
const pedir = (metodo, caminho, corpo, comToken = token) => servidor.pedir(metodo, caminho, { token: comToken, corpo });
/** @param {Buffer | string} conteudo @param {string} tipo */
const enviarImagem = (conteudo, tipo = 'image/png') => fetch(`${servidor.base}/api/avisos-da-tv/imagem`, {
  method: 'POST', headers: { 'Content-Type': tipo, Authorization: `Bearer ${token}` }, body: conteudo,
});
const hoje = () => new Date().toLocaleDateString('sv-SE');
/** @param {number} dias @returns {string} AAAA-MM-DD */
const daquiA = (dias) => new Date(Date.now() + dias * 86_400_000).toLocaleDateString('sv-SE');
/** Menor começo de MP4 que o servidor reconhece: o tamanho da caixa e "ftyp". */
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypmp42'), Buffer.alloc(64)]);
/** @param {Buffer | string} conteudo */
const enviarVideo = (conteudo) => fetch(`${servidor.base}/api/avisos-da-tv/video`, {
  method: 'POST', headers: { 'Content-Type': 'video/mp4', Authorization: `Bearer ${token}` }, body: conteudo,
});
/** @param {number} dias @returns {number} dia da semana (0 = domingo) daqui a `dias` */
const diaDaSemana = (dias) => new Date(Date.now() + dias * 86_400_000).getDay();
const avisosDaTv = async (tela = '') => (await servidor.pedir('GET', `/api/tv/avisos${tela ? `?tela=${tela}` : ''}`)).corpo;
let tvDoSegundoAndar = 0;

before(async () => {
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
  tvDoSegundoAndar = (await pedir('POST', '/api/tvs', { nome: '2º andar' })).corpo.id;
  await pedir('POST', '/api/tvs', { nome: 'Sem avisos', mostrar_avisos: false });
});
after(() => servidor.parar());

test('aviso de texto: cadastrado, ativo e no período, aparece em todas as TVs', async () => {
  const criado = await pedir('POST', '/api/avisos-da-tv', { tipo: 'texto', titulo: 'Campanha de vacinação', mensagem: 'De 1º a 30 de abril.', duracao: 12 });
  assert.equal(criado.status, 200, JSON.stringify(criado.corpo));
  assert.equal(criado.corpo.ativo, 1);
  const [aviso] = await avisosDaTv();
  assert.deepEqual(aviso, {
    id: criado.corpo.id, tipo: 'texto', titulo: 'Campanha de vacinação', mensagem: 'De 1º a 30 de abril.', imagem: null, video: null, duracao: 12,
    horarios: null, frequencia: 1,
  });
  assert.equal((await avisosDaTv('2-andar')).length, 1);
});

test('aviso de imagem: a imagem é conferida pelo conteúdo e servida pelo endereço dela', async () => {
  assert.equal((await enviarImagem('<svg xmlns="http://www.w3.org/2000/svg"/>', 'image/svg+xml')).status, 400, 'SVG não: só PNG, JPEG ou WebP');
  assert.equal((await enviarImagem(Buffer.from('não é imagem'))).status, 400);
  assert.equal((await enviarImagem(Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]))).status, 413);
  const envio = await enviarImagem(PNG);
  assert.equal(envio.status, 200);
  const { imagem } = await envio.json();
  assert.match(imagem, /^[0-9a-f]{12}\.png$/);
  const criado = await pedir('POST', '/api/avisos-da-tv', { tipo: 'imagem', imagem, titulo: 'Cartaz da campanha', tvs: [tvDoSegundoAndar] });
  assert.equal(criado.status, 200, JSON.stringify(criado.corpo));
  const servida = await fetch(`${servidor.base}/midia-da-tv/${imagem}`);
  assert.equal(servida.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await servida.arrayBuffer()), PNG);
  assert.equal((await fetch(`${servidor.base}/midia-da-tv/..%2Fssc.db`)).status, 404);
});

test('cada TV recebe os avisos dela; a TV sem avisos não recebe nenhum', async () => {
  assert.deepEqual((await avisosDaTv('2-andar')).map(({ tipo }) => tipo), ['texto', 'imagem']);
  assert.deepEqual((await avisosDaTv()).map(({ tipo }) => tipo), ['texto'], 'sem ?tela=, só os avisos de todas as TVs');
  assert.deepEqual(await avisosDaTv('sem-avisos'), []);
});

test('fora do período ou inativo, o aviso não aparece; a ordem pode ser trocada', async () => {
  const futuro = (await pedir('POST', '/api/avisos-da-tv', { tipo: 'texto', titulo: 'Recesso', inicio: daquiA(5), fim: daquiA(10) })).corpo;
  const vencido = (await pedir('POST', '/api/avisos-da-tv', { tipo: 'texto', titulo: 'Antigo', inicio: daquiA(-10), fim: daquiA(-1) })).corpo;
  const inativo = (await pedir('POST', '/api/avisos-da-tv', { tipo: 'texto', titulo: 'Rascunho', ativo: false })).corpo;
  const deHoje = (await pedir('POST', '/api/avisos-da-tv', { tipo: 'texto', titulo: 'Só hoje', inicio: hoje(), fim: hoje() })).corpo;
  const titulos = (await avisosDaTv()).map(({ titulo }) => titulo);
  assert.deepEqual(titulos, ['Campanha de vacinação', 'Só hoje']);
  for (const { id } of [futuro, vencido, inativo]) assert.ok((await pedir('GET', '/api/avisos-da-tv')).corpo.some((aviso) => aviso.id === id));
  // é o 6º da lista: sobe cinco vezes até o topo, e mais uma não muda nada
  for (let vez = 0; vez < 6; vez += 1) assert.equal((await pedir('POST', `/api/avisos-da-tv/${deHoje.id}/mover`, { direcao: 'cima' })).status, 200);
  assert.deepEqual((await avisosDaTv()).map(({ titulo }) => titulo), ['Só hoje', 'Campanha de vacinação']);
});

test('recusa aviso sem título, período invertido, duração fora de 5 a 60 s, TV ou imagem que não existem', async () => {
  for (const ruim of [
    { tipo: 'texto', titulo: '' }, { tipo: 'texto', titulo: 'X', inicio: daquiA(3), fim: daquiA(1) }, { tipo: 'texto', titulo: 'X', duracao: 2 },
    { tipo: 'texto', titulo: 'X', duracao: 90 }, { tipo: 'texto', titulo: 'X', tvs: [99999] }, { tipo: 'imagem', imagem: 'abcdefabcdef.png' },
    { tipo: 'video', titulo: 'X' },
  ]) {
    const resposta = await pedir('POST', '/api/avisos-da-tv', ruim);
    assert.equal(resposta.status, 400, JSON.stringify(ruim));
    assert.ok(resposta.corpo.erro, JSON.stringify(ruim));
  }
});

test('excluir o aviso de imagem apaga a imagem que ninguém mais usa', async () => {
  const { corpo: avisos } = await pedir('GET', '/api/avisos-da-tv');
  const comImagem = avisos.find(({ tipo }) => tipo === 'imagem');
  assert.equal((await pedir('DELETE', `/api/avisos-da-tv/${comImagem.id}`)).status, 200);
  assert.equal((await fetch(`${servidor.base}/midia-da-tv/${comImagem.imagem}`)).status, 404);
});

test('só gerente e administrador mexem nos avisos; cada mudança fica na auditoria', async () => {
  const tokenDaAtendente = await servidor.criarUsuarioPronto(token, { nome: 'Lia', usuario: 'lia', perfil: 'atendente' });
  assert.equal((await pedir('POST', '/api/avisos-da-tv', { tipo: 'texto', titulo: 'X' }, tokenDaAtendente)).status, 403);
  for (const acao of ['aviso_criado', 'aviso_alterado', 'aviso_excluido']) {
    assert.ok((await pedir('GET', `/api/admin/auditoria?acao=${acao}`)).corpo.itens.length > 0, acao);
  }
});

test('aviso de vídeo: MP4 conferido pelo conteúdo, servido com Range (a TV avança no vídeo) e até 5 minutos na tela', async () => {
  assert.equal((await enviarVideo(Buffer.from('não é vídeo'))).status, 400);
  const envio = await enviarVideo(MP4);
  assert.equal(envio.status, 200);
  const { video } = await envio.json();
  assert.match(video, /^[0-9a-f]{12}\.mp4$/);
  const trecho = await fetch(`${servidor.base}/midia-da-tv/${video}`, { headers: { Range: 'bytes=0-9' } });
  assert.equal(trecho.status, 206);
  assert.equal(trecho.headers.get('content-type'), 'video/mp4');
  const criado = await pedir('POST', '/api/avisos-da-tv', { tipo: 'video', titulo: 'Vídeo da campanha', video, duracao: 95 });
  assert.equal(criado.status, 200, JSON.stringify(criado.corpo));
  assert.equal((await avisosDaTv()).find(({ id }) => id === criado.corpo.id)?.video, video);
  assert.equal((await pedir('POST', '/api/avisos-da-tv', { tipo: 'video', titulo: 'Longo', video, duracao: 400 })).status, 400);
  assert.equal((await pedir('POST', '/api/avisos-da-tv', { tipo: 'imagem', titulo: 'Vídeo como imagem', imagem: video })).status, 400);
});

test('programação: dias da semana filtram no servidor; horários e frequência vão para a TV', async () => {
  const amanha = (await pedir('POST', '/api/avisos-da-tv', { tipo: 'texto', titulo: 'Só amanhã', dias: [diaDaSemana(1)] })).corpo;
  const agora = (await pedir('POST', '/api/avisos-da-tv', {
    tipo: 'texto', titulo: 'Manhãs de hoje', dias: [diaDaSemana(0)], horarios: [['13:00', '17:00'], ['07:00', '12:00']], frequencia: 2,
  })).corpo;
  assert.deepEqual(agora.dias, [diaDaSemana(0)]);
  const naTv = await avisosDaTv();
  assert.ok(!naTv.some(({ id }) => id === amanha.id), 'o dia da semana de amanhã não é hoje');
  const manha = naTv.find(({ id }) => id === agora.id);
  assert.deepEqual([manha?.horarios, manha?.frequencia], [[['07:00', '12:00'], ['13:00', '17:00']], 2]);
  for (const ruim of [{ dias: [] }, { dias: [7] }, { horarios: [['12:00', '08:00']] }, { horarios: [['08:00', '12:00'], ['11:00', '13:00']] }, { frequencia: 4 }]) {
    assert.equal((await pedir('POST', '/api/avisos-da-tv', { tipo: 'texto', titulo: 'X', ...ruim })).status, 400, JSON.stringify(ruim));
  }
});

test('lista de reprodução: a ordem de uma parte da lista (a de uma TV) muda sem mexer nos outros avisos', async () => {
  const antes = (await pedir('GET', '/api/avisos-da-tv')).corpo.map(({ id }) => id);
  const [primeiro, , terceiro] = antes;
  const resposta = await pedir('POST', '/api/avisos-da-tv/ordem', { ids: [terceiro, primeiro] });
  assert.equal(resposta.status, 200);
  const depois = resposta.corpo.map(({ id }) => id);
  assert.deepEqual(depois, [terceiro, antes[1], primeiro, ...antes.slice(3)]);
  assert.equal((await pedir('POST', '/api/avisos-da-tv/ordem', { ids: [99999] })).status, 400);
});

test('intervalo depois da chamada: gerente escolhe, a TV recebe em /api/config; fora de 5 a 300 s é recusado', async () => {
  assert.equal((await servidor.pedir('GET', '/api/config')).corpo.tv_intervalo_avisos, 20, 'o padrão continua 20 s');
  assert.equal((await pedir('PUT', '/api/avisos-da-tv/intervalo', { segundos: 45 })).status, 200);
  assert.equal((await servidor.pedir('GET', '/api/config')).corpo.tv_intervalo_avisos, 45);
  assert.equal((await pedir('PUT', '/api/avisos-da-tv/intervalo', { segundos: 2 })).status, 400);
  await pedir('PUT', '/api/admin/config', { tv_intervalo_avisos: '99' });
  assert.equal((await servidor.pedir('GET', '/api/config')).corpo.tv_intervalo_avisos, 45, 'só muda pela tela dos avisos, que confere o valor');
});
