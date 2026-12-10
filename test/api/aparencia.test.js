const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');

/** Menor PNG válido (1×1 px). */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const servidor = new ServidorDeTeste(4141);
let token = '';
const pedir = (metodo, caminho, corpo) => servidor.pedir(metodo, caminho, { token, corpo });

/** @param {Buffer | string} conteudo @param {string} tipo @param {string} [comToken] @param {string} [tela] logo próprio de uma tela */
const enviarLogo = (conteudo, tipo, comToken = token, tela = '') => fetch(`${servidor.base}/api/admin/aparencia/logo${tela ? `?tela=${tela}` : ''}`, {
  method: 'POST', headers: { 'Content-Type': tipo, Authorization: `Bearer ${comToken}` }, body: conteudo,
});
const temaAtual = async () => (await fetch(`${servidor.base}/aparencia.css`)).text();

before(async () => {
  // o instalador deixa a personalização escolhida na pasta de dados; o servidor aplica ao iniciar
  fs.writeFileSync(path.join(servidor.pasta, 'personalizacao-da-instalacao.json'), JSON.stringify({ nome_clinica: 'Clínica Bem Estar', paleta: 'vinho' }));
  fs.writeFileSync(path.join(servidor.pasta, 'personalizacao-logo.png'), PNG);
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
});
after(() => servidor.parar());

