// O logo da senha impressa, já em pontos pretos e brancos: o painel o desenha no navegador (o único que lê PNG, JPEG,
// WebP e SVG) a 12 pontos por mm, e o servidor o leva à impressão, no mesmo tamanho da senha impressa pelo navegador
// (web/totem/totem.css: .com-logo-da-clinica .impressao .i-logo).
/** @import { PontosDoLogo } from '../tipos' */

/** A resolução em que o painel desenha o logo; as impressoras imprimem a 8 pontos por mm. */
const PONTOS_POR_MM_DO_LOGO = 12;
/** A caixa do logo em cada papel, em mm. */
const CAIXA_DO_LOGO = { 80: { altura: 14, largura: 60 }, 58: { altura: 11, largura: 44 } };

/** @param {number} valor @returns {number} com uma casa decimal */
const umaCasa = (valor) => Math.round(valor * 10) / 10;

/**
 * O tamanho impresso: a altura da caixa, ou menos, se o logo for largo demais para ela.
 * @param {PontosDoLogo} logo @param {58 | 80} largura do papel @returns {{ larguraMm: number, alturaMm: number }}
 */
function medidasDoLogo(logo, largura) {
  const caixa = CAIXA_DO_LOGO[largura];
  const proporcao = logo.largura / logo.altura;
  const alturaMm = Math.min(caixa.altura, caixa.largura / proporcao);
  return { larguraMm: umaCasa(alturaMm * proporcao), alturaMm: umaCasa(alturaMm) };
}

/**
 * Os pontos do logo noutro tamanho, pelo ponto mais próximo (sem meio-tom: a térmica só imprime preto ou branco).
 * @param {PontosDoLogo} logo @param {number} largura @param {number} altura em pontos
 * @returns {Buffer} linha a linha, 8 pontos por byte, o primeiro no bit mais alto, 1 = preto
 */
function redimensionar(logo, largura, altura) {
  const origem = Buffer.from(logo.pontos, 'base64');
  const bytesNaOrigem = Math.ceil(logo.largura / 8);
  /** @param {number} x @param {number} y no tamanho novo @returns {boolean} se o ponto correspondente da origem é preto */
  const preto = (x, y) => {
    const coluna = Math.floor((x * logo.largura) / largura);
    return (origem[Math.floor((y * logo.altura) / altura) * bytesNaOrigem + (coluna >> 3)] & (0x80 >> (coluna & 7))) !== 0;
  };
  const bytesPorLinha = Math.ceil(largura / 8);
  const saida = Buffer.alloc(bytesPorLinha * altura);
  for (let ponto = 0; ponto < largura * altura; ponto += 1) {
    const [x, y] = [ponto % largura, Math.floor(ponto / largura)];
    if (preto(x, y)) saida[y * bytesPorLinha + (x >> 3)] |= 0x80 >> (x & 7);
  }
  return saida;
}

/**
 * Uma imagem de 1 bit para a térmica de rede, em GS v 0, centralizada.
 * @param {number} largura em pontos @param {number} altura em pontos @param {Buffer} dados linha a linha, 8 pontos por byte
 * @returns {Buffer}
 */
function imagemEmEscPos(largura, altura, dados) {
  const bytesPorLinha = Math.ceil(largura / 8);
  return Buffer.concat([
    Buffer.from([0x1b, 0x61, 0x01, 0x1d, 0x76, 0x30, 0x00, bytesPorLinha % 256, Math.floor(bytesPorLinha / 256), altura % 256, Math.floor(altura / 256)]),
    dados,
  ]);
}

/**
 * O logo para a térmica de rede: imagem em GS v 0 (o tamanho em mm a 8 pontos por mm), centralizada.
 * @param {PontosDoLogo | null | undefined} logo @param {58 | 80} largura do papel @returns {Buffer} vazio sem logo
 */
function logoEmEscPos(logo, largura) {
  if (!logo) return Buffer.alloc(0);
  const { larguraMm, alturaMm } = medidasDoLogo(logo, largura);
  const [pontosX, pontosY] = [Math.round(larguraMm * 8), Math.round(alturaMm * 8)];
  return imagemEmEscPos(pontosX, pontosY, redimensionar(logo, pontosX, pontosY));
}

module.exports = { PONTOS_POR_MM_DO_LOGO, imagemEmEscPos, logoEmEscPos, medidasDoLogo, redimensionar };
