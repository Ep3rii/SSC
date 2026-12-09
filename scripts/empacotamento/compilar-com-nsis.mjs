// Compila o instalador do Windows com o NSIS dentro do Docker (imagem ssc-empacotador).
// Os arquivos entram e saem do container por tar no stdin/stdout: nada de pastas montadas
// (caminhos com acento quebram no Docker Desktop).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { executarTar } from './comandos-externos.mjs';

/** @typedef {import('./tipos-do-empacotamento.mjs').ContextoDoEmpacotamento} ContextoDoEmpacotamento */
/** @typedef {import('./tipos-do-empacotamento.mjs').AssinaturaPreparada} AssinaturaPreparada */

/** Abaixo disso o makensis falhou sem avisar e só o começo do arquivo saiu. */
const TAMANHO_MINIMO_DO_INSTALADOR = 1 << 20;

/**
 * Dockerfile pelo stdin, sem contexto de build. A tag leva o hash do Dockerfile,
 * então a imagem é recriada sozinha quando ele muda.
 * @param {string} pastaDoInstalador @param {ContextoDoEmpacotamento['registrar']} registrar @returns {string} a tag da imagem
 */
export function garantirImagemDoEmpacotador(pastaDoInstalador, registrar) {
  const dockerfile = fs.readFileSync(path.join(pastaDoInstalador, 'Dockerfile'));
  const imagem = `ssc-empacotador:${createHash('sha256').update(dockerfile).digest('hex').slice(0, 12)}`;
  try {
    execFileSync('docker', ['image', 'inspect', imagem], { stdio: 'pipe' });
  } catch {
    registrar('criando_imagem_docker', { imagem, conteudo: 'NSIS + jsign' });
    execFileSync('docker', ['build', '-t', imagem, '-'], { input: dockerfile, stdio: ['pipe', 'inherit', 'inherit'] });
  }
  return imagem;
}

/** @param {string} versao @param {boolean} assinar @returns {string} */
function comandoNoContainer(versao, assinar) {
  const assinarServico = assinar ? 'sh assinar.sh payload/ssc-servico.exe && ' : '';
  return `tar -xf - && ${assinarServico}makensis -V2 -DVERSAO=${versao} ${assinar ? '-DASSINAR ' : ''}-DSAIDA=/tmp/saida.exe ssc.nsi >&2 && cat /tmp/saida.exe`;
}

/**
 * @param {ContextoDoEmpacotamento} contexto
 * @param {{ pastaDeCompilacao: string, imagem: string, assinatura: AssinaturaPreparada }} opcoes
 * @returns {void}
 */
export function compilarInstaladorWindows({ dist, temp, versao, registrar }, { pastaDeCompilacao, imagem, assinatura }) {
  registrar('compilando_instalador', { arquivo: 'SSC-Instalador-Windows.exe', ferramenta: 'NSIS no Docker' });
  const entrada = path.join(temp, 'instalador-entrada.tar');
  executarTar(['-cf', entrada, '-C', pastaDeCompilacao, '.'], temp);
  const saida = path.join(dist, 'SSC-Instalador-Windows.exe');
  const descritor = fs.openSync(saida, 'w');
  try {
    execFileSync('docker', ['run', '-i', '--rm', ...assinatura.argumentosDoDocker, imagem, 'sh', '-c', comandoNoContainer(versao, assinatura.ligada)],
      { input: fs.readFileSync(entrada), stdio: ['pipe', descritor, 'inherit'], maxBuffer: 1 << 30 });
  } finally {
    fs.closeSync(descritor);
    fs.rmSync(path.join(pastaDeCompilacao, 'assinatura'), { recursive: true, force: true });
    fs.rmSync(entrada, { force: true });
  }
  const tamanho = fs.statSync(saida).size;
  if (tamanho < TAMANHO_MINIMO_DO_INSTALADOR) throw new Error(`o instalador gerado está incompleto: ${tamanho} bytes, esperado ao menos ${TAMANHO_MINIMO_DO_INSTALADOR}`);
}
