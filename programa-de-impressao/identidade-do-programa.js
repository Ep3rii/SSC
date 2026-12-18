// O id e o segredo deste computador, criados na primeira vez e guardados na pasta de dados do programa,
// com o último endereço do servidor e o certificado da clínica fixado no pareamento (2.42). O servidor guarda só o
// hash do segredo. Desinstalar o programa apaga tudo: é o jeito de parear com outro servidor.
/** @import { IdentidadeDoPrograma } from './conexao-com-o-servidor' */
const { randomBytes, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ARQUIVO = 'programa.json';

/** @typedef {IdentidadeDoPrograma & { servidor: string | null, autoridade: string | null }} DadosGuardados */

/** @param {string} pasta @returns {DadosGuardados} */
function carregarIdentidade(pasta) {
  const arquivo = path.join(pasta, ARQUIVO);
  if (fs.existsSync(arquivo)) {
    const guardados = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
    if (guardados.id && guardados.segredo) {
      return { id: guardados.id, segredo: guardados.segredo, servidor: guardados.servidor ?? null, autoridade: guardados.autoridade ?? null };
    }
  }
  const nova = { id: randomUUID(), segredo: randomBytes(32).toString('hex'), servidor: null, autoridade: null };
  guardarIdentidade(pasta, nova);
  return nova;
}

/** @param {string} pasta @param {DadosGuardados} dados @returns {void} */
function guardarIdentidade(pasta, dados) {
  fs.mkdirSync(pasta, { recursive: true });
  fs.writeFileSync(path.join(pasta, ARQUIVO), JSON.stringify(dados, null, 2), { mode: 0o600 });
}

module.exports = { carregarIdentidade, guardarIdentidade };
