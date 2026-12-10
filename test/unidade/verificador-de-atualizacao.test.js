const assert = require('node:assert/strict');
const { test } = require('node:test');
const { versaoEhMaisNova } = require('../../server/atualizacoes/comparar-versoes');
const { lerUltimaVersaoDoGitHub } = require('../../server/atualizacoes/ultima-versao-no-github');
const { VerificadorDeAtualizacao } = require('../../server/atualizacoes/verificador-de-atualizacao');

/** Resposta de /releases/latest do GitHub, só com o que o SSC usa. */
const RELEASE = {
  tag_name: 'v2.14.0', html_url: 'https://github.com/Ep3rii/SSC/releases/tag/v2.14.0', published_at: '2026-12-20T15:00:00Z',
  body: '## SSC 2.14.0\n\n- Novidade boa',
  assets: [
    { name: 'SSC-Instalador-Windows.exe', browser_download_url: 'https://exemplo/SSC-Instalador-Windows.exe' },
    { name: 'SSC-Linux-x64.run', browser_download_url: 'https://exemplo/SSC-Linux-x64.run' },
    { name: 'SSC-Linux-arm64.run', browser_download_url: 'https://exemplo/SSC-Linux-arm64.run' },
  ],
};

/** Configurações em memória. */
function configuracoesFalsas(valores = {}) {
  const guardados = { verificar_atualizacoes: '1', atualizacao_dispensada: '', ...valores };
  return { lerValor: (chave) => guardados[chave] ?? null, salvarValor: (chave, valor) => { guardados[chave] = valor; }, guardados };
}

/** @param {{ buscar?: () => Promise<any>, configuracoes?: any, plataforma?: string, arquitetura?: string }} [opcoes] */
function criarVerificador({ buscar = async () => lerUltimaVersaoDoGitHub(RELEASE), configuracoes = configuracoesFalsas(), plataforma = 'win32', arquitetura = 'x64' } = {}) {
  let consultas = 0;
  const verificador = new VerificadorDeAtualizacao({
    buscarUltimaVersao: async () => { consultas++; return buscar(); }, versaoAtual: '2.13.0', configuracoes,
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

test('versão nova: aviso com novidades, página e o instalador do sistema deste servidor', async () => {
  const { verificador } = criarVerificador();
  await verificador.verificar();
  const { atual, disponivel, verificadoEm, erro } = verificador.situacao();
  assert.equal(atual, '2.13.0');
  assert.equal(erro, null);
  assert.equal(verificadoEm, '2026-12-21T10:00:00.000Z');
  assert.deepEqual(disponivel, {
    versao: '2.14.0', pagina: RELEASE.html_url, publicadaEm: RELEASE.published_at, novidades: RELEASE.body,
    instalador: { nome: 'SSC-Instalador-Windows.exe', endereco: 'https://exemplo/SSC-Instalador-Windows.exe' },
  });
  const linuxArm = criarVerificador({ plataforma: 'linux', arquitetura: 'arm64' }).verificador;
  await linuxArm.verificar();
  assert.equal(linuxArm.situacao().disponivel?.instalador?.nome, 'SSC-Linux-arm64.run');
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
