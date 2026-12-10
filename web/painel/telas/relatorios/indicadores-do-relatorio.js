// Indicadores dos Relatórios em três grupos de seis (Recepção, Consultório, Agenda), cada um com a variação em
// relação ao período anterior do mesmo tamanho. Seis por grupo: 6, 3 ou 2 colunas, sem buraco na última linha.
/** @import { IndicadoresDoPeriodo, RelatorioDoPeriodo } from '../../tipos-do-painel' */
/** @import { MelhorQuando } from './comparacao.js' */
import { variacao } from './comparacao.js';
import { minutos } from './tabelas-do-relatorio.js';

/**
 * @typedef {{ rotulo: string, valor: (numeros: IndicadoresDoPeriodo) => number | null, formato?: 'minutos' | 'porcento', melhorQuando: MelhorQuando }} Medida
 */

/** @param {IndicadoresDoPeriodo} numeros @param {string} fila @param {string[] | null} status @returns {number} */
const somar = ({ porStatus }, fila, status) => porStatus
  .filter((linha) => linha.fila === fila && (!status || status.includes(linha.status)))
  .reduce((soma, { total }) => soma + total, 0);

/** @param {IndicadoresDoPeriodo} numeros @param {string[]} status @returns {number} */
const naAgenda = ({ agenda }, status) => agenda.filter((linha) => status.includes(linha.status)).reduce((soma, { total }) => soma + total, 0);

/** @param {string} fila @returns {Medida[]} */
const medidasDaFila = (fila) => [
  { rotulo: 'Emitidas', valor: (numeros) => somar(numeros, fila, null), melhorQuando: null },
  { rotulo: 'Finalizadas', valor: (numeros) => somar(numeros, fila, ['finalizada']), melhorQuando: 'maior' },
  { rotulo: 'Ausentes', valor: (numeros) => somar(numeros, fila, ['ausente']), melhorQuando: 'menor' },
  { rotulo: 'Ainda na fila', valor: (numeros) => somar(numeros, fila, ['aguardando']), melhorQuando: null },
  { rotulo: 'Espera média', formato: 'minutos', melhorQuando: 'menor', valor: ({ espera }) => espera.find((linha) => linha.fila === fila)?.espera_media_min ?? null },
  {
    rotulo: 'Atendimento médio', formato: 'minutos', melhorQuando: null,
    valor: ({ atendimento }) => atendimento.find((linha) => linha.fila === fila)?.atendimento_medio_min ?? null,
  },
];

/** Faltas sobre as consultas que já tiveram desfecho (chegou, atendido ou faltou). @type {Medida[]} */
const MEDIDAS_DA_AGENDA = [
  { rotulo: 'Marcadas', valor: (numeros) => naAgenda(numeros, ['agendado', 'chegou', 'atendido', 'faltou']), melhorQuando: null },
  { rotulo: 'Atendidas', valor: (numeros) => naAgenda(numeros, ['atendido']), melhorQuando: 'maior' },
  { rotulo: 'Faltas', valor: (numeros) => naAgenda(numeros, ['faltou']), melhorQuando: 'menor' },
  { rotulo: 'Canceladas', valor: (numeros) => naAgenda(numeros, ['cancelado']), melhorQuando: 'menor' },
  {
    rotulo: 'Taxa de faltas', formato: 'porcento', melhorQuando: 'menor',
    valor: (numeros) => {
      const comDesfecho = naAgenda(numeros, ['chegou', 'atendido', 'faltou']);
      return comDesfecho ? Math.round((naAgenda(numeros, ['faltou']) / comDesfecho) * 100) : null;
    },
  },
  { rotulo: 'Ainda a acontecer', valor: (numeros) => naAgenda(numeros, ['agendado']), melhorQuando: null },
];

/** @param {number | null} valor @param {Medida['formato']} formato @returns {string} */
const formatar = (valor, formato) => {
  if (formato === 'minutos') return minutos(valor);
  if (formato === 'porcento') return valor === null ? '—' : `${valor}%`;
  return String(valor ?? 0);
};

