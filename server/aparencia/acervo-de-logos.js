/** @import { DadosDoLogo } from '../tipos' */
const fs = require('node:fs');
const path = require('node:path');

/** Nome de um arquivo do acervo: o hash curto do conteúdo e o formato. Nada mais passa (nem "..", nem barras). */
const NOME_NO_ACERVO = /^[0-9a-f]{12}\.(png|jpeg|webp|svg)$/;

/** @param {DadosDoLogo} dados @returns {string} */
const nomeNoAcervo = ({ versao, formato }) => `${versao}.${formato}`;

/**
 * Cópias dos logos guardados nos perfis de aparência, na pasta de dados (marca/perfis). Cada arquivo tem o
 * nome do próprio conteúdo: dois perfis com o mesmo logo usam a mesma cópia, e trocar o logo atual não
 * mexe nos perfis.
 */
class AcervoDeLogos {
  /** @param {{ pasta: string }} dependencias */
  constructor({ pasta }) {
    this.pasta = pasta;
  }

  /** @param {string} origem o arquivo do logo atual @param {DadosDoLogo} dados @returns {void} */
  guardar(origem, dados) {
    const destino = path.join(this.pasta, nomeNoAcervo(dados));
    if (fs.existsSync(destino)) return;
    fs.mkdirSync(this.pasta, { recursive: true });
    fs.copyFileSync(origem, `${destino}.novo`);
    fs.renameSync(`${destino}.novo`, destino);
  }

  /** @param {DadosDoLogo} dados @returns {string | null} o arquivo, ou null se a cópia sumiu (ex.: banco restaurado de um backup antigo) */
  arquivoDe(dados) {
    return this.arquivoPeloNome(nomeNoAcervo(dados));
  }

  /** @param {string} nome como vem no endereço /marca/perfis/<nome> @returns {string | null} */
  arquivoPeloNome(nome) {
    if (!NOME_NO_ACERVO.test(nome)) return null;
    const arquivo = path.join(this.pasta, nome);
    return fs.existsSync(arquivo) ? arquivo : null;
  }

  /** Apaga as cópias que nenhum perfil usa mais. @param {DadosDoLogo[]} emUso @returns {void} */
  descartarForaDe(emUso) {
    if (!fs.existsSync(this.pasta)) return;
    const usados = new Set(emUso.map(nomeNoAcervo));
    const sobrando = fs.readdirSync(this.pasta).filter((nome) => NOME_NO_ACERVO.test(nome) && !usados.has(nome));
    for (const nome of sobrando) fs.rmSync(path.join(this.pasta, nome), { force: true });
  }
}

module.exports = { AcervoDeLogos, nomeNoAcervo };
