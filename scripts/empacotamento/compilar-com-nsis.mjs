// Compila o instalador do Windows com o NSIS dentro do Docker (imagem ssc-empacotador).
// Os arquivos entram e saem do container por tar no stdin/stdout: nada de pastas montadas
// (caminhos com acento quebram no Docker Desktop).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { executarTar } from './comandos-externos.mjs';
import { EDICOES, nomeDoInstaladorWindows } from './edicoes.mjs';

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

/** @typedef {{ script: string, saida: string, definicoes: string[] }} CompilacaoDoNsis */

/**
 * Todas as compilações numa execução só; os instaladores saem num tar pelo stdout.
 * @param {string} versao @param {CompilacaoDoNsis[]} compilacoes @param {string[]} assinarAntes executáveis da carga a assinar
 * @param {boolean} assinar @returns {string}
 */
function comandoNoContainer(versao, compilacoes, assinarAntes, assinar) {
  const assinarCarga = assinar ? assinarAntes.map((arquivo) => `sh assinar.sh ${arquivo} && `).join('') : '';
  const compilar = compilacoes.map(({ script, saida, definicoes }) => ['makensis -V2', `-DVERSAO=${versao}`, ...definicoes.map((definicao) => `-D${definicao}`),
    assinar ? '-DASSINAR' : '', `-DSAIDA=/tmp/saida/${saida}`, script, '>&2'].filter(Boolean).join(' '));
  return `tar -xf - && ${assinarCarga}mkdir -p /tmp/saida && ${compilar.join(' && ')} && tar -cf - -C /tmp/saida .`;
}

/**
 * As duas edições do instalador do SSC.
 * @param {ContextoDoEmpacotamento} contexto
 * @param {{ pastaDeCompilacao: string, imagem: string, assinatura: AssinaturaPreparada }} opcoes
 * @returns {void}
 */
export function compilarInstaladorWindows(contexto, opcoes) {
  const compilacoes = EDICOES.map((edicao) => ({ script: 'ssc.nsi', saida: nomeDoInstaladorWindows(contexto.versao, edicao), definicoes: [`EDICAO=${edicao}`] }));
  compilarComNsis(contexto, { ...opcoes, compilacoes, assinarAntes: ['payload/ssc-servico.exe'] });
}

/**
 * @param {ContextoDoEmpacotamento} contexto
 * @param {{ pastaDeCompilacao: string, imagem: string, assinatura: AssinaturaPreparada, compilacoes: CompilacaoDoNsis[], assinarAntes: string[] }} opcoes
 * @returns {void}
 */
export function compilarComNsis({ dist, temp, versao, registrar }, { pastaDeCompilacao, imagem, assinatura, compilacoes, assinarAntes }) {
  registrar('compilando_instalador', { arquivos: compilacoes.map(({ saida }) => saida).join(', '), ferramenta: 'NSIS no Docker' });
  const entrada = path.join(temp, 'instalador-entrada.tar');
  executarTar(['-cf', entrada, '-C', pastaDeCompilacao, '.'], temp);
  const saida = path.join(temp, 'instaladores-windows.tar');
  const descritor = fs.openSync(saida, 'w');
  try {
    execFileSync('docker', ['run', '-i', '--rm', ...assinatura.argumentosDoDocker, imagem, 'sh', '-c', comandoNoContainer(versao, compilacoes, assinarAntes, assinatura.ligada)],
      { input: fs.readFileSync(entrada), stdio: ['pipe', descritor, 'inherit'], maxBuffer: 1 << 30 });
  } finally {
    fs.closeSync(descritor);
    fs.rmSync(path.join(pastaDeCompilacao, 'assinatura'), { recursive: true, force: true });
    fs.rmSync(entrada, { force: true });
  }
  executarTar(['-xf', saida, '-C', dist], temp);
  fs.rmSync(saida, { force: true });
  for (const { saida: nome } of compilacoes) {
    const tamanho = fs.existsSync(path.join(dist, nome)) ? fs.statSync(path.join(dist, nome)).size : 0;
    if (tamanho < TAMANHO_MINIMO_DO_INSTALADOR) throw new Error(`o instalador ${nome} está incompleto: ${tamanho} bytes, esperado ao menos ${TAMANHO_MINIMO_DO_INSTALADOR}`);
  }
}
