const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { ServidorDeTeste } = require('../apoio/servidor-de-teste');

const servidor = new ServidorDeTeste(4175);
let token = '';
/** @type {Record<string, number>} */
const locais = {};
const pedir = (metodo, caminho, corpo) => servidor.pedir(metodo, caminho, { token, corpo });
/** O totem recusa dois toques em menos de 1,5 s do mesmo aparelho (toque duplo): espera antes de cada emissão. */
const emitirNoTotem = async (corpo = {}) => {
  await new Promise((pronto) => { setTimeout(pronto, 1600); });
  return servidor.pedir('POST', '/api/totem/senha', { corpo });
};
/** @param {string} endereco @returns {string} o token do link do QR */
const tokenDoLink = (endereco) => new URL(endereco).searchParams.get('s') ?? '';
const acompanhar = (tokenDaSenha) => servidor.pedir('GET', `/api/fila/${tokenDaSenha}`);

before(async () => {
  await servidor.iniciar();
  token = await servidor.entrarComoAdmin();
  await servidor.cadastrarLocaisDeExemplo(token);
  for (const local of (await pedir('GET', '/api/locais')).corpo) locais[local.nome] = local.id;
});
after(() => servidor.parar());

test('QR desligado (padrão): a senha do totem não traz o link de acompanhamento', async () => {
  const { corpo } = await emitirNoTotem();
  assert.equal(corpo.acompanhar, null);
  assert.equal((await pedir('GET', '/api/admin/config')).corpo.totem_qr, '0');
});

test('QR ligado: a senha traz o endereço para o celular e o QR em SVG; sem endereço configurado, usa o IP do servidor', async () => {
  await pedir('PUT', '/api/admin/config', { totem_qr: '1', wifi_paciente: 'Clínica Sol Visitantes' });
  const { corpo } = await emitirNoTotem();
  assert.match(corpo.acompanhar.endereco, /^http:\/\/[^/]+:\d+\/fila\/\?s=[A-Za-z0-9_-]{22}$/);
  assert.match(corpo.acompanhar.qr_svg, /^<svg[\s\S]*<\/svg>$/);
  assert.equal(corpo.acompanhar.wifi, 'Clínica Sol Visitantes');
  await pedir('PUT', '/api/admin/config', { endereco_celular: 'http://ssc.clinica.local:8080' });
  const comEndereco = (await emitirNoTotem()).corpo;
  assert.match(comEndereco.acompanhar.endereco, /^http:\/\/ssc\.clinica\.local:8080\/fila\/\?s=/);
});

test('recusa endereço para o celular que não seja http(s)', async () => {
  for (const ruim of ['javascript:alert(1)', 'ftp://x', 'http://a b', `http://${'a'.repeat(130)}`]) {
    assert.equal((await pedir('PUT', '/api/admin/config', { endereco_celular: ruim })).status, 400, ruim);
  }
});

test('a página do celular acompanha a senha: aguardando, chamada, encaminhada ao consultório e concluída', async () => {
  await pedir('PUT', '/api/admin/config', { endereco_celular: '' });
  // uma senha antes da minha, emitida pelo painel (contingência da recepção)
  const [normal] = (await pedir('GET', '/api/tipos-de-senha')).corpo;
  const primeira = (await pedir('POST', '/api/senhas', { fila: 'recepcao', tipo_id: normal.id })).corpo;
  const minha = (await emitirNoTotem()).corpo;
  const meuToken = tokenDoLink(minha.acompanhar.endereco);

  let situacao = (await acompanhar(meuToken)).corpo;
  assert.equal(situacao.codigo, minha.codigo);
  assert.equal(situacao.situacao, 'aguardando');
  assert.ok(situacao.a_frente >= 1, 'há senhas antes da minha');
  assert.equal(typeof situacao.espera_media_min, 'number');

  // chama todas até a minha, no Guichê 2
  for (let codigo = '', vezes = 0; codigo !== minha.codigo; vezes += 1) {
    assert.ok(vezes < 20, 'a minha senha nunca foi chamada');
    codigo = (await pedir('POST', '/api/senhas/proxima', { local_id: locais['Guichê 2'] })).corpo.codigo;
  }
  situacao = (await acompanhar(meuToken)).corpo;
  assert.equal(situacao.situacao, 'chamada');
  assert.equal(situacao.local, 'Guichê 2');
  assert.equal(situacao.chamadas, 1);
  assert.equal(primeira.codigo === situacao.codigo, false);

  // rechamada: o número de chamadas sobe, e a página avisa de novo
  const { corpo: senhaDaRecepcao } = await pedir('GET', `/api/senhas?fila=recepcao&status=chamada`);
  const origem = senhaDaRecepcao.find(({ codigo }) => codigo === minha.codigo);
  await pedir('POST', `/api/senhas/${origem.id}/chamar`, { local_id: locais['Guichê 2'] });
  assert.equal((await acompanhar(meuToken)).corpo.chamadas, 2);

  // encaminhada: a página segue a senha do consultório, sem mostrar o nome do paciente
  const encaminhada = (await pedir('POST', '/api/senhas', {
    fila: 'consultorio', paciente: 'Maria da Silva', consultorio_id: locais['Consultório 1'], senha_origem_id: origem.id,
  })).corpo;
  situacao = (await acompanhar(meuToken)).corpo;
  assert.equal(situacao.situacao, 'encaminhada');
  assert.equal(situacao.codigo, encaminhada.codigo);
  assert.equal(situacao.local, 'Consultório 1');
  assert.doesNotMatch(JSON.stringify(situacao), /Maria/);

  await pedir('POST', '/api/senhas/proxima', { local_id: locais['Consultório 1'] });
  assert.equal((await acompanhar(meuToken)).corpo.situacao, 'chamada');
  await pedir('POST', `/api/senhas/${encaminhada.id}/status`, { status: 'finalizada' });
  assert.equal((await acompanhar(meuToken)).corpo.situacao, 'concluida');
});

test('token que não existe e senha de outro dia não valem', async () => {
  assert.equal((await acompanhar('nao-existe-este-token-xx')).status, 404);
  const antiga = (await emitirNoTotem()).corpo;
  const tokenAntigo = tokenDoLink(antiga.acompanhar.endereco);
  servidor.alterarBanco("UPDATE senhas SET data = '2020-01-01' WHERE token_publico = ?", tokenAntigo);
  const { status, corpo } = await acompanhar(tokenAntigo);
  assert.equal(status, 410);
  assert.match(corpo.erro, /não é mais válida/);
});

test('o QR de qualquer endereço do SSC sai em SVG, para o painel mostrar o endereço das TVs', async () => {
  const resposta = await fetch(`${servidor.base}/qr.svg?texto=${encodeURIComponent('http://192.168.0.10:3000/tv/?tela=recepcao')}`);
  assert.equal(resposta.status, 200);
  assert.match(resposta.headers.get('content-type') ?? '', /^image\/svg\+xml/);
  assert.match(await resposta.text(), /^<svg/);
  assert.equal((await fetch(`${servidor.base}/qr.svg?texto=${'x'.repeat(400)}`)).status, 400);
});
