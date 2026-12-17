// QR code em SVG, gerado no servidor com a biblioteca qrcode-generator (MIT): o totem recebe o QR junto com a senha
// e imprime na hora, sem esperar uma imagem carregar.
const qrcode = require('qrcode-generator');

/** Um link curto cabe num QR pequeno; mais que isso não é endereço do SSC. */
const TAMANHO_MAXIMO_DO_TEXTO = 300;

/** @param {string} texto até 300 caracteres @returns {string} o <svg>, que se ajusta ao tamanho do elemento */
function svgDoQrCode(texto) {
  if (texto.length > TAMANHO_MAXIMO_DO_TEXTO) throw new RangeError(`Texto do QR longo demais: ${texto.length} caracteres, máximo ${TAMANHO_MAXIMO_DO_TEXTO}.`);
  // correção média (M): ainda lê com o papel térmico um pouco borrado
  const codigo = qrcode(0, 'M');
  codigo.addData(texto);
  codigo.make();
  return codigo.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}

/**
 * O QR como linhas de módulos ('1' preto, '0' branco), sem a margem: o programa de impressão do totem desenha
 * cada módulo como um quadrado, com a resolução da impressora.
 * @param {string} texto até 300 caracteres @returns {string[]}
 */
function modulosDoQrCode(texto) {
  if (texto.length > TAMANHO_MAXIMO_DO_TEXTO) throw new RangeError(`Texto do QR longo demais: ${texto.length} caracteres, máximo ${TAMANHO_MAXIMO_DO_TEXTO}.`);
  const codigo = qrcode(0, 'M');
  codigo.addData(texto);
  codigo.make();
  const lado = codigo.getModuleCount();
  return Array.from({ length: lado }, (_, linha) => Array.from({ length: lado }, (__, coluna) => (codigo.isDark(linha, coluna) ? '1' : '0')).join(''));
}

module.exports = { modulosDoQrCode, svgDoQrCode, TAMANHO_MAXIMO_DO_TEXTO };
