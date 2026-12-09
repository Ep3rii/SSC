// Contas de cor para manter as telas legíveis: contraste da WCAG 2.1 e mistura com preto ou branco.

/** @typedef {[number, number, number]} Rgb */

const FORMATO_HEX = /^#[0-9A-Fa-f]{6}$/;
const PRETO = '#000000';
const BRANCO = '#FFFFFF';
/** Passo de cada tentativa ao escurecer ou clarear; 50 passos chegam ao preto ou ao branco. */
const PASSO_DA_MISTURA = 0.02;

/** @param {string} hex #RRGGBB @returns {Rgb} */
function hexParaRgb(hex) {
  if (!FORMATO_HEX.test(hex)) throw new Error(`Cor inválida: recebido "${hex}", esperado #RRGGBB.`);
  return /** @type {Rgb} */ ([1, 3, 5].map((inicio) => parseInt(hex.slice(inicio, inicio + 2), 16)));
}

/** @param {Rgb} rgb @returns {string} */
const rgbParaHex = (rgb) => `#${rgb.map((canal) => Math.round(canal).toString(16).padStart(2, '0')).join('')}`.toUpperCase();

/** @param {string} hex @returns {number} luminância relativa, de 0 (preto) a 1 (branco) */
function luminancia(hex) {
  const [r, g, b] = hexParaRgb(hex).map((canal) => {
    const fracao = canal / 255;
    return fracao <= 0.03928 ? fracao / 12.92 : ((fracao + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** @param {string} cor @param {string} fundo @returns {number} de 1 a 21 */
function contraste(cor, fundo) {
  const [clara, escura] = [luminancia(cor), luminancia(fundo)].sort((a, b) => b - a);
  return (clara + 0.05) / (escura + 0.05);
}

/** @param {string} cor @param {string} outra @param {number} peso fração de "outra", de 0 a 1 @returns {string} */
function misturar(cor, outra, peso) {
  const [base, alvo] = [hexParaRgb(cor), hexParaRgb(outra)];
  return rgbParaHex(/** @type {Rgb} */ (base.map((canal, indice) => canal + (alvo[indice] - canal) * peso)));
}

/**
 * Mistura a cor com preto (ou branco) aos poucos até atingir o contraste pedido com o fundo.
 * @param {string} cor @param {string} fundo @param {number} minimo @param {'escurecer' | 'clarear'} sentido
 * @returns {string} a própria cor, se já tem contraste
 */
function ajustarAteContraste(cor, fundo, minimo, sentido) {
  const alvo = sentido === 'escurecer' ? PRETO : BRANCO;
  for (let peso = 0; peso <= 1; peso += PASSO_DA_MISTURA) {
    const tentativa = misturar(cor, alvo, peso);
    if (contraste(tentativa, fundo) >= minimo) return tentativa;
  }
  return alvo;
}

module.exports = { FORMATO_HEX, BRANCO, PRETO, contraste, misturar, ajustarAteContraste };
