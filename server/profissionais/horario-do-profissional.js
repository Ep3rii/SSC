// Horário de atendimento de cada profissional (ex.: "Dra. Ana só às terças e quintas, das 8h às 12h").
// Guardado como JSON: { "2": [["08:00", "12:00"], ["14:00", "18:00"]] }, com o dia da semana (0 = domingo) e até
// três intervalos por dia. Sem horário próprio (null), vale o horário da clínica, como antes da v2.23.
/** @import { HorarioDoProfissional } from '../tipos' */
const { exigirHoraMinuto } = require('../comum/campos-da-requisicao');
const { diaDaSemanaDoIso } = require('../comum/datas-iso');
const { ErroHttp } = require('../comum/erro-http');

const INTERVALOS_POR_DIA = 3;
const DIAS_NO_PLURAL = ['aos domingos', 'às segundas-feiras', 'às terças-feiras', 'às quartas-feiras', 'às quintas-feiras', 'às sextas-feiras', 'aos sábados'];

/** @param {unknown} intervalo @returns {[string, string]} */
function validarIntervalo(intervalo) {
  if (!Array.isArray(intervalo) || intervalo.length !== 2) throw new ErroHttp(400, 'Cada intervalo do horário é [início, fim], no formato HH:MM.');
  const [inicio, fim] = intervalo.map(exigirHoraMinuto);
  if (fim <= inicio) throw new ErroHttp(400, `No horário, o fim (${fim}) deve ser depois do início (${inicio}).`);
  return [inicio, fim];
}

/** @param {string} dia @param {unknown} intervalos @returns {[string, string][]} em ordem, sem sobreposição */
function validarDia(dia, intervalos) {
  if (!/^[0-6]$/.test(dia)) throw new ErroHttp(400, `Horário: dia da semana inválido (recebido "${dia.slice(0, 5)}", esperado 0 = domingo a 6 = sábado).`);
  if (!Array.isArray(intervalos) || !intervalos.length || intervalos.length > INTERVALOS_POR_DIA) {
    throw new ErroHttp(400, `Horário: de 1 até ${INTERVALOS_POR_DIA} intervalos por dia.`);
  }
  const ordenados = intervalos.map(validarIntervalo).sort(([um], [outro]) => um.localeCompare(outro));
  ordenados.slice(1).forEach(([inicio], posicao) => {
    if (inicio < ordenados[posicao][1]) throw new ErroHttp(400, `Horário: os intervalos ${ordenados[posicao].join('–')} e ${ordenados[posicao + 1].join('–')} se sobrepõem.`);
  });
  return ordenados;
}

/** @param {unknown} valor @returns {HorarioDoProfissional | null} */
function validarHorario(valor) {
  if (valor === null || valor === undefined) return null;
  if (typeof valor !== 'object' || Array.isArray(valor)) throw new ErroHttp(400, 'Horário em formato inválido: esperado { "dia": [["HH:MM", "HH:MM"]] }.');
  const dias = Object.entries(valor);
  if (!dias.length) throw new ErroHttp(400, 'Marque pelo menos um dia de atendimento, ou use o horário da clínica.');
  const emOrdem = [...dias].sort(([um], [outro]) => um.localeCompare(outro));
  return Object.fromEntries(emOrdem.map(([dia, intervalos]) => [dia, validarDia(dia, intervalos)]));
}

/** @param {HorarioDoProfissional | null} horario @param {string} data AAAA-MM-DD @returns {[string, string][] | null} null = o horário da clínica */
function intervalosDoDia(horario, data) {
  if (!horario) return null;
  return horario[String(diaDaSemanaDoIso(data))] ?? [];
}

/** @param {string} data @returns {string} ex.: "às segundas-feiras" */
const diaNoPlural = (data) => DIAS_NO_PLURAL[diaDaSemanaDoIso(data)];

module.exports = { diaNoPlural, intervalosDoDia, validarHorario, validarIntervalo };
