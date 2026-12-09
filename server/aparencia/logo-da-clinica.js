/** @import { RepositorioDeConfiguracoes } from '../configuracoes/repositorio-de-configuracoes' */
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { ErroHttp } = require('../comum/erro-http');
const { pareceSvg, problemaNoSvg } = require('./conferir-svg');

const TAMANHO_MAXIMO_BYTES = 1024 * 1024;
/**
 * Reconhecidos pelo conteúdo, e não pelo nome ou cabeçalho do envio. O SVG só passa depois de
 * conferido por conferir-svg.js, e é servido com CSP sandbox.
 * @type {{ formato: string, tipo: string, reconhecer: (conteudo: Buffer) => boolean }[]}
 */
const FORMATOS_ACEITOS = [
  { formato: 'png', tipo: 'image/png', reconhecer: (conteudo) => conteudo.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])) },
  { formato: 'jpeg', tipo: 'image/jpeg', reconhecer: (conteudo) => conteudo.subarray(0, 3).equals(Buffer.from([0xFF, 0xD8, 0xFF])) },
  {
    formato: 'webp', tipo: 'image/webp',
    reconhecer: (conteudo) => conteudo.subarray(0, 4).toString('latin1') === 'RIFF' && conteudo.subarray(8, 12).toString('latin1') === 'WEBP',
  },
  { formato: 'svg', tipo: 'image/svg+xml; charset=utf-8', reconhecer: (conteudo) => pareceSvg(conteudo.toString('utf8')) },
];

/** @param {Buffer} conteudo @param {string} formato @returns {void} */
function exigirSvgSeguro(conteudo, formato) {
  if (formato !== 'svg') return;
  const problema = problemaNoSvg(conteudo.toString('utf8'));
  if (problema) throw new ErroHttp(400, problema);
}

/** Logo da clínica, guardado na pasta de dados (preservado nas atualizações e incluído no backup da pasta). */
class LogoDaClinica {
  /** @param {{ pastaDeDados: string, configuracoes: RepositorioDeConfiguracoes }} dependencias */
  constructor({ pastaDeDados, configuracoes }) {
    this.arquivo = path.join(pastaDeDados, 'marca', 'logo-da-clinica');
    this.configuracoes = configuracoes;
  }

  /** @param {Buffer} conteudo @returns {void} */
  salvar(conteudo) {
    if (conteudo.length > TAMANHO_MAXIMO_BYTES) throw new ErroHttp(413, `Logo grande demais: ${conteudo.length} bytes, máximo ${TAMANHO_MAXIMO_BYTES} (1 MB).`);
    const reconhecido = FORMATOS_ACEITOS.find(({ reconhecer }) => reconhecer(conteudo));
    if (!reconhecido) throw new ErroHttp(400, 'Logo em formato não aceito: envie uma imagem PNG, JPEG, WebP ou SVG.');
    exigirSvgSeguro(conteudo, reconhecido.formato);
    fs.mkdirSync(path.dirname(this.arquivo), { recursive: true });
    // grava ao lado e troca de uma vez: uma tela nunca recebe um arquivo pela metade
    fs.writeFileSync(`${this.arquivo}.novo`, conteudo);
    fs.renameSync(`${this.arquivo}.novo`, this.arquivo);
    this.configuracoes.salvarValor('logo_formato', reconhecido.formato);
    this.configuracoes.salvarValor('logo_versao', createHash('sha256').update(conteudo).digest('hex').slice(0, 12));
  }

  /** @returns {void} */
  remover() {
    fs.rmSync(this.arquivo, { force: true });
    this.configuracoes.salvarValor('logo_formato', '');
    this.configuracoes.salvarValor('logo_versao', '');
  }

  /** @returns {{ arquivo: string, tipo: string, formato: string } | null} */
  atual() {
    const formato = this.configuracoes.lerValor('logo_formato');
    const conhecido = FORMATOS_ACEITOS.find((aceito) => aceito.formato === formato);
    if (!conhecido || !fs.existsSync(this.arquivo)) return null;
    return { arquivo: this.arquivo, tipo: conhecido.tipo, formato: conhecido.formato };
  }

  /** A versão no endereço faz as telas buscarem o logo novo assim que ele muda. @returns {string | null} */
  endereco() {
    const versao = this.configuracoes.lerValor('logo_versao');
    return versao && this.atual() ? `/marca/logo-da-clinica?v=${versao}` : null;
  }
}

module.exports = { LogoDaClinica, TAMANHO_MAXIMO_BYTES };
