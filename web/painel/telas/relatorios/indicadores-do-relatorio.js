// Indicadores dos Relatórios em três grupos (Recepção, Consultório, Agenda). Em cada um, dois cartões em
// destaque (o que pede atenção: espera e fila; na agenda, faltas) e quatro discretos. Cada cartão traz a
// diferença para o período anterior e, se a clínica definiu, a meta: a cor de alerta só vem da meta.
/** @import { IndicadoresDoPeriodo, MetasDoRelatorio, RelatorioDoPeriodo } from '../../tipos-do-painel' */
/** @import { FormatoDoNumero, MelhorQuando } from './comparacao.js' */
import { avaliarMeta, numeroFormatado, variacao } from './comparacao.js';

/**
 * @typedef {{ rotulo: string, valor: (numeros: IndicadoresDoPeriodo) => number | null, formato?: FormatoDoNumero, melhorQuando: MelhorQuando,
 *   destaque?: boolean, meta?: keyof MetasDoRelatorio, vazio?: string, explicacao?: string }} Medida
 */

/** @param {IndicadoresDoPeriodo} numeros @param {string} fila @param {string[] | null} status @returns {number} */
const somar = ({ porStatus }, fila, status) => porStatus
  .filter((linha) => linha.fila === fila && (!status || status.includes(linha.status)))
  .reduce((soma, { total }) => soma + total, 0);

/** @param {IndicadoresDoPeriodo} numeros @param {string[]} status @returns {number} */
const naAgenda = ({ agenda }, status) => agenda.filter((linha) => status.includes(linha.status)).reduce((soma, { total }) => soma + total, 0);

/** @param {'recepcao' | 'consultorio'} fila @returns {Medida[]} os destaques primeiro */
const medidasDaFila = (fila) => [
  {
    rotulo: 'Espera média', formato: 'minutos', melhorQuando: 'menor', destaque: true, meta: fila === 'recepcao' ? 'espera_recepcao' : 'espera_consultorio',
    vazio: 'Sem senhas chamadas', explicacao: 'Média do tempo entre emitir a senha e chamá-la, nas senhas chamadas.',
    valor: ({ espera }) => espera.find((linha) => linha.fila === fila)?.espera_media_min ?? null,
  },
  {
    rotulo: 'Ainda na fila', melhorQuando: 'menor', destaque: true, meta: 'fila',
    explicacao: 'Senhas emitidas no período que ainda aguardam ser chamadas.', valor: (numeros) => somar(numeros, fila, ['aguardando']),
  },
  { rotulo: 'Emitidas', valor: (numeros) => somar(numeros, fila, null), melhorQuando: null },
  { rotulo: 'Finalizadas', valor: (numeros) => somar(numeros, fila, ['finalizada']), melhorQuando: 'maior' },
  { rotulo: 'Ausentes', valor: (numeros) => somar(numeros, fila, ['ausente']), melhorQuando: 'menor' },
  {
    rotulo: 'Atendimento médio', formato: 'minutos', melhorQuando: null, vazio: 'Sem atendimentos finalizados',
    explicacao: 'Média do tempo entre chamar e finalizar, só nas senhas finalizadas.',
    valor: ({ atendimento }) => atendimento.find((linha) => linha.fila === fila)?.atendimento_medio_min ?? null,
  },
];

/** @param {IndicadoresDoPeriodo} numeros @returns {number} consultas que não foram canceladas */
const marcadas = (numeros) => naAgenda(numeros, ['agendado', 'chegou', 'atendido', 'faltou']);

/** Faltas sobre as consultas que já tiveram desfecho (chegou, atendido ou faltou). @type {Medida[]} */
const MEDIDAS_DA_AGENDA = [
  {
    rotulo: 'Taxa de faltas', formato: 'porcento', melhorQuando: 'menor', destaque: true, meta: 'faltas', vazio: 'Sem consultas concluídas',
    explicacao: 'Faltas sobre as consultas que já aconteceram (atendidas, com check-in ou faltas).',
    valor: (numeros) => {
      const comDesfecho = naAgenda(numeros, ['chegou', 'atendido', 'faltou']);
      return comDesfecho ? Math.round((naAgenda(numeros, ['faltou']) / comDesfecho) * 100) : null;
    },
  },
  { rotulo: 'Marcadas', valor: marcadas, melhorQuando: null, destaque: true, explicacao: 'Consultas no período, sem as canceladas.' },
  { rotulo: 'Atendidas', valor: (numeros) => naAgenda(numeros, ['atendido']), melhorQuando: 'maior' },
  { rotulo: 'Faltas', valor: (numeros) => naAgenda(numeros, ['faltou']), melhorQuando: 'menor' },
  { rotulo: 'Canceladas', valor: (numeros) => naAgenda(numeros, ['cancelado']), melhorQuando: 'menor' },
  { rotulo: 'Ainda a acontecer', valor: (numeros) => naAgenda(numeros, ['agendado']), melhorQuando: null },
];

