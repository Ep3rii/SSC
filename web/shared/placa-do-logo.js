// A placa branca atrás do logo da clínica, nos fundos escuros da TV (a chamada em tela cheia e a faixa da
// "Recepção serena"): só quando boa parte do desenho sumiria contra o fundo. Um logo que já aparece bem
// (colorido, claro) fica como a clínica o enviou, com a transparência dele.

/** Abaixo disso, a parte do logo se confunde com o fundo (o "SSC" azul-marinho sobre o marinho dá ~1,1). */
const CONTRASTE_VISIVEL = 1.5;
/** A partir dessa fração do desenho sumindo, o logo ganha a placa. */
const FRACAO_QUE_SOME = 0.4;
/** O logo é lido reduzido: basta para a proporção das cores, e é rápido até em TV antiga. */
const LADO_DA_AMOSTRA = 48;

/** @param {number} canal 0–255 @returns {number} */
const linear = (canal) => {
  const valor = canal / 255;
  return valor <= 0.04045 ? valor / 12.92 : ((valor + 0.055) / 1.055) ** 2.4;
};

/** Luminância relativa da WCAG. @param {number[]} cor [r, g, b] @returns {number} */
const luminancia = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

/** @param {number} a luminância @param {number} b luminância @returns {number} */
const contraste = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/**
 * @param {Uint8ClampedArray} pixels RGBA, como em ImageData.data
 * @param {number[] | null} fundo [r, g, b]; null: fundo desconhecido
 * @returns {boolean}
 */
export function precisaDePlaca(pixels, fundo) {
  if (!fundo) return false;
  const doFundo = luminancia(fundo);
  let visiveis = 0;
  let somem = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    visiveis += 1;
    if (contraste(luminancia([pixels[i], pixels[i + 1], pixels[i + 2]]), doFundo) < CONTRASTE_VISIVEL) somem += 1;
  }
  return visiveis > 0 && somem / visiveis >= FRACAO_QUE_SOME;
}

/** @param {string} cor ex.: "rgb(11, 31, 58)", de getComputedStyle @returns {number[] | null} [r, g, b]; null se transparente */
export function corDoFundo(cor) {
  const numeros = (cor.match(/[\d.]+/g) ?? []).map(Number);
  if (numeros.length < 3 || numeros[3] === 0) return null;
  return numeros.slice(0, 3);
}

/** @param {HTMLImageElement} imagem @returns {Uint8ClampedArray | null} null se o navegador não deixar ler */
function amostraDe(imagem) {
  const tela = document.createElement('canvas');
  tela.width = LADO_DA_AMOSTRA;
  tela.height = LADO_DA_AMOSTRA;
  const contexto = tela.getContext('2d', { willReadFrequently: true });
  if (!contexto) return null;
  try {
    contexto.drawImage(imagem, 0, 0, LADO_DA_AMOSTRA, LADO_DA_AMOSTRA);
    return contexto.getImageData(0, 0, LADO_DA_AMOSTRA, LADO_DA_AMOSTRA).data;
  } catch {
    return null;
  }
}

/**
 * data-fundo-do-logo diz qual elemento fica atrás do logo (ex.: "#destaque"): nem sempre é um ancestral.
 * @param {HTMLImageElement} imagem @param {boolean} daClinica false: o logo do SSC, que já tem a versão para fundo escuro
 * @returns {void}
 */
export function ajustarPlacaDoLogo(imagem, daClinica) {
  const fundo = imagem.dataset.fundoDoLogo ? document.querySelector(imagem.dataset.fundoDoLogo) : null;
  const decidir = () => {
    const pixels = daClinica && fundo ? amostraDe(imagem) : null;
    imagem.classList.toggle('logo-com-placa', Boolean(pixels && fundo && precisaDePlaca(pixels, corDoFundo(getComputedStyle(fundo).backgroundColor))));
  };
  if (imagem.complete && imagem.naturalWidth) decidir();
  else imagem.addEventListener('load', decidir, { once: true });
}
