const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { ErroHttp } = require('../comum/erro-http');
const { FORMATOS_ACEITOS } = require('../aparencia/logo-da-clinica');

/** Imagens dos avisos: só fotos e cartazes (sem SVG, que é feito para logos). */
const FORMATOS_DA_MIDIA = FORMATOS_ACEITOS.filter(({ formato }) => formato !== 'svg');
const TAMANHO_MAXIMO_BYTES = 2 * 1024 * 1024;
/** Limite da pasta toda: as TVs carregam as imagens pela rede local, e a pasta não entra no backup do banco. */
const TOTAL_MAXIMO_BYTES = 50 * 1024 * 1024;
const NOME_NA_MIDIA = /^[0-9a-f]{12}\.(png|jpeg|webp)$/;

/** Imagens dos avisos das TVs, na pasta de dados (midia-da-tv), com o hash do conteúdo no nome. */
class MidiaDaTv {
  /** @param {{ pasta: string }} dependencias */
  constructor({ pasta }) {
    this.pasta = pasta;
  }

  /** @returns {number} bytes ocupados */
  totalOcupado() {
    if (!fs.existsSync(this.pasta)) return 0;
    return fs.readdirSync(this.pasta).reduce((soma, nome) => soma + fs.statSync(path.join(this.pasta, nome)).size, 0);
  }

  /** @param {Buffer} conteudo @returns {string} o nome guardado, para o aviso */
  guardar(conteudo) {
    if (conteudo.length > TAMANHO_MAXIMO_BYTES) throw new ErroHttp(413, `Imagem grande demais: ${conteudo.length} bytes, máximo ${TAMANHO_MAXIMO_BYTES} (2 MB).`);
    const reconhecido = FORMATOS_DA_MIDIA.find(({ reconhecer }) => reconhecer(conteudo));
    if (!reconhecido) throw new ErroHttp(400, 'Imagem em formato não aceito: envie uma imagem PNG, JPEG ou WebP.');
    const nome = `${createHash('sha256').update(conteudo).digest('hex').slice(0, 12)}.${reconhecido.formato}`;
    const destino = path.join(this.pasta, nome);
    if (fs.existsSync(destino)) return nome;
    if (this.totalOcupado() + conteudo.length > TOTAL_MAXIMO_BYTES) {
      throw new ErroHttp(413, 'As imagens dos avisos já ocupam 50 MB: exclua avisos antigos antes de enviar outra.');
    }
    fs.mkdirSync(this.pasta, { recursive: true });
    fs.writeFileSync(`${destino}.novo`, conteudo);
    fs.renameSync(`${destino}.novo`, destino);
    return nome;
  }

  /** @param {string} nome como vem no aviso ou no endereço @returns {{ arquivo: string, tipo: string } | null} */
  arquivoPeloNome(nome) {
    if (!NOME_NA_MIDIA.test(nome)) return null;
    const arquivo = path.join(this.pasta, nome);
    const formato = FORMATOS_DA_MIDIA.find((aceito) => nome.endsWith(`.${aceito.formato}`));
    return formato && fs.existsSync(arquivo) ? { arquivo, tipo: formato.tipo } : null;
  }

  /** Apaga as imagens que nenhum aviso usa mais. @param {string[]} emUso @returns {void} */
  descartarForaDe(emUso) {
    if (!fs.existsSync(this.pasta)) return;
    const usadas = new Set(emUso);
    for (const nome of fs.readdirSync(this.pasta).filter((nome) => NOME_NA_MIDIA.test(nome) && !usadas.has(nome))) {
      fs.rmSync(path.join(this.pasta, nome), { force: true });
    }
  }
}

module.exports = { MidiaDaTv, TAMANHO_MAXIMO_BYTES };
