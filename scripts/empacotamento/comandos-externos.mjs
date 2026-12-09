// Programas externos do empacotamento (tar, npm, docker) e downloads conferidos pelo SHA-256.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const NO_WINDOWS = process.platform === 'win32';
// no Windows, usa o tar do sistema (bsdtar, que também abre e cria .zip), não o do Git
const CAMINHO_DO_TAR = NO_WINDOWS ? path.join(process.env.SystemRoot || 'C:/Windows', 'System32', 'tar.exe') : 'tar';

/** @param {string[]} argumentos @param {string} pasta @returns {void} */
export function executarTar(argumentos, pasta) {
  execFileSync(CAMINHO_DO_TAR, argumentos, { cwd: pasta, stdio: 'inherit' });
}

/** @param {string[]} argumentos @param {string} pasta @returns {void} */
export function executarNpm(argumentos, pasta) {
  execFileSync(NO_WINDOWS ? 'npm.cmd' : 'npm', argumentos, { cwd: pasta, stdio: 'inherit', shell: NO_WINDOWS });
}

/** O Docker só compila o instalador do Windows; sem ele, os pacotes do Linux saem mesmo assim. @returns {boolean} */
export function dockerDisponivel() {
  try {
    execFileSync('docker', ['version', '--format', '{{.Server.Version}}'], { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

/** @param {string} caminho @returns {string} */
export const sha256DoArquivo = (caminho) => createHash('sha256').update(fs.readFileSync(caminho)).digest('hex');

/** @param {string} url @returns {Promise<Response>} */
async function pedirComSucesso(url) {
  const resposta = await fetch(url);
  if (!resposta.ok) throw new Error(`download falhou: ${url} respondeu ${resposta.status}, esperado 2xx`);
  return resposta;
}

/** @param {string} url @returns {Promise<string>} */
export const baixarTexto = async (url) => (await pedirComSucesso(url)).text();

/**
 * Baixa e confere o SHA-256; arquivo divergente interrompe o empacotamento.
 * @param {string} url @param {string} destino @param {string} shaEsperado @returns {Promise<void>}
 */
export async function baixarConferido(url, destino, shaEsperado) {
  fs.writeFileSync(destino, Buffer.from(await (await pedirComSucesso(url)).arrayBuffer()));
  const shaRecebido = sha256DoArquivo(destino);
  if (shaRecebido !== shaEsperado) throw new Error(`SHA-256 de ${path.basename(destino)} não confere: recebido ${shaRecebido}, esperado ${shaEsperado}`);
}