/** @param {Medida} medida @param {RelatorioDoPeriodo} relatorio @returns {string} */
function cartaoDaMedida({ rotulo, valor, formato, melhorQuando }, relatorio) {
  const atual = valor(relatorio);
  const comparada = relatorio.anterior ? variacao(atual, valor(relatorio.anterior), melhorQuando) : null;
  const rodape = comparada
    ? `<small class="variacao ${comparada.sentido}" title="${comparada.titulo}">${comparada.texto}</small>`
    : '<small class="variacao vazia" aria-hidden="true">sem comparação</small>';
  return `<div class="indicador"><span>${rotulo}</span><strong>${formatar(atual, formato)}</strong>${rodape}</div>`;
}

/** @param {string} titulo @param {string} dica @param {string} classe @param {Medida[]} medidas @param {RelatorioDoPeriodo} relatorio @returns {string} */
const grupo = (titulo, dica, classe, medidas, relatorio) => `
    <section class="grupo-de-indicadores ${classe}">
      <h2>${titulo} <span class="dica">${dica}</span></h2>
      <div class="indicadores-do-grupo">${medidas.map((medida) => cartaoDaMedida(medida, relatorio)).join('')}</div>
    </section>`;

/**
 * Os grupos que o filtro deixa: a fila da recepção some com o filtro "Consultório", e o consultório e a agenda
 * somem com "Recepção" ou com um tipo de senha (que é só da recepção).
 * @param {RelatorioDoPeriodo} relatorio @param {{ fila: string, tipo_id: string }} filtros
 * @returns {string}
 */
export function gruposDeIndicadores(relatorio, { fila, tipo_id: tipo }) {
  const recepcao = fila !== 'consultorio';
  const consultorio = fila !== 'recepcao' && !tipo;
  return [
    recepcao ? grupo('Recepção', 'senhas do totem', 'grupo-recepcao', medidasDaFila('recepcao'), relatorio) : '',
    consultorio ? grupo('Consultório', 'senhas de consulta', 'grupo-consultorio', medidasDaFila('consultorio'), relatorio) : '',
    consultorio ? grupo('Agenda', 'segue só o período e o profissional', 'grupo-agenda', MEDIDAS_DA_AGENDA, relatorio) : '',
  ].join('');
}

/** Barras proporcionais à hora mais movimentada do período. @param {RelatorioDoPeriodo} relatorio @returns {string} */
export function senhasPorHora({ porHora }) {
  const horas = [...new Set(porHora.map(({ hora }) => hora))];
  const maior = Math.max(1, ...porHora.map(({ emitidas }) => emitidas));
  /** @param {string} hora @param {string} fila */
  const emitidas = (hora, fila) => porHora.find((linha) => linha.hora === hora && linha.fila === fila)?.emitidas || 0;
  const linhas = horas.map((hora) => {
    const [recepcao, consultorio] = [emitidas(hora, 'recepcao'), emitidas(hora, 'consultorio')];
    return `<tr><td class="h-hora"><strong>${hora}h</strong></td><td>
            <div class="barra" style="width:${(recepcao / maior) * 100}%" title="Recepção: ${recepcao}"></div>
            <div class="barra consultorio" style="width:${(consultorio / maior) * 100}%" title="Consultório: ${consultorio}"></div>
          </td><td class="h-totais" aria-label="${recepcao} na recepção, ${consultorio} no consultório">${recepcao} · ${consultorio}</td></tr>`;
  }).join('');
  return `<div class="cartao">
        <h2>Senhas emitidas por hora
          <span class="legenda"><span><i class="ponto recepcao"></i>Recepção</span><span><i class="ponto consultorio"></i>Consultório</span></span>
        </h2>
        ${horas.length ? `<table class="tabela tabela-horas"><tbody>${linhas}</tbody></table>` : '<p class="vazio-msg">Sem dados.</p>'}
      </div>`;
}
