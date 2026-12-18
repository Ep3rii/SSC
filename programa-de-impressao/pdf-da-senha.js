// A senha em PDF, para o Linux imprimir pelo CUPS no tamanho exato do papel. PDF mínimo escrito à mão: uma página,
// as fontes padrão Helvetica (sem embutir arquivo) com acentos pela codificação WinAnsi, o QR em quadrados e cada
// imagem (o logo e, da 2.39 em diante, o código na Lexend) num objeto à parte: /Im1, /Im2…
/** @import { BlocoDaSenha, SenhaDesenhada } from '../server/tipos' */
const { larguraNaHelvetica } = require('./larguras-da-helvetica');

const PONTOS_POR_MM = 72 / 25.4;
/** Espaço entre linhas, como no navegador (line-height normal da fonte). */
const ALTURA_DA_LINHA = 1.2;

/** @param {number} valor @returns {string} */
const numero = (valor) => (Math.round(valor * 100) / 100).toString();

/** Caracteres fora da WinAnsi viram o parecido; parênteses e barras são escapados. @param {string} texto @returns {string} */
function textoDoPdf(texto) {
  const simples = texto.replace(/[–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, '...').replace(/[^\x20-\xff]/g, '?');
  return simples.replace(/[\\()]/g, (letra) => `\\${letra}`);
}

/**
 * Quebra o texto em linhas que cabem na largura (em pontos).
 * @param {string} texto @param {number} pt @param {boolean} negrito @param {number} larguraPt @returns {string[]}
 */
function quebrarEmLinhas(texto, pt, negrito, larguraPt) {
  /** @param {string} trecho */
  const cabe = (trecho) => (larguraNaHelvetica(trecho, negrito) * pt) / 1000 <= larguraPt;
  /** @type {string[]} */
  const linhas = [];
  for (const palavra of texto.split(' ')) {
    const ultima = linhas.at(-1);
    if (ultima !== undefined && cabe(`${ultima} ${palavra}`)) linhas[linhas.length - 1] = `${ultima} ${palavra}`;
    else linhas.push(palavra);
  }
  return linhas;
}

/**
 * Desenha um trecho a partir de y (pontos, de cima para baixo) e devolve os comandos e o novo y.
 * @param {BlocoDaSenha} bloco @param {{ y: number, larguraPt: number, margemPt: number, nomeDaImagem: string }} posicao
 *   nomeDaImagem: o do objeto da imagem, se o bloco for uma (Im1, Im2…)
 * @returns {{ comandos: string[], y: number }}
 */
function desenharBloco(bloco, { y, larguraPt, margemPt, nomeDaImagem }) {
  const topo = y + bloco.antesMm * PONTOS_POR_MM;
  if (bloco.tipo === 'tracejado') {
    return { comandos: [`[2 1.5] 0 d 0.6 w ${numero(margemPt)} -${numero(topo)} m ${numero(larguraPt - margemPt)} -${numero(topo)} l S [] 0 d`], y: topo + 0.6 };
  }
  if (bloco.tipo === 'qr') return desenharQr(bloco, topo, larguraPt);
  if (bloco.tipo === 'imagem') return desenharImagem(bloco, topo, larguraPt, nomeDaImagem);
  const texto = bloco.espacado ? [...bloco.texto].join(' ') : bloco.texto;
  const linhas = quebrarEmLinhas(texto, bloco.pt, bloco.negrito, larguraPt - 2 * margemPt);
  const comandos = linhas.map((linha, indice) => {
    const base = topo + bloco.pt * (ALTURA_DA_LINHA * indice + 0.95);
    const x = (larguraPt - (larguraNaHelvetica(linha, bloco.negrito) * bloco.pt) / 1000) / 2;
    return `BT /${bloco.negrito ? 'F2' : 'F1'} ${numero(bloco.pt)} Tf ${numero(x)} -${numero(base)} Td (${textoDoPdf(linha)}) Tj ET`;
  });
  return { comandos, y: topo + linhas.length * bloco.pt * ALTURA_DA_LINHA };
}

/** @param {Extract<BlocoDaSenha, { tipo: 'qr' }>} bloco @param {number} topo @param {number} larguraPt @returns {{ comandos: string[], y: number }} */
function desenharQr(bloco, topo, larguraPt) {
  const lado = bloco.ladoMm * PONTOS_POR_MM;
  const modulo = lado / bloco.modulos.length;
  const esquerda = (larguraPt - lado) / 2;
  const comandos = bloco.modulos.flatMap((linha, l) => [...linha].flatMap((ponto, c) => (ponto === '1'
    ? [`${numero(esquerda + c * modulo)} -${numero(topo + (l + 1) * modulo)} ${numero(modulo + 0.05)} ${numero(modulo + 0.05)} re f`] : [])));
  return { comandos, y: topo + lado };
}

/**
 * Uma imagem, centralizada: o objeto à parte (ver objetoDaImagem) esticado no tamanho em mm.
 * @param {Extract<BlocoDaSenha, { tipo: 'imagem' }>} bloco @param {number} topo @param {number} larguraPt @param {string} nome
 * @returns {{ comandos: string[], y: number }}
 */
function desenharImagem(bloco, topo, larguraPt, nome) {
  const [largura, altura] = [bloco.larguraMm * PONTOS_POR_MM, bloco.alturaMm * PONTOS_POR_MM];
  return { comandos: [`q ${numero(largura)} 0 0 ${numero(altura)} ${numero((larguraPt - largura) / 2)} -${numero(topo + altura)} cm /${nome} Do Q`], y: topo + altura };
}

/**
 * Imagem de 1 bit que pinta com a cor atual (ImageMask); Decode [1 0]: o bit 1 é o que pinta (preto).
 * @param {Extract<BlocoDaSenha, { tipo: 'imagem' }>} imagem @returns {string}
 */
function objetoDaImagem(imagem) {
  const pontos = Buffer.from(imagem.pontos, 'base64').toString('latin1');
  return `<< /Type /XObject /Subtype /Image /Width ${imagem.largura} /Height ${imagem.altura} /ImageMask true /BitsPerComponent 1 /Decode [1 0] `
    + `/Length ${pontos.length} >>\nstream\n${pontos}\nendstream`;
}

/** @param {string[]} objetos corpo de cada objeto, na ordem (o 1 é o catálogo) @returns {Buffer} */
function montarPdf(objetos) {
  let saida = '%PDF-1.4\n';
  const posicoes = objetos.map((corpo, indice) => {
    const posicao = Buffer.byteLength(saida, 'latin1');
    saida += `${indice + 1} 0 obj\n${corpo}\nendobj\n`;
    return posicao;
  });
  const xref = Buffer.byteLength(saida, 'latin1');
  saida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posicoes.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  saida += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(saida, 'latin1');
}

/**
 * @param {SenhaDesenhada} senha
 * @returns {{ pdf: Buffer, alturaMm: number }} o PDF de uma página: largura do papel × altura da senha
 */
function pdfDaSenha(senha) {
  const larguraPt = senha.largura * PONTOS_POR_MM;
  const margemPt = senha.margemMm * PONTOS_POR_MM;
  let y = margemPt;
  /** @type {string[]} */
  const comandos = [];
  /** @type {BlocoDaSenha[]} */
  const imagens = senha.blocos.filter((bloco) => bloco.tipo === 'imagem');
  for (const bloco of senha.blocos) {
    const desenhado = desenharBloco(bloco, { y, larguraPt, margemPt, nomeDaImagem: `Im${imagens.indexOf(bloco) + 1}` });
    comandos.push(...desenhado.comandos);
    y = desenhado.y;
  }
  const alturaPt = y + margemPt * 1.5;
  // a origem do PDF é embaixo: o conteúdo é desenhado com y negativo a partir do topo
  const conteudo = `1 0 0 1 0 ${numero(alturaPt)} cm 0 g\n${comandos.join('\n')}`;
  /** @param {string} nome */
  const fonte = (nome) => `<< /Type /Font /Subtype /Type1 /BaseFont /${nome} /Encoding /WinAnsiEncoding >>`;
  // as imagens vêm depois das fontes: objetos 7, 8…
  const nomes = imagens.map((_, indice) => `/Im${indice + 1} ${7 + indice} 0 R`).join(' ');
  const recursos = `/Font << /F1 5 0 R /F2 6 0 R >>${imagens.length ? ` /XObject << ${nomes} >>` : ''}`;
  const pdf = montarPdf([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${numero(larguraPt)} ${numero(alturaPt)}] /Resources << ${recursos} >> /Contents 4 0 R >>`,
    `<< /Length ${Buffer.byteLength(conteudo, 'latin1')} >>\nstream\n${conteudo}\nendstream`,
    fonte('Helvetica'), fonte('Helvetica-Bold'),
    ...imagens.map((imagem) => objetoDaImagem(/** @type {Extract<BlocoDaSenha, { tipo: 'imagem' }>} */ (imagem))),
  ]);
  return { pdf, alturaMm: alturaPt / PONTOS_POR_MM };
}

module.exports = { pdfDaSenha };
