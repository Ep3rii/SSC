/** @import { Ambiente } from '../tipos' */
const fs = require('node:fs');
const path = require('node:path');
const { version: versao } = require('../../package.json');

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

/**
 * SSC_URL_DE_ATUALIZACAO troca o endereço (os testes usam um servidor local); "desligado" desliga de vez.
 * @param {NodeJS.ProcessEnv} variaveis
 * @returns {string | null}
 */
function lerEnderecoDeAtualizacao(variaveis) {
  const endereco = variaveis.SSC_URL_DE_ATUALIZACAO ?? ULTIMA_VERSAO_PUBLICADA;
  return endereco && endereco !== 'desligado' ? endereco : null;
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
    enderecoDeAtualizacao: lerEnderecoDeAtualizacao(variaveis),
  };
}

module.exports = { lerAmbiente, RAIZ_DO_PROJETO };