/** @param {Medida} medida @param {number | null} atual @param {MetasDoRelatorio} metas @returns {{ classe: string, html: string }} */
function linhaDaMeta({ meta, formato }, atual, metas) {
  if (!meta) return { classe: '', html: '' };
  const avaliacao = avaliarMeta(atual, metas[meta], formato);
  if (!avaliacao) return { classe: '', html: metas[meta] === null ? '<small class="meta sem-meta">Sem meta definida</small>' : '' };
  return { classe: avaliacao.situacao === 'acima' ? ' acima-da-meta' : '', html: `<small class="meta ${avaliacao.situacao}">${avaliacao.texto}</small>` };
}

/** @param {Medida} medida @param {RelatorioDoPeriodo & { metas: MetasDoRelatorio }} relatorio @returns {string} */
function cartaoDaMedida(medida, relatorio) {
  const { rotulo, valor, formato, melhorQuando, destaque, vazio, explicacao } = medida;
  const atual = valor(relatorio);
  const comparada = relatorio.anterior ? variacao(atual, valor(relatorio.anterior), melhorQuando, formato) : null;
  const meta = linhaDaMeta(medida, atual, relatorio.metas);
  const numero = atual === null ? `<strong class="sem-valor">${vazio ?? 'Sem dados'}</strong>` : `<strong>${numeroFormatado(atual, formato)}</strong>`;
  const comparacao = comparada
    ? `<small class="variacao ${comparada.sentido}" title="${comparada.titulo}">${comparada.texto}</small>`
    : '<small class="variacao sem-base">Sem comparação disponível</small>';
  return `<div class="indicador ${destaque ? 'destaque' : 'discreto'}${meta.classe}"${explicacao ? ` title="${explicacao}"` : ''}>
          <span>${rotulo}</span>${numero}${meta.html}${comparacao}${destaque && explicacao ? `<small class="explicacao">${explicacao}</small>` : ''}
        </div>`;
}

/**
 * @param {{ titulo: string, dica: string, classe: string, aviso?: string, vazio?: string }} cabecalho vazio: a mensagem quando tudo é zero
 * @param {Medida[]} medidas @param {RelatorioDoPeriodo & { metas: MetasDoRelatorio }} relatorio
 * @returns {string}
 */
function grupo({ titulo, dica, classe, aviso, vazio }, medidas, relatorio) {
  const tudoZerado = medidas.every(({ valor }) => !valor(relatorio));
  const conteudo = vazio && tudoZerado
    ? `<p class="grupo-vazio">${vazio}</p>`
    : `<div class="indicadores-do-grupo">${medidas.map((medida) => cartaoDaMedida(medida, relatorio)).join('')}</div>`;
  return `
    <section class="grupo-de-indicadores ${classe}">
      <h2>${titulo} <span class="dica">${dica}</span></h2>
      ${aviso ? `<p class="alcance-dos-filtros">${aviso}</p>` : ''}
      ${conteudo}
    </section>`;
}

/**
 * Os grupos que o filtro deixa: a fila da recepção some com o filtro "Consultório", e o consultório e a agenda
 * somem com "Recepção" ou com um tipo de senha (que é só da recepção).
 * @param {RelatorioDoPeriodo & { metas: MetasDoRelatorio }} relatorio @param {{ fila: string, tipo_id: string }} filtros
 * @returns {string}
 */
export function gruposDeIndicadores(relatorio, { fila, tipo_id: tipo }) {
  const recepcao = fila !== 'consultorio';
  const consultorio = fila !== 'recepcao' && !tipo;
  return [
    recepcao ? grupo({ titulo: 'Recepção', dica: 'senhas do totem', classe: 'grupo-recepcao' }, medidasDaFila('recepcao'), relatorio) : '',
    consultorio ? grupo({
      titulo: 'Consultório', dica: 'senhas de consulta', classe: 'grupo-consultorio', vazio: 'Nenhuma senha de consultório no período.',
    }, medidasDaFila('consultorio'), relatorio) : '',
    consultorio ? grupo({
      titulo: 'Agenda', dica: 'consultas marcadas', classe: 'grupo-agenda', aviso: 'Filtros aplicados à agenda: período e profissional.',
      vazio: 'Nenhum agendamento no período.',
    }, MEDIDAS_DA_AGENDA, relatorio) : '',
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
