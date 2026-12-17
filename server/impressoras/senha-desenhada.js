// A senha para o programa de impressão do totem, em trechos que ele desenha pelo driver da impressora (Windows) ou
// num PDF (Linux). As medidas seguem a senha impressa pelo navegador (web/totem/totem.css), para as duas saírem iguais.
/** @import { BlocoDaSenha, SenhaDesenhada } from '../tipos' */
/** @import { DadosDoCupom } from './cupom-da-senha' */
const { modulosDoQrCode } = require('../acompanhamento/qr-code');
const { dataEHora, pessoasAFrente } = require('./cupom-da-senha');

/** Tamanhos em pontos por largura do papel (totem.css: .impressao e .papel-58 .impressao). */
const MEDIDAS = {
  80: { clinica: 10, rotulo: 10, codigo: 50, codigoLongo: 42, tipo: 11, frente: 9.5, qr: 28, qrTexto: 9, rodape: 9.5, margem: 4 },
  58: { clinica: 8.5, rotulo: 8.5, codigo: 36, codigoLongo: 29, tipo: 9.5, frente: 8, qr: 24, qrTexto: 8, rodape: 7.5, margem: 4 },
};

/** @param {string} texto @param {number} pt @param {number} antesMm @param {{ negrito?: boolean, espacado?: boolean }} [estilo] @returns {BlocoDaSenha} */
const texto = (texto, pt, antesMm, { negrito = false, espacado = false } = {}) => ({ tipo: 'texto', texto, pt, negrito, antesMm, ...(espacado ? { espacado } : {}) });

/** @param {string | null} link @param {typeof MEDIDAS[80]} medidas @returns {BlocoDaSenha[]} */
function qrDoCelular(link, medidas) {
  if (!link) return [];
  return [{ tipo: 'qr', modulos: modulosDoQrCode(link), ladoMm: medidas.qr, antesMm: 4 }, texto('Acompanhe a fila pelo celular', medidas.qrTexto, 1)];
}

/** @param {DadosDoCupom} dados @returns {SenhaDesenhada} */
function senhaDesenhada({ clinica, codigo, tipo, aFrente, linkDoCelular, quando, largura }) {
  const medidas = MEDIDAS[largura];
  /** @type {BlocoDaSenha[]} */
  const blocos = [
    ...(clinica ? [texto(clinica, medidas.clinica, 0, { negrito: true })] : []),
    texto('SUA SENHA', medidas.rotulo, 4, { negrito: true, espacado: true }),
    // prefixo de 2 letras (MM001): menor, para caber na largura
    texto(codigo, codigo.length > 4 ? medidas.codigoLongo : medidas.codigo, 0, { negrito: true }),
    texto(tipo, medidas.tipo, 0, { negrito: true }),
    ...(aFrente === null ? [] : [texto(pessoasAFrente(aFrente), medidas.frente, 0.5)]),
    ...qrDoCelular(linkDoCelular, medidas),
    { tipo: 'tracejado', antesMm: 4 },
    texto('Acompanhe a chamada na TV.', medidas.rodape, 3),
    texto(dataEHora(quando), medidas.rodape, 1.5),
  ];
  return { largura, margemMm: medidas.margem, blocos };
}

module.exports = { senhaDesenhada };
