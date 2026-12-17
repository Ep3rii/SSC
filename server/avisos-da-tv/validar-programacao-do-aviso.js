// Programação de um aviso da TV (v2.28): em que dias da semana, em que horários e quantas vezes por rodada.
const { ErroHttp } = require('../comum/erro-http');
const { validarIntervalo } = require('../profissionais/horario-do-profissional');

const MAXIMO_DE_HORARIOS = 3;
const FREQUENCIA_MAXIMA = 3;
const TODOS_OS_DIAS = 7;

/** @param {unknown} valor @returns {boolean} */
const vazio = (valor) => valor === undefined || valor === null || valor === '';

/** @param {unknown} valor @returns {number[] | null} dias da semana (0 = domingo); null = todos */
function exigirDias(valor) {
  if (vazio(valor)) return null;
  if (!Array.isArray(valor)) throw new ErroHttp(400, `Dias do aviso inválidos: esperada uma lista de 0 (domingo) a 6 (sábado), recebido ${typeof valor}.`);
  const dias = [...new Set(valor.map(Number))].sort((um, outro) => um - outro);
  const invalido = dias.find((dia) => !Number.isInteger(dia) || dia < 0 || dia > 6);
  if (invalido !== undefined) throw new ErroHttp(400, `Dia do aviso inválido: recebido ${String(invalido).slice(0, 10)}, esperado de 0 (domingo) a 6 (sábado).`);
  if (!dias.length) throw new ErroHttp(400, 'Escolha pelo menos um dia da semana para o aviso, ou "Todos os dias".');
  return dias.length === TODOS_OS_DIAS ? null : dias;
}

/** @param {unknown} valor @returns {[string, string][] | null} horários em ordem, sem sobreposição; null = o dia todo */
function exigirHorarios(valor) {
  if (vazio(valor)) return null;
  if (!Array.isArray(valor) || !valor.length || valor.length > MAXIMO_DE_HORARIOS) {
    throw new ErroHttp(400, `Horários do aviso: de 1 a ${MAXIMO_DE_HORARIOS} intervalos, cada um [início, fim] no formato HH:MM.`);
  }
  const horarios = valor.map(validarIntervalo).sort(([um], [outro]) => um.localeCompare(outro));
  horarios.slice(1).forEach(([inicio], posicao) => {
    if (inicio < horarios[posicao][1]) throw new ErroHttp(400, `Horários do aviso: ${horarios[posicao].join('–')} e ${horarios[posicao + 1].join('–')} se sobrepõem.`);
  });
  return horarios;
}

/** @param {unknown} valor @returns {number} de 1 a 3 vezes por rodada */
function exigirFrequencia(valor) {
  if (vazio(valor)) return 1;
  const vezes = Number(valor);
  if (Number.isInteger(vezes) && vezes >= 1 && vezes <= FREQUENCIA_MAXIMA) return vezes;
  throw new ErroHttp(400, `Frequência do aviso inválida: recebido "${String(valor).slice(0, 10)}", esperado de 1 a ${FREQUENCIA_MAXIMA} vezes por rodada.`);
}

/**
 * @param {{ dias?: unknown, horarios?: unknown, frequencia?: unknown }} corpo
 * @returns {{ dias: number[] | null, horarios: [string, string][] | null, frequencia: number }}
 */
const validarProgramacaoDoAviso = ({ dias, horarios, frequencia }) => ({
  dias: exigirDias(dias), horarios: exigirHorarios(horarios), frequencia: exigirFrequencia(frequencia),
});

module.exports = { validarProgramacaoDoAviso };
