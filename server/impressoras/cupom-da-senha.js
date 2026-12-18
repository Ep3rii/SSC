// A senha impressa pelo servidor numa térmica de rede, em comandos ESC/POS (o padrão das impressoras de senha:
// Epson, Elgin, Bematech no modo ESC/POS, Tanca, Daruma e as genéricas). O mesmo conteúdo da impressão pelo
// navegador do totem (web/totem/impressao-da-senha.js): clínica, senha, tipo, pessoas à frente, QR e data.

const { LARGURA_MAXIMA_DO_CODIGO_MM, codigoEmLexend, ptDoCodigo } = require('./codigo-em-lexend');
const { imagemEmEscPos, logoEmEscPos } = require('./pontos-do-logo');

const ESC = 0x1b;
const GS = 0x1d;
/** Página de código 850 (Latin-1 do DOS): a que as térmicas trazem e que tem os acentos do português. */
const PAGINA_850 = 2;
/** Tamanho do código em texto (se não der para desenhá-lo): largura e altura multiplicadas (GS !), no papel de 58 e no de 80 mm. */
const TAMANHO_DO_CODIGO = { 58: 0x33, 80: 0x44 };
/** Módulos do QR: no papel de 58 mm, um pouco menor. */
const TAMANHO_DO_QR = { 58: 5, 80: 6 };

/** @type {Record<string, number>} */
const ACENTOS_NA_850 = {
  'á': 0xa0, 'à': 0x85, 'â': 0x83, 'ã': 0xc6, 'é': 0x82, 'ê': 0x88, 'í': 0xa1, 'ó': 0xa2, 'ô': 0x93, 'õ': 0xe4, 'ú': 0xa3, 'ü': 0x81, 'ç': 0x87,
  'Á': 0xb5, 'À': 0xb7, 'Â': 0xb6, 'Ã': 0xc7, 'É': 0x90, 'Ê': 0xd2, 'Í': 0xd6, 'Ó': 0xe0, 'Ô': 0xe2, 'Õ': 0xe5, 'Ú': 0xe9, 'Ü': 0x9a, 'Ç': 0x80,
  'º': 0xa7, 'ª': 0xa6, '°': 0xf8, '·': 0xfa,
};
/** O que a 850 não tem, trocado pelo mais parecido. */
const SUBSTITUTOS = { '–': '-', '—': '-', '…': '...', '“': '"', '”': '"', '‘': "'", '’': "'" };

/**
 * aFrente null: sem a linha das pessoas à frente (impressão de teste). logo: o da senha impressa, em pontos (sem ele, só o nome).
 * @typedef {{ clinica: string, codigo: string, tipo: string, aFrente: number | null, linkDoCelular: string | null, quando: Date,
 *   largura: 58 | 80, logo?: import('../tipos').PontosDoLogo | null }} DadosDoCupom
 */

/** @param {string} texto @returns {Buffer} o texto na página 850; o que não existe nela vira "?" */
function textoNaImpressora(texto) {
  const trocado = [...texto].map((letra) => SUBSTITUTOS[/** @type {keyof typeof SUBSTITUTOS} */ (letra)] ?? letra).join('');
  return Buffer.from([...trocado].map((letra) => {
    const codigo = letra.codePointAt(0) ?? 0x3f;
    if (codigo >= 0x20 && codigo < 0x7f) return codigo;
    return ACENTOS_NA_850[letra] ?? 0x3f;
  }));
}

/** @param {string} texto @returns {Buffer} uma linha, com a quebra */
const linha = (texto) => Buffer.concat([textoNaImpressora(texto), Buffer.from([0x0a])]);

/** @param {boolean} ligado @returns {Buffer} ESC E: negrito */
const negrito = (ligado) => Buffer.from([ESC, 0x45, ligado ? 1 : 0]);

/** @param {number} pessoas @returns {string} o mesmo texto do totem */
const pessoasAFrente = (pessoas) => (pessoas === 0 ? 'Você é o próximo!' : `${pessoas} ${pessoas === 1 ? 'pessoa' : 'pessoas'} à sua frente`);

/** @param {Date} quando @returns {string} ex.: 17/12/2026 às 09:05 */
const dataEHora = (quando) => `${quando.toLocaleDateString('pt-BR')} às ${quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;

/**
 * QR nativo da impressora (GS ( k, modelo 2, correção M): sai nítido, sem virar imagem.
 * @param {string} link @param {58 | 80} largura @returns {Buffer}
 */
function qrDaImpressora(link, largura) {
  const dados = Buffer.from(link, 'utf8');
  const tamanho = dados.length + 3;
  return Buffer.concat([
    Buffer.from([GS, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00]),
    Buffer.from([GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, TAMANHO_DO_QR[largura]]),
    Buffer.from([GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31]),
    Buffer.from([GS, 0x28, 0x6b, tamanho % 256, Math.floor(tamanho / 256), 0x31, 0x50, 0x30]), dados,
    Buffer.from([GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30, 0x0a]),
    linha('Acompanhe a fila pelo celular'),
  ]);
}

/**
 * O código na Lexend, a letra da TV, desenhado a 8 pontos por mm (o da cabeça das térmicas); em texto, se não der.
 * @param {string} codigo @param {58 | 80} largura @returns {Buffer}
 */
function codigoNaImpressora(codigo, largura) {
  const imagem = codigoEmLexend(codigo, { pt: ptDoCodigo(codigo, largura), pontosPorMm: 8, larguraMaximaMm: LARGURA_MAXIMA_DO_CODIGO_MM[largura] });
  if (!imagem) return Buffer.concat([Buffer.from([GS, 0x21, TAMANHO_DO_CODIGO[largura]]), Buffer.from(codigo, 'latin1'), Buffer.from([0x0a, GS, 0x21, 0x00])]);
  return Buffer.concat([linha(''), imagemEmEscPos(imagem.largura, imagem.altura, Buffer.from(imagem.pontos, 'base64')), linha('')]);
}

/** @param {DadosDoCupom} dados @returns {Buffer} os bytes para mandar à impressora (porta 9100) */
function cupomDaSenha({ clinica, codigo, tipo, aFrente, linkDoCelular, quando, largura, logo }) {
  return Buffer.concat([
    Buffer.from([ESC, 0x40, ESC, 0x74, PAGINA_850, ESC, 0x61, 0x01]),
    logoEmEscPos(logo, largura),
    negrito(true), linha(clinica), negrito(false), linha(''),
    linha('SUA SENHA'),
    codigoNaImpressora(codigo, largura),
    negrito(true), linha(tipo), negrito(false),
    aFrente === null ? Buffer.alloc(0) : linha(pessoasAFrente(aFrente)), linha(''),
    linkDoCelular ? qrDaImpressora(linkDoCelular, largura) : Buffer.alloc(0),
    linha('Acompanhe a chamada na TV.'), linha(dataEHora(quando)),
    Buffer.from([GS, 0x56, 0x42, 0x00]),
  ]);
}

module.exports = { cupomDaSenha, dataEHora, pessoasAFrente, textoNaImpressora };
