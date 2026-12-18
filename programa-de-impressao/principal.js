// SSC Impressão do Totem: o programa que roda no computador do totem (serviço do Windows ou do systemd).
// Acha o servidor do SSC na rede, aparece no painel para ser aprovado e imprime as senhas pelo driver da impressora.
// Desde a 2.42 fixa o certificado da clínica no primeiro contato e fala com o servidor só por HTTPS (canal-do-servidor.js).
// Variáveis opcionais: SSC_SERVIDOR (ex.: http://192.168.0.10:3000, sem busca), SSC_PORTAS_DO_SERVIDOR (ex.: 3000,8080)
// e SSC_IMPRESSAO_DADOS (pasta do id e do segredo).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { prepararCanal, servidorConfere } = require('./canal-do-servidor');
const { executar, executarPowershell } = require('./comandos-do-sistema');
const { ConexaoComOServidor } = require('./conexao-com-o-servidor');
const { encontrarOServidor, enderecosParaProcurar } = require('./encontrar-o-servidor');
const { carregarIdentidade, guardarIdentidade } = require('./identidade-do-programa');
const { ImpressorasDoLinux } = require('./impressoras-do-linux');
const { ImpressorasDoWindows } = require('./impressoras-do-windows');
const { manterConectado } = require('./manter-conectado');

const NO_WINDOWS = process.platform === 'win32';
const PASTA_DE_DADOS = process.env.SSC_IMPRESSAO_DADOS
  || (NO_WINDOWS ? path.join(process.env.ProgramData || 'C:\\ProgramData', 'SSC-Impressao') : '/var/lib/ssc-impressao');
const PORTAS = (process.env.SSC_PORTAS_DO_SERVIDOR || '3000').split(',').map(Number).filter((porta) => porta > 0 && porta < 65536);
/** O empacotamento grava a versão em versao.txt, ao lado deste arquivo. */
const VERSAO = fs.existsSync(path.join(__dirname, 'versao.txt')) ? fs.readFileSync(path.join(__dirname, 'versao.txt'), 'utf8').trim() : 'dev';

/** @import { Registro } from './programa-de-impressao' */

/** Uma linha JSON por evento: o WinSW e o journald guardam a saída. Nunca registra o segredo. @type {Registro} */
const registro = {
  info: (evento, campos = {}) => process.stdout.write(`${JSON.stringify({ quando: new Date().toISOString(), evento, ...campos })}\n`),
  erro: (evento, campos = {}) => process.stderr.write(`${JSON.stringify({ quando: new Date().toISOString(), evento, ...campos })}\n`),
};

/** @param {number} ms @returns {Promise<void>} */
const esperar = (ms) => new Promise((pronto) => { setTimeout(pronto, ms); });

const impressoras = NO_WINDOWS
  ? new ImpressorasDoWindows({ executarPowershell, pastaTemporaria: os.tmpdir() })
  : new ImpressorasDoLinux({ executar, esperar });
const identidade = carregarIdentidade(PASTA_DE_DADOS, (guardado) => registro.erro('identidade_corrompida', { guardado, efeito: 'nova identidade: aprove de novo no painel' }));

/** @returns {Promise<string | null>} */
async function procurarServidor() {
  if (process.env.SSC_SERVIDOR) return process.env.SSC_SERVIDOR.replace(/\/+$/, '');
  const ips = Object.values(os.networkInterfaces()).flat().filter((rede) => rede && rede.family === 'IPv4' && !rede.internal).map((rede) => rede?.address ?? '');
  const enderecos = enderecosParaProcurar({ salvo: identidade.servidor, ips, portas: PORTAS });
  const achado = await encontrarOServidor(enderecos, (endereco) => servidorConfere(endereco, identidade.autoridade));
  if (achado && achado !== identidade.servidor) {
    identidade.servidor = achado;
    guardarIdentidade(PASTA_DE_DADOS, identidade);
    registro.info('servidor_encontrado', { servidor: achado });
  }
  return achado;
}

/** @param {string} endereco @returns {Promise<ConexaoComOServidor>} pelo canal seguro, fixando o certificado no primeiro contato */
async function criarConexao(endereco) {
  const canal = await prepararCanal(endereco, identidade.autoridade);
  if (canal.nova) {
    identidade.autoridade = canal.autoridade;
    guardarIdentidade(PASTA_DE_DADOS, identidade);
    registro.info('pareado_com_o_servidor', { servidor: endereco, conexao: canal.base });
  }
  if (!canal.autoridade) registro.info('conexao_sem_criptografia', { servidor: endereco, motivo: 'HTTPS automático desligado no servidor' });
  return new ConexaoComOServidor({ endereco: canal.base, identidade, pedir: canal.pedir });
}

registro.info('programa_iniciado', { versao: VERSAO, computador: os.hostname(), pareado: Boolean(identidade.autoridade) });
manterConectado({
  procurarServidor,
  criarConexao,
  informacoes: async () => ({ computador: os.hostname(), sistema: NO_WINDOWS ? 'windows' : 'linux', versao: VERSAO, impressoras: await impressoras.listar() }),
  impressoras, registro, esperar, ativo: () => true,
});
