// A senha para o programa de impressão do totem, em trechos que ele desenha pelo driver da impressora (Windows) ou
// num PDF (Linux). As medidas seguem a senha impressa pelo navegador (web/totem/totem.css), para as duas saírem iguais.
/** @import { BlocoDaSenha, SenhaDesenhada } from '../tipos' */
/** @import { DadosDoCupom } from './cupom-da-senha' */
const { modulosDoQrCode } = require('../acompanhamento/qr-code');
const { dataEHora, pessoasAFrente } = require('./cupom-da-senha');
const { medidasDoLogo, PONTOS_POR_MM_DO_LOGO } = require('./pontos-do-logo');
const { LARGURA_MAXIMA_DO_CODIGO_MM, codigoEmLexend, folgaDoCodigoMm, ptDoCodigo } = require('./codigo-em-lexend');

/** Tamanhos em pontos por largura do papel (totem.css: .impressao e .papel-58 .impressao). */
const MEDIDAS = {
  80: { clinica: 10, rotulo: 10, tipo: 11, frente: 9.5, qr: 28, qrTexto: 9, rodape: 9.5, margem: 4 },
  58: { clinica: 8.5, rotulo: 8.5, tipo: 9.5, frente: 8, qr: 24, qrTexto: 8, rodape: 7.5, margem: 4 },
};

/** @param {string} texto @param {number} pt @param {number} antesMm @param {{ negrito?: boolean, espacado?: boolean }} [estilo] @returns {BlocoDaSenha} */
const texto = (texto, pt, antesMm, { negrito = false, espacado = false } = {}) => ({ tipo: 'texto', texto, pt, negrito, antesMm, ...(espacado ? { espacado } : {}) });

/** @param {string | null} link @param {typeof MEDIDAS[80]} medidas @returns {BlocoDaSenha[]} */
function qrDoCelular(link, medidas) {
  if (!link) return [];
  return [{ tipo: 'qr', modulos: modulosDoQrCode(link), ladoMm: medidas.qr, antesMm: 4 }, texto('Acompanhe a fila pelo celular', medidas.qrTexto, 1)];
}

/**
 * O código: na Lexend (a letra da TV), desenhado como o logo; em texto, se pedido ou se não der para desenhá-lo.
 * @param {string} codigo @param {58 | 80} largura @param {boolean} emLexend
 * @returns {{ bloco: BlocoDaSenha, folgaMm: number }} folgaMm: o espaço até o próximo trecho
 */
function blocoDoCodigo(codigo, largura, emLexend) {
  const pt = ptDoCodigo(codigo, largura);
  const imagem = emLexend && codigoEmLexend(codigo, { pt, pontosPorMm: PONTOS_POR_MM_DO_LOGO, larguraMaximaMm: LARGURA_MAXIMA_DO_CODIGO_MM[largura] });
  if (!imagem) return { bloco: texto(codigo, pt, 0, { negrito: true }), folgaMm: 0 };
  const folgaMm = folgaDoCodigoMm(pt, imagem.alturaMm);
  return { bloco: { tipo: 'imagem', ...imagem, antesMm: folgaMm }, folgaMm };
}

/**
 * @param {DadosDoCupom} dados @param {{ codigoEmLexend?: boolean }} [opcoes] codigoEmLexend: só programas e apps da 2.39 em diante
 * @returns {SenhaDesenhada}
 */
function senhaDesenhada({ clinica, codigo, tipo, aFrente, linkDoCelular, quando, largura, logo }, { codigoEmLexend: emLexend = false } = {}) {
  const medidas = MEDIDAS[largura];
  const doCodigo = blocoDoCodigo(codigo, largura, emLexend);
  /** @type {BlocoDaSenha[]} */
  const blocos = [
    ...(logo ? [{ tipo: /** @type {const} */ ('imagem'), ...logo, ...medidasDoLogo(logo, largura), antesMm: 0 }] : []),
    // 1 mm entre o logo e o nome, como na senha impressa pelo navegador
    ...(clinica ? [texto(clinica, medidas.clinica, logo ? 1 : 0, { negrito: true })] : []),
    texto('SUA SENHA', medidas.rotulo, 4, { negrito: true, espacado: true }),
    // prefixo de 2 letras (MM001): menor, para caber na largura
    doCodigo.bloco,
    texto(tipo, medidas.tipo, doCodigo.folgaMm, { negrito: true }),
    ...(aFrente === null ? [] : [texto(pessoasAFrente(aFrente), medidas.frente, 0.5)]),
    ...qrDoCelular(linkDoCelular, medidas),
    { tipo: 'tracejado', antesMm: 4 },
    texto('Acompanhe a chamada na TV.', medidas.rodape, 3),
    texto(dataEHora(quando), medidas.rodape, 1.5),
  ];
  return { largura, margemMm: medidas.margem, blocos };
}

/**
 * O bloco do logo é da 2.33: programas e apps anteriores não o conhecem (o programa do Linux quebraria), então vai só
 * para os da 2.33 em diante.
 * @param {SenhaDesenhada} senha @param {string | null} versao a do programa ou do app ("2.33.0") @returns {SenhaDesenhada}
 */
function paraAVersao(senha, versao) {
  if (aPartirDa(versao, 2, 33)) return senha;
  return { ...senha, blocos: senha.blocos.filter((bloco) => bloco.tipo !== 'imagem') };
}

/** @param {string | null} versao ex.: "2.39.0" @param {number} maior @param {number} menor @returns {boolean} */
function aPartirDa(versao, maior, menor) {
  const [daVersao = 0, menorDaVersao = 0] = String(versao ?? '').split('.').map(Number);
  return daVersao > maior || (daVersao === maior && menorDaVersao >= menor);
}

/**
 * A senha para o programa ou o app que vai imprimi-la. O código vai em imagem só da 2.39 em diante: o programa do
 * Linux anterior desenha uma imagem só (a do logo) e repetiria o logo no lugar do código.
 * @param {DadosDoCupom} dados @param {string | null} versao a do programa ou do app @returns {SenhaDesenhada}
 */
const senhaParaOPrograma = (dados, versao) => paraAVersao(senhaDesenhada(dados, { codigoEmLexend: aPartirDa(versao, 2, 39) }), versao);

module.exports = { paraAVersao, senhaDesenhada, senhaParaOPrograma };
