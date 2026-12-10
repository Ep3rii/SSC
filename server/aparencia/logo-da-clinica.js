/** @import { RepositorioDeConfiguracoes } from '../configuracoes/repositorio-de-configuracoes' */
/** @import { DadosDoLogo } from '../tipos' */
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

/** Telas que podem ter logo próprio; sem ele, usam o geral. impressao = senha impressa do totem; celular = página /fila. */
const TELAS_COM_LOGO = ['painel', 'tv', 'totem', 'inicio', 'impressao', 'celular'];
const GERAL = 'geral';

/** @param {string} formato png, jpeg, webp ou svg @returns {string | null} o Content-Type, ou null se o formato não é aceito */
const tipoDoFormato = (formato) => FORMATOS_ACEITOS.find((aceito) => aceito.formato === formato)?.tipo ?? null;

/** @param {unknown} tela @returns {string} 'geral' ou uma de TELAS_COM_LOGO */
function exigirTelaDoLogo(tela) {
  const pedida = tela === undefined || tela === '' ? GERAL : String(tela);
  if (pedida === GERAL || TELAS_COM_LOGO.includes(pedida)) return pedida;
  throw new ErroHttp(400, `Tela inválida para o logo: recebido "${pedida.slice(0, 20)}", esperado ${TELAS_COM_LOGO.join(', ')} (ou nada, para o logo geral).`);
}

/**
 * Logos da clínica, guardados na pasta de dados (preservados nas atualizações). O geral fica onde sempre
 * ficou (arquivo e chaves logo_formato/logo_versao); os próprios de cada tela, em logo-<tela>, com
 * formato e versão juntos na chave logos_das_telas (JSON).
 */
class LogoDaClinica {
  /** @param {{ pastaDeDados: string, configuracoes: RepositorioDeConfiguracoes }} dependencias */
  constructor({ pastaDeDados, configuracoes }) {
    this.pasta = path.join(pastaDeDados, 'marca');
    this.configuracoes = configuracoes;
  }

  /** @param {string} tela @returns {string} */
  arquivoDa(tela) {
    return path.join(this.pasta, tela === GERAL ? 'logo-da-clinica' : `logo-${tela}`);
  }

  /** @returns {Record<string, DadosDoLogo>} */
  lerDasTelas() {
    try {
      return JSON.parse(this.configuracoes.lerValor('logos_das_telas') || '{}');
    } catch {
      return {};
    }
  }

  /** @param {string} tela @returns {DadosDoLogo | null} */
  dadosDa(tela) {
    if (tela !== GERAL) return this.lerDasTelas()[tela] ?? null;
    const [versao, formato] = [this.configuracoes.lerValor('logo_versao'), this.configuracoes.lerValor('logo_formato')];
    return versao && formato ? { versao, formato } : null;
  }

  /** @param {string} tela @param {DadosDoLogo | null} dados @returns {void} */
  guardarDados(tela, dados) {
    if (tela === GERAL) {
      this.configuracoes.salvarValor('logo_formato', dados?.formato ?? '');
      this.configuracoes.salvarValor('logo_versao', dados?.versao ?? '');
      return;
    }
    const telas = this.lerDasTelas();
    if (dados) telas[tela] = dados;
    else delete telas[tela];
    this.configuracoes.salvarValor('logos_das_telas', JSON.stringify(telas));
  }

  /** @param {Buffer} conteudo @param {unknown} [telaPedida] @returns {void} */
  salvar(conteudo, telaPedida) {
    const tela = exigirTelaDoLogo(telaPedida);
    if (conteudo.length > TAMANHO_MAXIMO_BYTES) throw new ErroHttp(413, `Logo grande demais: ${conteudo.length} bytes, máximo ${TAMANHO_MAXIMO_BYTES} (1 MB).`);
    const reconhecido = FORMATOS_ACEITOS.find(({ reconhecer }) => reconhecer(conteudo));
    if (!reconhecido) throw new ErroHttp(400, 'Logo em formato não aceito: envie uma imagem PNG, JPEG, WebP ou SVG.');
    exigirSvgSeguro(conteudo, reconhecido.formato);
    this.gravar(tela, conteudo, { formato: reconhecido.formato, versao: createHash('sha256').update(conteudo).digest('hex').slice(0, 12) });
  }

