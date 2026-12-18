/** @import { CorpoDaRequisicao, DadosDaImpressora, ImpressoraDoComputador } from '../tipos' */
const { ErroHttp } = require('../comum/erro-http');
const { exigirOpcao, exigirPreenchido, textoOuNulo } = require('../comum/campos-da-requisicao');
const { LINGUAGENS_DE_IMPRESSAO } = require('./linguagens-de-impressao');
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

/**
 * Impressora num computador do totem: o programa de impressão dele e o nome da impressora como o sistema a chama.
 * @param {CorpoDaRequisicao} corpo @param {(id: string) => ImpressoraDoComputador[]} impressorasDoPrograma @returns {DadosDaImpressora}
 */
function validarImpressoraDoComputador(corpo, impressorasDoPrograma) {
  const programaId = String(corpo.programa_id);
  const impressoraLocal = String(corpo.impressora_local ?? '').trim();
  if (!impressorasDoPrograma(programaId).some(({ nome }) => nome === impressoraLocal)) {
    throw new ErroHttp(400, `Impressora "${impressoraLocal.slice(0, 60)}" não encontrada no computador do totem: escolha uma das impressoras instaladas nele.`);
  }
  return {
    nome: exigirPreenchido(textoOuNulo(corpo.nome, 40), 'o nome da impressora'), endereco: '', porta: PORTA_DAS_TERMICAS,
    largura: exigirLargura(corpo.largura), padrao: corpo.padrao === true, programa_id: programaId, impressora_local: impressoraLocal,
    linguagem: String(exigirOpcao(corpo.linguagem ?? 'automatico', LINGUAGENS_DE_IMPRESSAO, 'Como imprimir')),
  };
}

/**
 * Térmica de rede (endereço e porta) ou impressora de um computador do totem (programa_id).
 * @param {CorpoDaRequisicao} corpo @param {(id: string) => ImpressoraDoComputador[]} impressorasDoPrograma @returns {DadosDaImpressora}
 */
function validarImpressora(corpo, impressorasDoPrograma) {
  if (corpo.programa_id) return validarImpressoraDoComputador(corpo, impressorasDoPrograma);
  const endereco = String(corpo.endereco ?? '').trim();
  if (!ENDERECO_NA_REDE.test(endereco)) {
    throw new ErroHttp(400, `Endereço da impressora inválido: recebido "${endereco.slice(0, 40)}", esperado o IP (ex.: 192.168.0.50) ou o nome na rede.`);
  }
  return {
    nome: exigirPreenchido(textoOuNulo(corpo.nome, 40), 'o nome da impressora'), endereco,
    porta: exigirPorta(corpo.porta), largura: exigirLargura(corpo.largura), padrao: corpo.padrao === true, programa_id: null, impressora_local: null,
    // a térmica de rede recebe ESC/POS do próprio servidor
    linguagem: 'automatico',
  };
}

module.exports = { validarImpressora };
