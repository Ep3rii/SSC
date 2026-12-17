// Os comandos que o programa roda: o PowerShell no Windows (scripts ao lado deste arquivo) e o CUPS no Linux.
const { execFile, spawn } = require('node:child_process');
const path = require('node:path');

/** Uma impressão (PowerShell iniciando + driver + espera da fila de até 15 s) cabe nisso com folga. */
const PRAZO_DO_COMANDO_MS = 40_000;

/** @param {string} script nome do .ps1 nesta pasta @param {string[]} argumentos @returns {Promise<string>} a saída */
function executarPowershell(script, argumentos) {
  const parametros = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, script), ...argumentos];
  return new Promise((resolver, rejeitar) => {
    execFile('powershell.exe', parametros, { windowsHide: true, timeout: PRAZO_DO_COMANDO_MS, encoding: 'utf8' }, (erro, saida, erros) => {
      if (erro) rejeitar(new Error(`${script} falhou: ${(erros || erro.message).trim().slice(0, 300)}`));
      else resolver(saida);
    });
  });
}

/**
 * @param {string} comando @param {string[]} argumentos @param {Buffer} [entrada] vai pelo stdin (o PDF para o lp)
 * @returns {Promise<string>} a saída; um código de saída diferente de 0 rejeita com a mensagem do comando
 */
function executar(comando, argumentos, entrada) {
  return new Promise((resolver, rejeitar) => {
    const processo = spawn(comando, argumentos, { timeout: PRAZO_DO_COMANDO_MS });
    let saida = '';
    let erros = '';
    processo.stdout.on('data', (trecho) => { saida += trecho; });
    processo.stderr.on('data', (trecho) => { erros += trecho; });
    processo.on('error', rejeitar);
    processo.on('close', (codigo) => (codigo === 0 ? resolver(saida) : rejeitar(new Error(`${comando} saiu com ${codigo}: ${erros.trim().slice(0, 300)}`))));
    processo.stdin.end(entrada);
  });
}

module.exports = { executar, executarPowershell };
