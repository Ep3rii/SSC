/** @import { RelatorioDoPeriodo } from '../tipos' */
const { documentoCsv, linhaCsv } = require('../comum/csv');

const NOME_DA_FILA = { recepcao: 'Recepção', consultorio: 'Consultório' };

/** Número com vírgula, como o Excel em português espera; sem valor fica vazio. @param {number | null} valor @returns {string} */
const numero = (valor) => (valor === null || valor === undefined ? '' : String(valor).replace('.', ','));
/** @param {string} iso AAAA-MM-DD @returns {string} DD/MM/AAAA */
const dataBr = (iso) => iso.split('-').reverse().join('/');

/**
 * @param {string} titulo
 * @param {string[]} colunas
 * @param {unknown[][]} linhas
 * @returns {string[]} título, cabeçalho, linhas e uma linha em branco
 */
const secao = (titulo, colunas, linhas) => [linhaCsv([titulo]), linhaCsv(colunas), ...linhas.map(linhaCsv), ''];

/** @param {RelatorioDoPeriodo} relatorio @returns {string} */
function gerarCsvDoRelatorio(relatorio) {
  const { de, ate, porDia, porTipo, porProfissional, porConsultorio, porUsuario } = relatorio;
  return documentoCsv([
    linhaCsv([`Relatório do SSC de ${dataBr(de)} a ${dataBr(ate)}`]), '',
    ...secao('Por dia', ['Data', 'Emitidas', 'Finalizadas', 'Ausentes', 'Espera média (min)', 'Atendimento médio (min)'],
      porDia.map((dia) => [dataBr(dia.data), dia.emitidas, dia.finalizadas, dia.ausentes, numero(dia.espera_media_min), numero(dia.atendimento_medio_min)])),
    ...secao('Por tipo de senha', ['Tipo', 'Letra', 'Emitidas', 'Chamadas', 'Espera média (min)', 'Espera máxima (min)', 'Atendimento médio (min)'],
      porTipo.map((tipo) => [
        tipo.tipo, tipo.letra, tipo.emitidas, tipo.chamadas, numero(tipo.espera_media_min), numero(tipo.espera_max_min), numero(tipo.atendimento_medio_min),
      ])),
    ...secao('Por profissional (agenda)', ['Profissional', 'Agendados', 'Atendidos', 'Faltas', 'Cancelados', 'Espera média (min)'],
      porProfissional.map((linha) => [linha.profissional, linha.agendados, linha.atendidos, linha.faltas, linha.cancelados, numero(linha.espera_media_min)])),
    ...secao('Por consultório', ['Consultório', 'Emitidas', 'Chamadas', 'Espera média (min)', 'Atendimento médio (min)'],
      porConsultorio.map((linha) => [linha.local, linha.emitidas, linha.chamadas, numero(linha.espera_media_min), numero(linha.atendimento_medio_min)])),
    ...secao('Chamadas por atendente', ['Atendente', 'Fila', 'Chamadas'],
      porUsuario.map((linha) => [linha.nome, NOME_DA_FILA[/** @type {'recepcao' | 'consultorio'} */ (linha.fila)] ?? linha.fila, linha.chamadas])),
  ]);
}

module.exports = { gerarCsvDoRelatorio };
