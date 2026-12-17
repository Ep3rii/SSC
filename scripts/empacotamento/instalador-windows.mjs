// Etapa 3: instalador do Windows (.exe, NSIS) com Node.js, aplicação e serviço WinSW embutidos.
import fs from 'node:fs';
import path from 'node:path';
import { baixarConferido, executarTar } from './comandos-externos.mjs';
import { prepararAssinatura } from './assinatura-digital.mjs';
import { compilarInstaladorWindows, garantirImagemDoEmpacotador } from './compilar-com-nsis.mjs';
import { avisosComWinsw, comQuebrasDoWindows, leiaMeDoWindows, termosEmTextoSimples } from './textos-do-windows.mjs';

/** @typedef {import('./tipos-do-empacotamento.mjs').ContextoDoEmpacotamento} ContextoDoEmpacotamento */
/** @typedef {import('./tipos-do-empacotamento.mjs').BaixarNode} BaixarNode */

// WinSW (MIT): o binário oficial da versão fixada, conferido pelo SHA-256 (nunca executado aqui)
const WINSW = {
  url: 'https://github.com/winsw/winsw/releases/download/v2.12.0/WinSW-x64.exe',
  sha256: '05b82d46ad331cc16bdc00de5c6332c1ef818df8ceefcd49c726553209b3a0da',
};

/**
 * O zip oficial do Node é aberto aqui; só o node.exe e a licença vão para a carga.
 * @param {ContextoDoEmpacotamento} contexto @param {BaixarNode} baixarNode @returns {Promise<string>}
 */
export async function prepararNodeDoWindows({ temp }, baixarNode) {
  const { arquivo, destino } = await baixarNode('win-x64.zip');
  const pastaDoZip = path.join(temp, 'node-win');
  fs.mkdirSync(pastaDoZip, { recursive: true });
  executarTar(['-xf', destino], pastaDoZip);
  return path.join(pastaDoZip, arquivo.replace(/\.zip$/, ''));
}

/** @param {ContextoDoEmpacotamento} contexto @returns {Promise<string>} */
export async function baixarWinsw({ temp, registrar }) {
  const destino = path.join(temp, 'WinSW-x64.exe');
  registrar('baixando_winsw', { versao: '2.12.0' });
  await baixarConferido(WINSW.url, destino, WINSW.sha256);
  return destino;
}

/**
 * @param {ContextoDoEmpacotamento} contexto
 * @param {{ carga: string, pastaDoNode: string, winsw: string, pastaDoInstalador: string }} origens
 * @returns {void}
 */
function montarCarga({ raiz, app, versao }, { carga, pastaDoNode, winsw, pastaDoInstalador }) {
  fs.mkdirSync(path.join(carga, 'node'), { recursive: true });
  for (const nome of ['node.exe', 'LICENSE']) fs.copyFileSync(path.join(pastaDoNode, nome), path.join(carga, 'node', nome));
  fs.cpSync(app, path.join(carga, 'app'), { recursive: true });
  fs.copyFileSync(winsw, path.join(carga, 'ssc-servico.exe'));
  fs.copyFileSync(path.join(pastaDoInstalador, 'ssc-servico.xml'), path.join(carga, 'ssc-servico.xml'));
  fs.writeFileSync(path.join(carga, 'rede.ps1'), comQuebrasDoWindows(fs.readFileSync(path.join(pastaDoInstalador, 'rede.ps1'), 'utf8')));
  fs.copyFileSync(path.join(pastaDoInstalador, 'ssc.ico'), path.join(carga, 'ssc.ico'));
  for (const nome of ['LICENSE', 'TERMOS-DE-LICENCA.md']) fs.copyFileSync(path.join(raiz, nome), path.join(carga, nome));
  fs.writeFileSync(path.join(carga, 'THIRD-PARTY-NOTICES.txt'), avisosComWinsw(fs.readFileSync(path.join(app, 'THIRD-PARTY-NOTICES.txt'), 'utf8')));
  fs.writeFileSync(path.join(carga, 'LEIA-ME.txt'), leiaMeDoWindows(versao));
}

/**
 * Script, ícone e termos (página de licença) ficam ao lado da carga.
 * @param {string} raiz @param {string} pastaDeCompilacao @param {string} pastaDoInstalador @returns {void}
 */
function copiarArquivosDoNsis(raiz, pastaDeCompilacao, pastaDoInstalador) {
  for (const nome of ['ssc.nsi', 'pagina-aparencia.nsh', 'pagina-portas.nsh', 'pagina-instalacao-limpa.nsh', 'ssc.ico', 'lateral.bmp']) fs.copyFileSync(path.join(pastaDoInstalador, nome), path.join(pastaDeCompilacao, nome));
  fs.writeFileSync(path.join(pastaDeCompilacao, 'termos.txt'), termosEmTextoSimples(fs.readFileSync(path.join(raiz, 'TERMOS-DE-LICENCA.md'), 'utf8')));
}

/**
 * @param {ContextoDoEmpacotamento} contexto @param {BaixarNode} baixarNode
 * @returns {Promise<{ pastaDoNode: string, winsw: string, imagem: string }>} o que o instalador do programa de impressão reaproveita
 */
export async function gerarInstaladorWindows(contexto, baixarNode) {
  const { raiz, temp, registrar } = contexto;
  const pastaDoInstalador = path.join(raiz, 'scripts', 'instalador');
  const pastaDeCompilacao = path.join(temp, 'windows');
  const pastaDoNode = await prepararNodeDoWindows(contexto, baixarNode);
  const winsw = await baixarWinsw(contexto);
  montarCarga(contexto, { carga: path.join(pastaDeCompilacao, 'payload'), pastaDoNode, winsw, pastaDoInstalador });
  copiarArquivosDoNsis(raiz, pastaDeCompilacao, pastaDoInstalador);
  const imagem = garantirImagemDoEmpacotador(pastaDoInstalador, registrar);
  const assinatura = prepararAssinatura({ pastaDeCompilacao, pastaDoInstalador, ambiente: process.env, registrar });
  compilarInstaladorWindows(contexto, { pastaDeCompilacao, imagem, assinatura });
  return { pastaDoNode, winsw, imagem };
}
