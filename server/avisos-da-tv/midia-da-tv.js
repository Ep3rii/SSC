const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { ErroHttp } = require('../comum/erro-http');
const { FORMATOS_ACEITOS } = require('../aparencia/logo-da-clinica');

/** Imagens dos avisos: só fotos e cartazes (sem SVG, que é feito para logos). */
const FORMATOS_DA_IMAGEM = FORMATOS_ACEITOS.filter(({ formato }) => formato !== 'svg');
/**
 * Vídeos dos avisos, reconhecidos pelo começo do arquivo: MP4 tem "ftyp" a partir do 5º byte; WebM começa com a
 * assinatura do EBML (1A 45 DF A3). A TV toca sem som.
 */
const FORMATOS_DO_VIDEO = [
  { formato: 'mp4', tipo: 'video/mp4', reconhecer: (/** @type {Buffer} */ conteudo) => conteudo.length > 12 && conteudo.toString('latin1', 4, 8) === 'ftyp' },
  { formato: 'webm', tipo: 'video/webm', reconhecer: (/** @type {Buffer} */ conteudo) => conteudo.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])) },
];
const TAMANHO_MAXIMO_BYTES = 2 * 1024 * 1024;
const TAMANHO_MAXIMO_DO_VIDEO_BYTES = 100 * 1024 * 1024;
/** Limite da pasta toda: as TVs carregam pela rede local, e a pasta não entra no backup do banco. */
const TOTAL_MAXIMO_BYTES = 500 * 1024 * 1024;
const NOME_NA_MIDIA = /^[0-9a-f]{12}\.(png|jpeg|webp|mp4|webm)$/;

/** Imagens e vídeos dos avisos das TVs, na pasta de dados (midia-da-tv), com o hash do conteúdo no nome. */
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
    const reconhecido = FORMATOS_DA_IMAGEM.find(({ reconhecer }) => reconhecer(conteudo));
    if (!reconhecido) throw new ErroHttp(400, 'Imagem em formato não aceito: envie uma imagem PNG, JPEG ou WebP.');
    return this.gravar(conteudo, reconhecido.formato);
  }

  /** @param {Buffer} conteudo @returns {string} o nome guardado, para o aviso */
  guardarVideo(conteudo) {
    if (conteudo.length > TAMANHO_MAXIMO_DO_VIDEO_BYTES) {
      throw new ErroHttp(413, `Vídeo grande demais: ${Math.round(conteudo.length / 1048576)} MB, máximo 100 MB. Diminua a resolução (1080p ou 720p basta para a TV).`);
    }
    const reconhecido = FORMATOS_DO_VIDEO.find(({ reconhecer }) => reconhecer(conteudo));
    if (!reconhecido) throw new ErroHttp(400, 'Vídeo em formato não aceito: envie um vídeo MP4 (H.264) ou WebM.');
    return this.gravar(conteudo, reconhecido.formato);
  }

  /** @param {Buffer} conteudo @param {string} formato @returns {string} */
  gravar(conteudo, formato) {
    const nome = `${createHash('sha256').update(conteudo).digest('hex').slice(0, 12)}.${formato}`;
    const destino = path.join(this.pasta, nome);
    if (fs.existsSync(destino)) return nome;
    if (this.totalOcupado() + conteudo.length > TOTAL_MAXIMO_BYTES) {
      throw new ErroHttp(413, 'As imagens e os vídeos dos avisos já ocupam 500 MB: exclua avisos antigos antes de enviar outro.');
    }
    fs.mkdirSync(this.pasta, { recursive: true });
    fs.writeFileSync(`${destino}.novo`, conteudo);
    fs.renameSync(`${destino}.novo`, destino);
    return nome;
  }

  /** @param {string} nome @param {'imagem' | 'video'} tipo @returns {boolean} o arquivo existe e é do tipo pedido */
  existe(nome, tipo) {
    const formatos = tipo === 'video' ? FORMATOS_DO_VIDEO : FORMATOS_DA_IMAGEM;
    return Boolean(this.arquivoPeloNome(nome)) && formatos.some(({ formato }) => nome.endsWith(`.${formato}`));
  }

  /** @param {string} nome como vem no aviso ou no endereço @returns {{ arquivo: string, tipo: string } | null} */
  arquivoPeloNome(nome) {
    if (!NOME_NA_MIDIA.test(nome)) return null;
    const arquivo = path.join(this.pasta, nome);
    const formato = [...FORMATOS_DA_IMAGEM, ...FORMATOS_DO_VIDEO].find((aceito) => nome.endsWith(`.${aceito.formato}`));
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

module.exports = { MidiaDaTv, TAMANHO_MAXIMO_BYTES, TAMANHO_MAXIMO_DO_VIDEO_BYTES };
