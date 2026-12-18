/** @import { LogoDaClinica } from './logo-da-clinica' */
/** @import { PontosDoLogo } from '../tipos' */
const fs = require('node:fs');
const path = require('node:path');
const { ErroHttp } = require('../comum/erro-http');
const { PONTOS_POR_MM_DO_LOGO } = require('../impressoras/pontos-do-logo');

/** Sem logo da clínica, a senha impressa leva o do SSC (o mesmo da impressão pelo navegador). */
const LOGO_DO_SSC_IMPRESSO = '/shared/marca/ssc-logo-horizontal-preto.svg';
/** A caixa do logo no papel de 80 mm (14 x 60 mm), na resolução em que o painel o desenha. */
const LARGURA_MAXIMA = 60 * PONTOS_POR_MM_DO_LOGO;
const ALTURA_MAXIMA = 14 * PONTOS_POR_MM_DO_LOGO;

/** @param {unknown} valor @param {number} maximo @param {string} nome @returns {number} */
function exigirTamanho(valor, maximo, nome) {
  const numero = Number(valor);
  if (Number.isInteger(numero) && numero >= 1 && numero <= maximo) return numero;
  throw new ErroHttp(400, `Logo impresso: ${nome} inválida (recebido "${String(valor).slice(0, 10)}"), esperado de 1 a ${maximo} pontos.`);
}

/**
 * O logo da senha impressa pelo programa do computador, pelo app do tablet e pela térmica de rede, em pontos. Só o
 * navegador lê todos os formatos de logo (PNG, JPEG, WebP e SVG): o painel o desenha e manda aqui, junto com o
 * endereço do logo que desenhou (a "fonte"). Quando o logo muda, a fonte muda e o painel desenha de novo.
 */
class LogoImpresso {
  /** @param {{ pastaDeDados: string, logoDaClinica: Pick<LogoDaClinica, 'enderecosDasTelas'> }} dependencias */
  constructor({ pastaDeDados, logoDaClinica }) {
    this.arquivo = path.join(pastaDeDados, 'marca', 'logo-impresso.json');
    this.logoDaClinica = logoDaClinica;
  }

  /** O logo que a senha impressa usa agora: o próprio da impressão, o geral ou o do SSC. @returns {string} */
  fonte() {
    return this.logoDaClinica.enderecosDasTelas().impressao ?? LOGO_DO_SSC_IMPRESSO;
  }

  /** Para o painel: o que desenhar e se já está pronto. */
  situacao() {
    return { fonte: this.fonte(), pronto: this.ler() !== null, pontosPorMm: PONTOS_POR_MM_DO_LOGO, larguraMaxima: LARGURA_MAXIMA, alturaMaxima: ALTURA_MAXIMA };
  }

  /** @returns {PontosDoLogo | null} os pontos do logo de agora; null se ainda não desenhados (ou de um logo antigo) */
  ler() {
    try {
      const salvo = JSON.parse(fs.readFileSync(this.arquivo, 'utf8'));
      return salvo.fonte === this.fonte() ? { largura: salvo.largura, altura: salvo.altura, pontos: salvo.pontos } : null;
    } catch {
      return null;
    }
  }

  /** @param {Record<string, unknown>} corpo { fonte, largura, altura, pontos } @returns {void} */
  salvar(corpo) {
    if (corpo.fonte !== this.fonte()) throw new ErroHttp(409, 'O logo mudou enquanto o painel o preparava para a impressão: abra Configurações de novo.');
    const largura = exigirTamanho(corpo.largura, LARGURA_MAXIMA, 'largura');
    const altura = exigirTamanho(corpo.altura, ALTURA_MAXIMA, 'altura');
    const pontos = String(corpo.pontos ?? '');
    if (Buffer.from(pontos, 'base64').length !== Math.ceil(largura / 8) * altura) {
      throw new ErroHttp(400, `Logo impresso: os pontos não fecham com ${largura} x ${altura} (esperado ${Math.ceil(largura / 8) * altura} bytes).`);
    }
    fs.mkdirSync(path.dirname(this.arquivo), { recursive: true });
    fs.writeFileSync(`${this.arquivo}.novo`, JSON.stringify({ fonte: corpo.fonte, largura, altura, pontos }));
    fs.renameSync(`${this.arquivo}.novo`, this.arquivo);
  }
}

module.exports = { LogoImpresso };