test('aplica a personalização escolhida na instalação e apaga os arquivos dela', async () => {
  const publica = (await servidor.pedir('GET', '/api/config')).corpo;
  assert.equal(publica.nome_clinica, 'Clínica Bem Estar');
  assert.match(publica.logo_da_clinica, /^\/marca\/logo-da-clinica\?v=[0-9a-f]+$/);
  assert.match(await temaAtual(), /--marinho:\s*#4A0B1F/i);
  assert.equal(fs.existsSync(path.join(servidor.pasta, 'personalizacao-da-instalacao.json')), false);
  assert.equal(fs.existsSync(path.join(servidor.pasta, 'personalizacao-logo.png')), false);
  const registros = (await pedir('GET', '/api/admin/auditoria?acao=personalizacao_da_instalacao')).corpo;
  assert.ok(JSON.stringify(registros).includes('personalizacao_da_instalacao'));
});

test('paleta pronta e personalizada viram as cores das telas', async () => {
  await pedir('PUT', '/api/admin/config', { paleta: 'grafite' });
  assert.match(await temaAtual(), /--marinho:\s*#1F2933/i);
  await pedir('PUT', '/api/admin/config', { paleta: 'personalizada', cor_principal: '#123456', cor_destaque: '#0A7D6B', cor_terciaria: '#8C5A0F' });
  const tema = await temaAtual();
  assert.match(tema, /--marinho:\s*#123456/i);
  assert.match(tema, /--verde:\s*#0A7D6B/i);
  assert.match(tema, /--azul:\s*#8C5A0F/i);
  assert.deepEqual((await pedir('GET', '/api/admin/config')).corpo._tema.ajustes, []);
});

test('o painel recebe as paletas prontas com as três cores (primária, secundária e terciária)', async () => {
  const { _paletas: paletas } = (await pedir('GET', '/api/admin/config')).corpo;
  const vinho = paletas.find(({ id }) => id === 'vinho');
  assert.deepEqual(vinho, { id: 'vinho', nome: 'Vinho', principal: '#4A0B1F', destaque: '#B0264F', terciaria: '#8C5A0F' });
  assert.equal(paletas[0].id, 'ssc');
});

test('cor clara demais é escurecida para manter a leitura, e o painel é avisado', async () => {
  await pedir('PUT', '/api/admin/config', { paleta: 'personalizada', cor_principal: '#123456', cor_destaque: '#FFE066' });
  const { ajustes } = (await pedir('GET', '/api/admin/config')).corpo._tema;
  assert.equal(ajustes.length, 1);
  assert.match(ajustes[0], /secundária/i);
  assert.doesNotMatch(await temaAtual(), /--verde:\s*#FFE066/i);
});

test('recusa cor e paleta inválidas (nada de CSS injetado)', async () => {
  for (const ruim of [{ cor_principal: 'red;} body{display:none' }, { cor_destaque: '#12345' }, { cor_terciaria: 'url(x)' }, { paleta: 'arco-iris' }]) {
    assert.equal((await pedir('PUT', '/api/admin/config', ruim)).status, 400, JSON.stringify(ruim));
  }
});

test('logo: aceita PNG, JPEG ou WebP até 1 MB; recusa outros formatos; pode ser removido', async () => {
  assert.equal((await enviarLogo(PNG, 'image/png')).status, 200);
  const endereco = (await servidor.pedir('GET', '/api/config')).corpo.logo_da_clinica;
  const imagem = await fetch(servidor.base + endereco);
  assert.equal(imagem.headers.get('content-type'), 'image/png');
  assert.equal(imagem.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await enviarLogo('<svg onload="alert(1)"/>', 'image/svg+xml')).status, 400);
  assert.equal((await enviarLogo(Buffer.from('<html>não é imagem</html>'), 'image/png')).status, 400);
  assert.equal((await enviarLogo(Buffer.concat([PNG, Buffer.alloc(1024 * 1024)]), 'image/png')).status, 413);
  assert.equal((await pedir('DELETE', '/api/admin/aparencia/logo')).status, 200);
  assert.equal((await servidor.pedir('GET', '/api/config')).corpo.logo_da_clinica, null);
  assert.equal((await fetch(servidor.base + endereco)).status, 404);
});

test('só o administrador muda o logo', async () => {
  const tokenDoGerente = await servidor.criarUsuarioPronto(token, { nome: 'Gil', usuario: 'gil', perfil: 'gerente' });
  assert.equal((await enviarLogo(PNG, 'image/png', tokenDoGerente)).status, 403);
});

const SVG_LIMPO = '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40"><style>.a{fill:#B0264F}</style>'
  + '<defs><linearGradient id="g"><stop offset="0" stop-color="#4A0B1F"/></linearGradient></defs>'
  + '<circle class="a" cx="20" cy="20" r="18"/><use href="#g"/><text x="44" y="26" fill="url(#g)">Clínica</text></svg>';

test('logo em SVG: aceito quando limpo e servido sem poder rodar script, mesmo aberto direto', async () => {
  const resposta = await enviarLogo(SVG_LIMPO, 'image/svg+xml');
  assert.equal(resposta.status, 200, await resposta.text());
  const endereco = (await servidor.pedir('GET', '/api/config')).corpo.logo_da_clinica;
  const imagem = await fetch(servidor.base + endereco);
  assert.equal(imagem.headers.get('content-type'), 'image/svg+xml; charset=utf-8');
  assert.match(imagem.headers.get('content-security-policy'), /sandbox/);
  assert.match(imagem.headers.get('content-security-policy'), /script-src 'none'|default-src 'none'/);
  assert.equal(await imagem.text(), SVG_LIMPO);
});

test('logo em SVG: recusa script, eventos, links externos, conteúdo embutido e entidades', async () => {
  const perigosos = [
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>',
    '<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"><text>x</text></a></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://exemplo.com/rastreio.png"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><body xmlns="http://www.w3.org/1999/xhtml"/></foreignObject></svg>',
    '<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY a "aaaa">]><svg xmlns="http://www.w3.org/2000/svg">&a;</svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><style>@import url(https://exemplo.com/x.css);</style></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg"><set attributeName="href" to="javascript:alert(1)"/></svg>',
    '<html><body>não é svg</body></html>',
  ];
  for (const svg of perigosos) assert.equal((await enviarLogo(svg, 'image/svg+xml')).status, 400, svg);
});

test('logo em SVG exportado pelo Illustrator (com DOCTYPE simples e comentário) é aceito', async () => {
  const doIllustrator = '<?xml version="1.0" encoding="utf-8"?>\n<!-- Generator: Adobe Illustrator 27.0 -->\n'
    + '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n'
    + '<svg version="1.1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>\n';
  assert.equal((await enviarLogo(doIllustrator, 'image/svg+xml')).status, 200);
});

/** Outro PNG válido (2×1 px): o logo próprio de uma tela, diferente do geral. */
const PNG_DA_TV = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAADklEQVR4nGP4z8AAQv8BD/kD/YURmXYAAAAASUVORK5CYII=', 'base64');

test('logo por tela: a tela com logo próprio usa o dela; as outras usam o geral', async () => {
  await enviarLogo(PNG, 'image/png');
  assert.equal((await enviarLogo(PNG_DA_TV, 'image/png', token, 'tv')).status, 200);
  const { logo_da_clinica: geral, logos } = (await servidor.pedir('GET', '/api/config')).corpo;
  assert.match(logos.tv, /^\/marca\/logo-da-clinica\/tv\?v=[0-9a-f]+$/);
  assert.deepEqual(Buffer.from(await (await fetch(servidor.base + logos.tv)).arrayBuffer()), PNG_DA_TV);
  for (const tela of ['painel', 'totem', 'inicio', 'impressao', 'celular']) assert.equal(logos[tela], geral, tela);
  const { _logos: proprios } = (await pedir('GET', '/api/admin/config')).corpo;
  assert.deepEqual(Object.keys(proprios.telas), ['tv']);
  // "usar o geral": a TV volta ao logo geral
  assert.equal((await pedir('DELETE', '/api/admin/aparencia/logo?tela=tv')).status, 200);
  assert.equal((await servidor.pedir('GET', '/api/config')).corpo.logos.tv, geral);
  assert.equal((await fetch(`${servidor.base}/marca/logo-da-clinica/tv`)).status, 404);
});

test('logo por tela: tela desconhecida é recusada, e o SVG passa pela mesma conferência', async () => {
  assert.equal((await enviarLogo(PNG, 'image/png', token, 'cozinha')).status, 400);
  assert.equal((await enviarLogo('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>', 'image/svg+xml', token, 'totem')).status, 400);
  assert.equal((await fetch(`${servidor.base}/marca/logo-da-clinica/..%2F..%2Fssc.db`)).status, 404);
});

test('nome por tela: a tela com nome próprio usa o dela; vazio volta ao nome geral', async () => {
  await pedir('PUT', '/api/admin/config', { nome_clinica: 'Clínica Vida Plena', nome_tv: 'Clínica Vida - Recepção', nome_impressao: 'Clínica Vida Plena Ltda.', nome_celular: 'Vida Plena' });
  const { nome_clinica: geral, nomes } = (await servidor.pedir('GET', '/api/config')).corpo;
  assert.equal(geral, 'Clínica Vida Plena');
  assert.deepEqual(nomes, {
    painel: 'Clínica Vida Plena', tv: 'Clínica Vida - Recepção', totem: 'Clínica Vida Plena', inicio: 'Clínica Vida Plena', impressao: 'Clínica Vida Plena Ltda.', celular: 'Vida Plena',
  });
  await pedir('PUT', '/api/admin/config', { nome_tv: '   ' });
  assert.equal((await servidor.pedir('GET', '/api/config')).corpo.nomes.tv, 'Clínica Vida Plena');
  assert.equal((await pedir('PUT', '/api/admin/config', { nome_totem: 'x'.repeat(81) })).status, 200, 'nome longo é cortado em 80, como o geral');
  assert.equal((await servidor.pedir('GET', '/api/config')).corpo.nomes.totem.length, 80);
});

test('"Sem nome": a tela marcada não mostra nome; as outras seguem normais', async () => {
  await pedir('PUT', '/api/admin/config', { nome_clinica: 'Clínica Vida Plena', nome_totem: '', nomes_ocultos: 'tv,impressao,celular' });
  const { nomes } = (await servidor.pedir('GET', '/api/config')).corpo;
  assert.equal(nomes.tv, '');
  assert.equal(nomes.impressao, '');
  assert.equal(nomes.celular, '');
  assert.equal(nomes.totem, 'Clínica Vida Plena');
  assert.equal((await pedir('PUT', '/api/admin/config', { nomes_ocultos: 'tv,cozinha' })).status, 400);
  await pedir('PUT', '/api/admin/config', { nomes_ocultos: '' });
  assert.equal((await servidor.pedir('GET', '/api/config')).corpo.nomes.tv, 'Clínica Vida Plena');
});
