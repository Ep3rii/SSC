// Etapa 4: o programa "SSC Impressão do Totem" (programa-de-impressao/), para o computador do totem: um instalador
// do Windows (NSIS, serviço WinSW) e um .run por arquitetura do Linux (serviço systemd). Uma edição só: o programa
// não procura versões novas, e a mesma versão funciona com as duas edições do servidor.
import fs from 'node:fs';
import path from 'node:path';
import { prepararAssinatura } from './assinatura-digital.mjs';
import { executarTar } from './comandos-externos.mjs';
import { compilarComNsis } from './compilar-com-nsis.mjs';
import { avisosComWinsw, termosEmTextoSimples } from './textos-do-windows.mjs';

/** @typedef {import('./tipos-do-empacotamento.mjs').ContextoDoEmpacotamento} ContextoDoEmpacotamento */
/** @typedef {import('./tipos-do-empacotamento.mjs').BaixarNode} BaixarNode */

/** @param {string} versao @returns {string} */
export const nomeDoProgramaWindows = (versao) => `SSC-Impressao-do-Totem-Windows-${versao}.exe`;
/** @param {string} arquitetura @param {string} versao @returns {string} */
export const nomeDoProgramaLinux = (arquitetura, versao) => `SSC-Impressao-do-Totem-Linux-${arquitetura}-${versao}.run`;

/** Os arquivos do programa (sem testes nem tipos) e a versão, que ele mostra no painel. @param {ContextoDoEmpacotamento} contexto @param {string} destino */
function copiarPrograma({ raiz, versao }, destino) {
  const origem = path.join(raiz, 'programa-de-impressao');
  fs.mkdirSync(destino, { recursive: true });
  for (const nome of fs.readdirSync(origem).filter((arquivo) => /\.(js|ps1)$/.test(arquivo))) {
    fs.writeFileSync(path.join(destino, nome), fs.readFileSync(path.join(origem, nome), 'utf8').replace(/\r\n/g, '\n'));
  }
  fs.writeFileSync(path.join(destino, 'versao.txt'), `${versao}\n`);
}

/**
 * Script em sh puro: extrai a carga depois da marca e chama o instalar-impressao.sh (repassa --desinstalar).
 * @param {string} versao @param {string} arquitetura @returns {string}
 */
function cabecalhoDoRun(versao, arquitetura) {
  return [
    '#!/bin/sh',
    `# SSC Impressao do Totem ${versao} - instalador para Linux (${arquitetura})`,
    `# Uso: sudo sh ${nomeDoProgramaLinux(arquitetura, versao)}   (para remover: acrescente --desinstalar)`,
    'set -e',
    'if [ "$(id -u)" -ne 0 ]; then echo "Rode como administrador: sudo sh $0" >&2; exit 1; fi',
    'command -v bash >/dev/null 2>&1 || { echo "O bash e necessario para instalar." >&2; exit 1; }',
    'DIR="$(mktemp -d)"',
    "trap 'rm -rf \"$DIR\"' EXIT",
    "LINHA=\"$(awk '/^__SSC_PACOTE__$/ { print NR + 1; exit }' \"$0\")\"",
    'tail -n +"$LINHA" "$0" | tar -xzf - -C "$DIR"',
    'if [ "$1" = "--desinstalar" ]; then bash "$DIR/instalar-impressao.sh" --desinstalar; else bash "$DIR/instalar-impressao.sh" --local "$DIR"; fi',
    'exit 0',
    '__SSC_PACOTE__',
    '',
  ].join('\n');
}

/** @param {ContextoDoEmpacotamento} contexto @param {string} arquitetura @param {BaixarNode} baixarNode @returns {Promise<void>} */
export async function gerarProgramaLinux(contexto, arquitetura, baixarNode) {
  const { raiz, dist, temp, versao } = contexto;
  const node = await baixarNode(`linux-${arquitetura}.tar.gz`);
  const carga = path.join(temp, `impressao-linux-${arquitetura}`);
  fs.mkdirSync(carga, { recursive: true });
  fs.copyFileSync(node.destino, path.join(carga, node.arquivo));
  copiarPrograma(contexto, path.join(carga, 'programa'));
  fs.writeFileSync(path.join(carga, 'instalar-impressao.sh'), fs.readFileSync(path.join(raiz, 'scripts', 'instalador', 'instalar-impressao.sh'), 'utf8').replace(/\r\n/g, '\n'));
  const pacote = path.join(temp, `carga-impressao-${arquitetura}.tar.gz`);
  executarTar(['-czf', pacote, '-C', carga, '.'], temp);
  const saida = path.join(dist, nomeDoProgramaLinux(arquitetura, versao));
  fs.writeFileSync(saida, Buffer.concat([Buffer.from(cabecalhoDoRun(versao, arquitetura), 'utf8'), fs.readFileSync(pacote)]));
  fs.chmodSync(saida, 0o755);
}

/**
 * Reaproveita o Node e o WinSW já baixados para o instalador do SSC.
 * @param {ContextoDoEmpacotamento} contexto @param {{ pastaDoNode: string, winsw: string, imagem: string }} doServidor
 * @returns {void}
 */
export function gerarProgramaWindows(contexto, { pastaDoNode, winsw, imagem }) {
  const { raiz, temp, versao, registrar } = contexto;
  const pastaDoInstalador = path.join(raiz, 'scripts', 'instalador');
  const pastaDeCompilacao = path.join(temp, 'windows-impressao');
  const carga = path.join(pastaDeCompilacao, 'payload');
  fs.mkdirSync(path.join(carga, 'node'), { recursive: true });
  for (const nome of ['node.exe', 'LICENSE']) fs.copyFileSync(path.join(pastaDoNode, nome), path.join(carga, 'node', nome));
  copiarPrograma(contexto, path.join(carga, 'programa'));
  fs.copyFileSync(winsw, path.join(carga, 'ssc-impressao-servico.exe'));
  fs.copyFileSync(path.join(pastaDoInstalador, 'ssc-impressao-servico.xml'), path.join(carga, 'ssc-impressao-servico.xml'));
  fs.copyFileSync(path.join(pastaDoInstalador, 'ssc.ico'), path.join(carga, 'ssc.ico'));
  for (const nome of ['LICENSE', 'TERMOS-DE-LICENCA.md']) fs.copyFileSync(path.join(raiz, nome), path.join(carga, nome));
  // o programa não usa bibliotecas do npm: os avisos de terceiros são os do Node (na pasta node) e os do WinSW
  fs.writeFileSync(path.join(carga, 'THIRD-PARTY-NOTICES.txt'), avisosComWinsw(`SSC Impressão do Totem ${versao}: avisos de terceiros.\n`));
  for (const nome of ['ssc-impressao.nsi', 'ssc.ico', 'lateral.bmp']) fs.copyFileSync(path.join(pastaDoInstalador, nome), path.join(pastaDeCompilacao, nome));
  fs.writeFileSync(path.join(pastaDeCompilacao, 'termos.txt'), termosEmTextoSimples(fs.readFileSync(path.join(raiz, 'TERMOS-DE-LICENCA.md'), 'utf8')));
  const assinatura = prepararAssinatura({ pastaDeCompilacao, pastaDoInstalador, ambiente: process.env, registrar });
  const compilacoes = [{ script: 'ssc-impressao.nsi', saida: nomeDoProgramaWindows(versao), definicoes: [] }];
  compilarComNsis(contexto, { pastaDeCompilacao, imagem, assinatura, compilacoes, assinarAntes: ['payload/ssc-impressao-servico.exe'] });
}