  /**
   * Grava ao lado e troca de uma vez: uma tela nunca recebe um arquivo pela metade.
   * @param {string} tela @param {Buffer} conteudo @param {DadosDoLogo} dados @returns {void}
   */
  gravar(tela, conteudo, dados) {
    fs.mkdirSync(this.pasta, { recursive: true });
    const arquivo = this.arquivoDa(tela);
    fs.writeFileSync(`${arquivo}.novo`, conteudo);
    fs.renameSync(`${arquivo}.novo`, arquivo);
    this.guardarDados(tela, dados);
  }

  /**
   * Perfil de aparência aplicado: o logo volta de uma cópia já conferida quando foi enviado.
   * @param {string} tela 'geral' ou uma de TELAS_COM_LOGO @param {string} origem @param {DadosDoLogo} dados @returns {void}
   */
  instalarCopia(tela, origem, dados) {
    this.gravar(exigirTelaDoLogo(tela), fs.readFileSync(origem), dados);
  }

  /** Os logos de agora ('geral' e os de cada tela), na ordem fixa: duas fotografias iguais dão o mesmo JSON. @returns {Record<string, DadosDoLogo>} */
  fotografia() {
    const presentes = [GERAL, ...TELAS_COM_LOGO].filter((tela) => this.atual(tela));
    return Object.fromEntries(presentes.map((tela) => {
      const { versao, formato } = /** @type {DadosDoLogo} */ (this.dadosDa(tela));
      return [tela, { versao, formato }];
    }));
  }

  /** @param {unknown} [telaPedida] @returns {void} */
  remover(telaPedida) {
    const tela = exigirTelaDoLogo(telaPedida);
    fs.rmSync(this.arquivoDa(tela), { force: true });
    this.guardarDados(tela, null);
  }

  /** @param {unknown} [telaPedida] @returns {{ arquivo: string, tipo: string, formato: string } | null} */
  atual(telaPedida) {
    const tela = exigirTelaDoLogo(telaPedida);
    const conhecido = FORMATOS_ACEITOS.find((aceito) => aceito.formato === this.dadosDa(tela)?.formato);
    const arquivo = this.arquivoDa(tela);
    if (!conhecido || !fs.existsSync(arquivo)) return null;
    return { arquivo, tipo: conhecido.tipo, formato: conhecido.formato };
  }

  /** A versão no endereço faz as telas buscarem o logo novo assim que ele muda. @param {unknown} [telaPedida] @returns {string | null} */
  endereco(telaPedida) {
    const tela = exigirTelaDoLogo(telaPedida);
    const dados = this.dadosDa(tela);
    if (!dados || !this.atual(tela)) return null;
    return `/marca/logo-da-clinica${tela === GERAL ? '' : `/${tela}`}?v=${dados.versao}`;
  }

  /** O logo de cada tela já resolvido: o próprio, ou o geral. @returns {Record<string, string | null>} */
  enderecosDasTelas() {
    const geral = this.endereco();
    return Object.fromEntries(TELAS_COM_LOGO.map((tela) => [tela, this.endereco(tela) ?? geral]));
  }

  /** Só as telas com logo próprio (para o painel mostrar "usar o geral"). @returns {Record<string, string>} */
  proprios() {
    return Object.fromEntries(TELAS_COM_LOGO.map((tela) => [tela, this.endereco(tela)]).filter(([, endereco]) => endereco));
  }
}

module.exports = { FORMATOS_ACEITOS, LogoDaClinica, TAMANHO_MAXIMO_BYTES, TELAS_COM_LOGO, exigirTelaDoLogo, tipoDoFormato };
