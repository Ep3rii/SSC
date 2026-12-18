// O código da senha como a térmica de rede o recebe: desenhado na Lexend, a 8 pontos por mm (cupom-da-senha.js).
const { LARGURA_MAXIMA_DO_CODIGO_MM, codigoEmLexend, ptDoCodigo } = require('../../server/impressoras/codigo-em-lexend');

/**
 * @param {string} codigo ex.: N001 ou TESTE @param {58 | 80} [largura] do papel
 * @returns {Buffer} os pontos da imagem, para procurar nos bytes que a impressora recebeu
 */
function codigoNaTermica(codigo, largura = 80) {
  const imagem = codigoEmLexend(codigo, { pt: ptDoCodigo(codigo, largura), pontosPorMm: 8, larguraMaximaMm: LARGURA_MAXIMA_DO_CODIGO_MM[largura] });
  if (!imagem) throw new Error(`Código "${codigo}" fora da Lexend: esperadas letras de A a Z e números.`);
  return Buffer.from(imagem.pontos, 'base64');
}

module.exports = { codigoNaTermica };
