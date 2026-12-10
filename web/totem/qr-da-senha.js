// QR code da senha (acompanhamento pelo celular), que o servidor gera em SVG junto com a senha.

/**
 * @typedef {{ endereco: string, qr_svg: string, wifi: string }} AcompanhamentoDaSenha
 */

/** Por garantia, só entra na página um SVG puro, sem script nem eventos. @param {string} svg @returns {string} o SVG, ou '' */
export function svgSeguro(svg) {
  const pareceSvg = /^<svg[\s\S]*<\/svg>$/.test(svg.trim());
  return pareceSvg && !/<script|\son\w+\s*=|javascript:/i.test(svg) ? svg : '';
}
