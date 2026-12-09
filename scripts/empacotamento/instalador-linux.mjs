// Etapa 2: instaladores offline do Linux (.run = script de extração + pacote colado no fim).
import fs from 'node:fs';
import path from 'node:path';
import { executarTar } from './comandos-externos.mjs';

/** @typedef {import('./tipos-do-empacotamento.mjs').ContextoDoEmpacotamento} ContextoDoEmpacotamento */
/** @typedef {import('./tipos-do-empacotamento.mjs').BaixarNode} BaixarNode */

export const ARQUITETURAS_DO_LINUX = ['x64', 'arm64'];

/** Script em sh puro: acha a linha depois da marca __SSC_PACOTE__ e extrai dali. @param {string} versao @param {string} arquitetura @returns {string} */
function cabecalhoDoRun(versao, arquitetura) {
  return [
    '#!/bin/sh',
    `# SSC ${versao} - instalador offline para Linux (${arquitetura})`,
    `# Uso: sudo sh SSC-Linux-${arquitetura}.run     (instala ou atualiza; os dados sao mantidos)`,
    'set -e',
    'if [ "$(id -u)" -ne 0 ]; then echo "Rode como administrador: sudo sh $0" >&2; exit 1; fi',
    'command -v bash >/dev/null 2>&1 || { echo "O bash e necessario para instalar." >&2; exit 1; }',
    'DIR="$(mktemp -d)"',
    "trap 'rm -rf \"$DIR\"' EXIT",
    "LINHA=\"$(awk '/^__SSC_PACOTE__$/ { print NR + 1; exit }' \"$0\")\"",
    `echo "Extraindo o SSC ${versao}..."`,
    'tail -n +"$LINHA" "$0" | tar -xzf - -C "$DIR"',
    'bash "$DIR/install.sh" --local "$DIR"',
    'exit 0',
    '__SSC_PACOTE__',
    '',
  ].join('\n');
}

/** @param {ContextoDoEmpacotamento} contexto @param {string} arquitetura @param {BaixarNode} baixarNode @returns {Promise<void>} */
export async function gerarInstaladorLinux({ raiz, dist, temp, versao }, arquitetura, baixarNode) {
  const node = await baixarNode(`linux-${arquitetura}.tar.gz`);
  const carga = path.join(temp, `linux-${arquitetura}`);
  fs.mkdirSync(carga, { recursive: true });
  // o tarball oficial do Node vai inteiro: ao ser extraído no Linux, mantém as permissões de execução
  fs.copyFileSync(node.destino, path.join(carga, node.arquivo));
  fs.copyFileSync(path.join(dist, 'ssc-app.tar.gz'), path.join(carga, 'ssc-app.tar.gz'));
  fs.writeFileSync(path.join(carga, 'install.sh'), fs.readFileSync(path.join(raiz, 'install.sh'), 'utf8').replace(/\r\n/g, '\n'));
  const pacote = path.join(temp, `carga-${arquitetura}.tar.gz`);
  executarTar(['-czf', pacote, '-C', carga, '.'], temp);
  const saida = path.join(dist, `SSC-Linux-${arquitetura}.run`);
  fs.writeFileSync(saida, Buffer.concat([Buffer.from(cabecalhoDoRun(versao, arquitetura), 'utf8'), fs.readFileSync(pacote)]));
  fs.chmodSync(saida, 0o755);
}
