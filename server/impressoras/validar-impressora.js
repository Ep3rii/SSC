/** @import { CorpoDaRequisicao, DadosDaImpressora } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');
const { exigirPreenchido, textoOuNulo } = require('../comum/campos-da-requisicao');
const { PORTA_DAS_TERMICAS } = require('./procurar-impressoras');

/** IP (192.168.0.50) ou nome na rede local (impressora-recepcao): o servidor conecta direto, sem "http://". */
const ENDERECO_NA_REDE = /^(?:\d{1,3}(?:\.\d{1,3}){3}|[A-Za-z0-9](?:[A-Za-z0-9.-]{0,61}[A-Za-z0-9])?)$/;

/** @param {unknown} valor @returns {number} */
function exigirPorta(valor) {
  if (valor === undefined || valor === null || valor === '') return PORTA_DAS_TERMICAS;
  const porta = Number(valor);
  if (Number.isInteger(porta) && porta >= 1 && porta <= 65535) return porta;
  throw new ErroHttp(400, `Porta da impressora inválida: recebido "${String(valor).slice(0, 10)}", esperado de 1 a 65535 (as térmicas usam 9100).`);
}

/** @param {unknown} valor @returns {58 | 80} */
function exigirLargura(valor) {
  if (valor === undefined || valor === null || valor === '') return 80;
  const largura = Number(valor);
  if (largura === 58 || largura === 80) return largura;
  throw new ErroHttp(400, `Largura do papel inválida: recebido "${String(valor).slice(0, 10)}", esperado 58 ou 80 (mm).`);
}

/** @param {CorpoDaRequisicao} corpo @returns {DadosDaImpressora} */
function validarImpressora(corpo) {
  const endereco = String(corpo.endereco ?? '').trim();
  if (!ENDERECO_NA_REDE.test(endereco)) {
    throw new ErroHttp(400, `Endereço da impressora inválido: recebido "${endereco.slice(0, 40)}", esperado o IP (ex.: 192.168.0.50) ou o nome na rede.`);
  }
  return {
    nome: exigirPreenchido(textoOuNulo(corpo.nome, 40), 'o nome da impressora'), endereco,
    porta: exigirPorta(corpo.porta), largura: exigirLargura(corpo.largura), padrao: corpo.padrao === true,
  };
}

module.exports = { validarImpressora };
