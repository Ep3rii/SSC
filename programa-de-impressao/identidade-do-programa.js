// O id e o segredo deste computador, criados na primeira vez e guardados na pasta de dados do programa,
// com o último endereço do servidor e o certificado da clínica fixado no pareamento (2.42). O servidor guarda só o
// hash do segredo. Desinstalar o programa apaga tudo: é o jeito de parear com outro servidor.
/** @import { IdentidadeDoPrograma } from './conexao-com-o-servidor' */
const { randomBytes, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ARQUIVO = 'programa.json';

/** @typedef {IdentidadeDoPrograma & { servidor: string | null, autoridade: string | null }} DadosGuardados */

/**
 * Um programa.json corrompido (computador desligado no meio da gravação, disco com defeito) não derruba o programa:
 * ele é guardado à parte, para o suporte, e o computador recomeça com outra identidade (aparece de novo no painel,
 * aguardando aprovação).
 * @param {string} pasta @param {(arquivoGuardado: string) => void} [aoAcharCorrompido] para o registro do programa
 * @returns {DadosGuardados}
 */
function carregarIdentidade(pasta, aoAcharCorrompido = () => {}) {
  const arquivo = path.join(pasta, ARQUIVO);
  const guardados = lerGuardados(arquivo);
  if (guardados?.id && guardados.segredo) {
    return { id: guardados.id, segredo: guardados.segredo, servidor: guardados.servidor ?? null, autoridade: guardados.autoridade ?? null };
  }
  if (fs.existsSync(arquivo)) {
    const guardado = `${arquivo}.corrompido-${Date.now()}`;
    fs.renameSync(arquivo, guardado);
    aoAcharCorrompido(guardado);
  }
  const nova = { id: randomUUID(), segredo: randomBytes(32).toString('hex'), servidor: null, autoridade: null };
  guardarIdentidade(pasta, nova);
  return nova;
}

/** @param {string} arquivo @returns {Partial<DadosGuardados> | null} null se não existe ou não é um JSON */
function lerGuardados(arquivo) {
  try {
    return JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  } catch {
    return null;
  }
}

/** @param {string} pasta @param {DadosGuardados} dados @returns {void} */
function guardarIdentidade(pasta, dados) {
  fs.mkdirSync(pasta, { recursive: true });
  // grava ao lado e troca de uma vez: um desligamento no meio não deixa o arquivo pela metade
  const final = path.join(pasta, ARQUIVO);
  fs.writeFileSync(`${final}.novo`, JSON.stringify(dados, null, 2), { mode: 0o600 });
  fs.renameSync(`${final}.novo`, final);
}

module.exports = { carregarIdentidade, guardarIdentidade };
