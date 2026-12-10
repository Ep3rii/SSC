/** @import { RelatorioDoPeriodo } from '../tipos' */
/** @import { AbaDaPlanilha } from '../comum/planilha-xlsx' */
const { gerarPlanilhaXlsx } = require('../comum/planilha-xlsx');

const NOME_DA_FILA = { recepcao: 'Recepção', consultorio: 'Consultório' };
/** @param {string} titulo @param {number} [largura] */
const texto = (titulo, largura) => ({ titulo, tipo: /** @type {const} */ ('texto'), largura });
/** @param {string} titulo */
const inteiro = (titulo) => ({ titulo, tipo: /** @type {const} */ ('inteiro') });
/** @param {string} titulo */
const minutos = (titulo) => ({ titulo: `${titulo} (min)`, tipo: /** @type {const} */ ('decimal') });

/** @param {RelatorioDoPeriodo} relatorio @param {string} fila @returns {[number | null, number | null]} espera e atendimento médios */
function mediasDaFila({ espera, atendimento }, fila) {
  const daFila = (/** @type {{ fila: string }} */ linha) => linha.fila === fila;
  return [espera.find(daFila)?.espera_media_min ?? null, atendimento.find(daFila)?.atendimento_medio_min ?? null];
}

/** @param {RelatorioDoPeriodo} relatorio @returns {AbaDaPlanilha} */
function abaDoResumo(relatorio) {
  const { de, ate, porStatus, agenda } = relatorio;
  /** @param {string | null} fila @param {string | null} status */
  const somar = (fila, status) => porStatus.filter((linha) => (!fila || linha.fila === fila) && (!status || linha.status === status))
    .reduce((soma, { total }) => soma + total, 0);
  const [esperaRecepcao, atendimentoRecepcao] = mediasDaFila(relatorio, 'recepcao');
  const [esperaConsultorio, atendimentoConsultorio] = mediasDaFila(relatorio, 'consultorio');
  return {
    nome: 'Resumo',
    colunas: [texto('Indicador', 34), { titulo: 'Valor', tipo: 'decimal', largura: 14 }],
    linhas: [
      ['Início do período', { tipo: 'data', valor: de }], ['Fim do período', { tipo: 'data', valor: ate }],
      ['Senhas do totem', somar('recepcao', null)], ['Senhas do consultório', somar('consultorio', null)],
      ['Finalizadas', somar(null, 'finalizada')], ['Ausentes', somar(null, 'ausente')], ['Canceladas', somar(null, 'cancelada')],
      ['Consultas agendadas', agenda.reduce((soma, { total }) => soma + total, 0)], ['Faltas na agenda', agenda.find(({ status }) => status === 'faltou')?.total ?? 0],
      ['Espera média na recepção (min)', esperaRecepcao], ['Atendimento médio na recepção (min)', atendimentoRecepcao],
      ['Espera média no consultório (min)', esperaConsultorio], ['Atendimento médio no consultório (min)', atendimentoConsultorio],
    ],
  };
}

/** @param {RelatorioDoPeriodo} relatorio @returns {AbaDaPlanilha[]} */
function abasDoRelatorio(relatorio) {
  const { porDia, porTipo, porProfissional, porConsultorio, porUsuario } = relatorio;
  return [
    abaDoResumo(relatorio),
    {
      nome: 'Por dia',
      colunas: [
        { titulo: 'Data', tipo: 'data', largura: 12 }, inteiro('Emitidas'), inteiro('Finalizadas'), inteiro('Ausentes'), minutos('Espera média'), minutos('Atendimento médio'),
      ],
      linhas: porDia.map((dia) => [dia.data, dia.emitidas, dia.finalizadas, dia.ausentes, dia.espera_media_min, dia.atendimento_medio_min]),
    },
    {
      nome: 'Por tipo de senha',
      colunas: [texto('Tipo', 26), texto('Letra', 8), inteiro('Emitidas'), inteiro('Chamadas'), minutos('Espera média'), minutos('Espera máxima'), minutos('Atendimento médio')],
      linhas: porTipo.map((tipo) => [
        tipo.tipo, tipo.letra, tipo.emitidas, tipo.chamadas, tipo.espera_media_min, tipo.espera_max_min, tipo.atendimento_medio_min,
      ]),
    },
    {
      nome: 'Por profissional',
      colunas: [texto('Profissional', 32), inteiro('Agendados'), inteiro('Atendidos'), inteiro('Faltas'), inteiro('Cancelados'), minutos('Espera média')],
      linhas: porProfissional.map((linha) => [linha.profissional, linha.agendados, linha.atendidos, linha.faltas, linha.cancelados, linha.espera_media_min]),
    },
    {
      nome: 'Por consultório',
      colunas: [texto('Consultório', 32), inteiro('Emitidas'), inteiro('Chamadas'), minutos('Espera média'), minutos('Atendimento médio')],
      linhas: porConsultorio.map((linha) => [linha.local, linha.emitidas, linha.chamadas, linha.espera_media_min, linha.atendimento_medio_min]),
    },
    {
      nome: 'Atendentes',
      colunas: [texto('Atendente', 30), texto('Fila', 14), inteiro('Chamadas')],
      linhas: porUsuario.map((linha) => [linha.nome, NOME_DA_FILA[/** @type {'recepcao' | 'consultorio'} */ (linha.fila)] ?? linha.fila, linha.chamadas]),
    },
  ];
}

/** @param {RelatorioDoPeriodo} relatorio @returns {Buffer} */
const gerarPlanilhaDoRelatorio = (relatorio) => gerarPlanilhaXlsx(abasDoRelatorio(relatorio));

module.exports = { abasDoRelatorio, gerarPlanilhaDoRelatorio };
