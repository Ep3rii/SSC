// Registra o aceite dos Termos de Licença de Uso. Os instaladores chamam este programa com o Node do próprio SSC,
// depois que a pessoa aceitou os Termos (Windows: página "Aceito"; Linux: pergunta ou SSC_ACEITAR_TERMOS=1):
//   node registrar-aceite-dos-termos.js --pasta-de-dados <pasta> --usuario <quem instalou> --forma <como aceitou>
// A versão dos Termos vem do TERMOS-DE-LICENCA.md desta instalação.
const fs = require('node:fs');
const path = require('node:path');
const { version: versaoDoSsc } = require('../../package.json');
const { blocoDoAceite, versaoDosTermos } = require('./aceite-dos-termos');

const ARQUIVO_DOS_TERMOS = path.join(__dirname, '..', '..', 'TERMOS-DE-LICENCA.md');
const TAMANHO_MAXIMO = 120;

/** @param {string[]} argumentos @param {string} nome @returns {string} */
function valorDo(argumentos, nome) {
  const posicao = argumentos.indexOf(nome);
  return posicao >= 0 ? String(argumentos[posicao + 1] ?? '').trim().slice(0, TAMANHO_MAXIMO) : '';
}

/** @param {string[]} argumentos @returns {void} */
function principal(argumentos) {
  const pastaDeDados = valorDo(argumentos, '--pasta-de-dados');
  if (!pastaDeDados) throw new Error(`Falta --pasta-de-dados <pasta>; recebido: ${argumentos.join(' ') || '(nada)'}.`);
  const versao = versaoDosTermos(fs.readFileSync(ARQUIVO_DOS_TERMOS, 'utf8'));
  if (!versao) throw new Error(`Linha "Versão dos termos: X.Y" não encontrada em ${ARQUIVO_DOS_TERMOS}.`);
  fs.mkdirSync(pastaDeDados, { recursive: true });
  const bloco = blocoDoAceite({
    versaoDosTermos: versao, quando: new Date(), versaoDoSsc,
    usuario: valorDo(argumentos, '--usuario') || '(não informado)', forma: valorDo(argumentos, '--forma') || '(não informada)',
  });
  fs.appendFileSync(path.join(pastaDeDados, 'termos-aceitos.txt'), bloco, { mode: 0o600 });
  process.stdout.write(`Aceite dos Termos de Licença de Uso ${versao} registrado.\n`);
}

try {
  principal(process.argv.slice(2));
} catch (erro) {
  process.stderr.write(`${erro instanceof Error ? erro.message : String(erro)}\n`);
  process.exitCode = 1;
}
