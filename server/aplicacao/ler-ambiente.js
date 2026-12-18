/** @import { Ambiente, EdicaoDoSsc } from '../tipos' */
const fs = require('node:fs');
const path = require('node:path');
const { version: versao } = require('../../package.json');
const { CHAVE_PUBLICA_DAS_VERSOES } = require('../atualizacoes/assinatura-das-versoes');

const RAIZ_DO_PROJETO = path.join(__dirname, '..', '..');
const TELAS_COM_PORTA_DEDICADA = [['PORTA_PAINEL', 'painel'], ['PORTA_TV', 'tv'], ['PORTA_TOTEM', 'totem']];

/** Certificado próprio da clínica, em vez do automático. @param {NodeJS.ProcessEnv} variaveis @returns {Ambiente['tlsProprio']} */
function lerTlsProprio({ SSC_TLS_CERT: arquivoDoCertificado, SSC_TLS_KEY: arquivoDaChave }) {
  if (!arquivoDoCertificado || !arquivoDaChave) return null;
  return { cert: fs.readFileSync(arquivoDoCertificado), key: fs.readFileSync(arquivoDaChave) };
}

/**
 * O instalador do Windows deixa o rede.ps1 em C:\SSC, ao lado da pasta app: só lá o painel muda a rede.
 * @param {NodeJS.Platform} sistema
 * @returns {string | null}
 */
function localizarScriptDeRede(sistema) {
  const caminho = path.join(RAIZ_DO_PROJETO, '..', 'rede.ps1');
  return sistema === 'win32' && fs.existsSync(caminho) ? caminho : null;
}

/**
 * Como o painel lê e muda a rede do servidor (Configurações › Rede).
 * @param {NodeJS.ProcessEnv} variaveis @param {NodeJS.Platform} sistema
 * @returns {Pick<Ambiente, 'scriptDeRede' | 'redeSimulada' | 'powershell'>}
 */
function lerRedeDoServidor(variaveis, sistema) {
  return {
    scriptDeRede: localizarScriptDeRede(sistema),
    // testes e demonstração: a seção Rede funciona sem mexer na rede de verdade
    redeSimulada: variaveis.SSC_REDE_SIMULADA === '1',
    powershell: path.join(variaveis.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
  };
}

/** Onde o SSC confere se saiu versão nova (as versões publicadas do repositório). */
const ULTIMA_VERSAO_PUBLICADA = 'https://api.github.com/repos/Ep3rii/SSC/releases/latest';
/** De onde o "Atualizar agora" aceita baixar instaladores. */
const ORIGEM_DOS_INSTALADORES = 'https://github.com/Ep3rii/SSC/releases/download/';

/**
 * A edição vem do instalador (SSC_EDICAO no serviço): MN é a manual; sem a variável (npm start), vale a AT.
 * @param {NodeJS.ProcessEnv} variaveis @returns {EdicaoDoSsc}
 */
const lerEdicao = (variaveis) => (variaveis.SSC_EDICAO === 'MN' ? 'MN' : 'AT');

/**
 * SSC_URL_DE_ATUALIZACAO troca o endereço (os testes usam um servidor local); "desligado" desliga de vez.
 * A edição MN nunca consulta a internet.
 * @param {NodeJS.ProcessEnv} variaveis
 * @returns {string | null}
 */
function lerEnderecoDeAtualizacao(variaveis) {
  if (lerEdicao(variaveis) === 'MN') return null;
  const endereco = variaveis.SSC_URL_DE_ATUALIZACAO ?? ULTIMA_VERSAO_PUBLICADA;
  return endereco && endereco !== 'desligado' ? endereco : null;
}

/**
 * Edição e atualizações. Com SSC_URL_DE_ATUALIZACAO (testes), os instaladores vêm do mesmo servidor local;
 * SSC_ATUALIZACAO_SIMULADA=1 baixa e confere de verdade, mas não instala (testes automáticos). A chave das versões
 * só pode ser trocada (SSC_CHAVE_PUBLICA_DAS_VERSOES) junto com o "GitHub" local dos testes: no endereço oficial,
 * vale sempre a do titular.
 * @param {NodeJS.ProcessEnv} variaveis
 * @returns {Pick<Ambiente, 'edicao' | 'enderecoDeAtualizacao' | 'origemDosInstaladores' | 'atualizacaoSimulada' | 'chaveDasVersoes'>}
 */
function lerAtualizacoes(variaveis) {
  const endereco = lerEnderecoDeAtualizacao(variaveis);
  const local = variaveis.SSC_URL_DE_ATUALIZACAO && endereco ? `${new URL(endereco).origin}/` : null;
  return {
    edicao: lerEdicao(variaveis),
    enderecoDeAtualizacao: endereco,
    origemDosInstaladores: local ?? ORIGEM_DOS_INSTALADORES,
    atualizacaoSimulada: variaveis.SSC_ATUALIZACAO_SIMULADA === '1',
    chaveDasVersoes: (local && variaveis.SSC_CHAVE_PUBLICA_DAS_VERSOES) || CHAVE_PUBLICA_DAS_VERSOES,
  };
}

/**
 * Testes: SSC_BUSCA_DE_IMPRESSORAS="127.0.0.1:9101,127.0.0.1:9102" troca os endereços que "Procurar na rede" tenta.
 * @param {NodeJS.ProcessEnv} variaveis @returns {{ endereco: string, porta: number }[] | null}
 */
function lerBuscaDeImpressoras(variaveis) {
  if (!variaveis.SSC_BUSCA_DE_IMPRESSORAS) return null;
  return variaveis.SSC_BUSCA_DE_IMPRESSORAS.split(',').map((item) => {
    const [endereco, porta] = item.trim().split(':');
    return { endereco, porta: Number(porta) || 9100 };
  });
}

/** @param {NodeJS.ProcessEnv} variaveis @param {NodeJS.Platform} [sistema] @returns {Ambiente} */
function lerAmbiente(variaveis, sistema = process.platform) {
  const pastaDeDados = variaveis.SSC_DATA_DIR || path.join(RAIZ_DO_PROJETO, 'data');
  const tlsProprio = lerTlsProprio(variaveis);
  return {
    pastaDeDados,
    pastaDeBackup: variaveis.SSC_BACKUP_DIR || path.join(pastaDeDados, 'backups'),
    diasDeBackup: Math.max(1, Number(variaveis.SSC_BACKUP_DIAS) || 14),
    host: variaveis.HOST || '0.0.0.0',
    porta: Number(variaveis.PORT) || 3000,
    portaHttps: Number(variaveis.SSC_PORTA_HTTPS) || 3443,
    httpsAutomatico: !tlsProprio && variaveis.SSC_HTTPS === 'auto',
    tlsProprio,
    senhaInicial: variaveis.SSC_SENHA_INICIAL || null,
    portasDedicadas: TELAS_COM_PORTA_DEDICADA.map(([variavel, tela]) => ({ tela, porta: Number(variaveis[variavel]) })).filter(({ porta }) => porta),
    versao,
    sistema,
    pastaDoAplicativo: RAIZ_DO_PROJETO,
    ...lerRedeDoServidor(variaveis, sistema),
    ...lerAtualizacoes(variaveis),
    buscaDeImpressoras: lerBuscaDeImpressoras(variaveis),
  };
}

module.exports = { lerAmbiente, RAIZ_DO_PROJETO };
