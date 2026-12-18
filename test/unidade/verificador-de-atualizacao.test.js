const assert = require('node:assert/strict');
const { test } = require('node:test');
const { versaoEhMaisNova } = require('../../server/atualizacoes/comparar-versoes');
const { lerUltimaVersaoDoGitHub } = require('../../server/atualizacoes/ultima-versao-no-github');
const { VerificadorDeAtualizacao, nomeDoInstalador } = require('../../server/atualizacoes/verificador-de-atualizacao');
const { lerAmbiente } = require('../../server/aplicacao/ler-ambiente');

/** Resposta de /releases/latest do GitHub, só com o que o SSC usa. */
const RELEASE = {
  tag_name: 'v2.14.0', html_url: 'https://github.com/Ep3rii/SSC/releases/tag/v2.14.0', published_at: '2026-12-20T15:00:00Z',
  body: '## SSC 2.14.0\n\n- Novidade boa',
  // desde a 2.27.0, cada instalador sai em duas edições: AT (com atualização) e MN (manual)
  assets: ['SSC-Instalador-Windows-2.14.0-AT.exe', 'SSC-Instalador-Windows-2.14.0-MN.exe', 'SSC-Linux-x64-2.14.0-AT.run', 'SSC-Linux-arm64-2.14.0-AT.run']
    .map((name) => ({ name, browser_download_url: `https://exemplo/${name}`, size: 1234, digest: 'sha256:ab12' })),
};

/** Configurações em memória. */
function configuracoesFalsas(valores = {}) {
  const guardados = { verificar_atualizacoes: '1', atualizacao_dispensada: '', ...valores };
  return { lerValor: (chave) => guardados[chave] ?? null, salvarValor: (chave, valor) => { guardados[chave] = valor; }, guardados };
}

/** @param {{ buscar?: () => Promise<any>, configuracoes?: any, plataforma?: string, arquitetura?: string, edicao?: string }} [opcoes] */
function criarVerificador({ buscar = async () => lerUltimaVersaoDoGitHub(RELEASE), configuracoes = configuracoesFalsas(), plataforma = 'win32', arquitetura = 'x64', edicao = 'AT' } = {}) {
  let consultas = 0;
  const verificador = new VerificadorDeAtualizacao({
    buscarUltimaVersao: edicao === 'MN' ? null : async () => { consultas++; return buscar(); }, versaoAtual: '2.13.0', configuracoes, edicao,
    relogio: () => new Date('2026-12-21T10:00:00Z'), logger: { info() {}, erro() {} }, plataforma, arquitetura,
  });
  return { verificador, consultas: () => consultas, configuracoes };
}

test('comparação de versões: número a número, com ou sem "v"', () => {
  assert.equal(versaoEhMaisNova('v2.14.0', '2.13.0'), true);
  assert.equal(versaoEhMaisNova('2.10.0', '2.9.9'), true);
  assert.equal(versaoEhMaisNova('2.13.0', '2.13.0'), false);
  assert.equal(versaoEhMaisNova('2.12.9', '2.13.0'), false);
  assert.equal(versaoEhMaisNova('lixo', '2.13.0'), false);
});

test('edição: SSC_EDICAO=MN é a manual, sem endereço de consulta; qualquer outro valor (ou nenhum) é a AT', () => {
  assert.equal(lerAmbiente({ SSC_EDICAO: 'MN' }).edicao, 'MN');
  assert.equal(lerAmbiente({ SSC_EDICAO: 'MN' }).enderecoDeAtualizacao, null);
  assert.equal(lerAmbiente({}).edicao, 'AT');
  assert.equal(lerAmbiente({ SSC_EDICAO: 'xx' }).edicao, 'AT');
  assert.match(lerAmbiente({}).enderecoDeAtualizacao ?? '', /^https:\/\/api\.github\.com\//);
});

test('nome do instalador: versão e sigla da edição, por sistema', () => {
  assert.equal(nomeDoInstalador('2.27.0', 'AT', 'win32', 'x64'), 'SSC-Instalador-Windows-2.27.0-AT.exe');
  assert.equal(nomeDoInstalador('2.27.0', 'MN', 'linux', 'arm64'), 'SSC-Linux-arm64-2.27.0-MN.run');
  assert.equal(nomeDoInstalador('2.27.0', 'AT', 'darwin', 'arm64'), null);
});

test('edição MN: nunca consulta, nem com a opção ligada nas Configurações', async () => {
  const { verificador, consultas } = criarVerificador({ edicao: 'MN' });
  await verificador.verificar();
  assert.equal(consultas(), 0);
  assert.deepEqual([verificador.situacao().ligado, verificador.situacao().edicao, verificador.situacao().disponivel], [false, 'MN', null]);
});

test('versão nova: aviso com novidades, página e o instalador do sistema deste servidor', async () => {
  const { verificador } = criarVerificador();
  await verificador.verificar();
  const { atual, disponivel, verificadoEm, erro } = verificador.situacao();
  assert.equal(atual, '2.13.0');
  assert.equal(erro, null);
  assert.equal(verificadoEm, '2026-12-21T10:00:00.000Z');
  assert.deepEqual(disponivel, {
    versao: '2.14.0', pagina: RELEASE.html_url, publicadaEm: RELEASE.published_at, novidades: RELEASE.body,
    instalador: { nome: 'SSC-Instalador-Windows-2.14.0-AT.exe', endereco: 'https://exemplo/SSC-Instalador-Windows-2.14.0-AT.exe', tamanho: 1234, sha256: 'ab12' },
    // versão sem o manifesto assinado (anterior à 2.40): o "Atualizar agora" vai recusar
    manifesto: null, assinatura: null, termos: null,
  });
  const linuxArm = criarVerificador({ plataforma: 'linux', arquitetura: 'arm64' }).verificador;
  await linuxArm.verificar();
  assert.equal(linuxArm.situacao().disponivel?.instalador?.nome, 'SSC-Linux-arm64-2.14.0-AT.run');
});

test('mesma versão ou mais antiga: nada a avisar', async () => {
  const { verificador } = criarVerificador({ buscar: async () => lerUltimaVersaoDoGitHub({ ...RELEASE, tag_name: 'v2.13.0' }) });
  await verificador.verificar();
  assert.equal(verificador.situacao().disponivel, null);
});

test('sem internet: guarda o motivo, mantém o último resultado e nunca lança erro', async () => {
  let falhar = false;
  const { verificador } = criarVerificador({ buscar: async () => { if (falhar) throw new Error('fetch failed'); return lerUltimaVersaoDoGitHub(RELEASE); } });
  await verificador.verificar();
  falhar = true;
  await verificador.verificar();
  assert.equal(verificador.situacao().disponivel?.versao, '2.14.0');
  assert.match(verificador.situacao().erro ?? '', /fetch failed/);
});

test('consulta desligada nas Configurações: não acessa a internet', async () => {
  const { verificador, consultas } = criarVerificador({ configuracoes: configuracoesFalsas({ verificar_atualizacoes: '0' }) });
  await verificador.verificar();
  assert.equal(consultas(), 0);
  assert.equal(verificador.situacao().ligado, false);
});

test('"Agora não" esconde só aquela versão', async () => {
  const { verificador } = criarVerificador();
  await verificador.verificar();
  verificador.dispensar('2.14.0');
  assert.equal(verificador.situacao().dispensada, '2.14.0');
});
