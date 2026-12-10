// Indicadores dos Relatórios: um resumo neutro do que aconteceu, em três grupos (Recepção, Consultório, Agenda).
// Dois cartões em destaque por grupo e quatro discretos. A comparação com o período anterior vem em palavras e sem
// cor de julgamento; a cor de alerta fica só para o que pede ação: senhas de dias anteriores não encerradas.
/** @import { IndicadoresDoPeriodo, RelatorioDoPeriodo } from '../../tipos-do-painel' */
/** @import { FormatoDoNumero, ReferenciaDaComparacao } from './comparacao.js' */
import { escaparHtml } from '../../../shared/escapar-html.js';
import { numeroFormatado, referenciaDaComparacao, textoDaComparacao } from './comparacao.js';

/**
 * @typedef {{ rotulo: string, valor: (numeros: IndicadoresDoPeriodo) => number | null, formato?: FormatoDoNumero, curto?: string,
 *   destaque?: boolean, vazio?: string, explicacao?: string }} Medida
 */

/** @param {IndicadoresDoPeriodo} numeros @param {string} fila @param {string[] | null} status @returns {number} */
const somar = ({ porStatus }, fila, status) => porStatus
  .filter((linha) => linha.fila === fila && (!status || status.includes(linha.status)))
  .reduce((soma, { total }) => soma + total, 0);

/** @param {IndicadoresDoPeriodo} numeros @param {string[]} status @returns {number} */
const naAgenda = ({ agenda }, status) => agenda.filter((linha) => status.includes(linha.status)).reduce((soma, { total }) => soma + total, 0);

/** @param {'recepcao' | 'consultorio'} fila @returns {Medida[]} sem "Pessoas aguardando", que tem cartão próprio */
const medidasDaFila = (fila) => [
  {
    rotulo: 'Tempo médio de espera', curto: 'Espera', formato: 'minutos', destaque: true, vazio: 'Nenhuma senha chamada',
    explicacao: 'Média do tempo entre emitir a senha e chamá-la, considerando só as senhas chamadas.',
    valor: ({ espera }) => espera.find((linha) => linha.fila === fila)?.espera_media_min ?? null,
  },
  { rotulo: 'Senhas emitidas', valor: (numeros) => somar(numeros, fila, null) },
  { rotulo: 'Atendimentos concluídos', valor: (numeros) => somar(numeros, fila, ['finalizada']), explicacao: 'Senhas finalizadas no atendimento.' },
  { rotulo: 'Ausentes ao chamado', valor: (numeros) => somar(numeros, fila, ['ausente']), explicacao: 'Senhas chamadas cujo paciente não apareceu.' },
  {
    rotulo: 'Tempo médio de atendimento', curto: 'Atendimento', formato: 'minutos', vazio: 'Nenhum atendimento concluído',
    explicacao: 'Média do tempo entre chamar e finalizar, considerando só os atendimentos concluídos.',
    valor: ({ atendimento }) => atendimento.find((linha) => linha.fila === fila)?.atendimento_medio_min ?? null,
  },
];

/** @param {IndicadoresDoPeriodo} numeros @returns {number} consultas que não foram canceladas */
const marcadas = (numeros) => naAgenda(numeros, ['agendado', 'chegou', 'atendido', 'faltou']);

/** @type {Medida[]} */
const MEDIDAS_DA_AGENDA = [
  { rotulo: 'Consultas marcadas', valor: marcadas, destaque: true, explicacao: 'Consultas do período, sem as canceladas.' },
  {
    rotulo: 'Taxa de faltas', formato: 'porcento', destaque: true, vazio: 'Nenhuma consulta realizada ainda',
    explicacao: 'Faltas sobre as consultas que já aconteceram (atendidas, com check-in ou faltas).',
    valor: (numeros) => {
      const comDesfecho = naAgenda(numeros, ['chegou', 'atendido', 'faltou']);
      return comDesfecho ? Math.round((naAgenda(numeros, ['faltou']) / comDesfecho) * 100) : null;
    },
  },
  { rotulo: 'Consultas atendidas', valor: (numeros) => naAgenda(numeros, ['atendido']) },
  { rotulo: 'Faltas', valor: (numeros) => naAgenda(numeros, ['faltou']) },
  { rotulo: 'Cancelamentos', valor: (numeros) => naAgenda(numeros, ['cancelado']) },
  { rotulo: 'Ainda vão acontecer', valor: (numeros) => naAgenda(numeros, ['agendado']), explicacao: 'Consultas marcadas que ainda não aconteceram.' },
];

/** O "i": a explicação abre ao passar o mouse ou ao tocar (icone-de-informacao.js). @param {string | undefined} explicacao @returns {string} */
const iconeDeInformacao = (explicacao) => (explicacao
  ? `<button type="button" class="info" aria-expanded="false" aria-label="Como é calculado: ${escaparHtml(explicacao)}"
      data-explicacao="${escaparHtml(explicacao)}">i</button>` : '');

/**
 * @param {string} rotulo @param {string} valor @param {string} linha
 * @param {{ destaque?: boolean, alerta?: boolean, explicacao?: string, semValor?: boolean }} opcoes
 */
const cartao = (rotulo, valor, linha, { destaque, alerta, explicacao, semValor }) => `
        <div class="indicador ${destaque ? 'destaque' : 'discreto'}${alerta ? ' pede-acao' : ''}">
          <span class="rotulo-do-indicador">${rotulo}${iconeDeInformacao(explicacao)}</span>
          <strong${semValor ? ' class="sem-valor"' : ''}>${valor}</strong>
          ${linha}
        </div>`;

/** @param {Medida} medida @param {RelatorioDoPeriodo} relatorio @param {ReferenciaDaComparacao} referencia @returns {string} */
function cartaoDaMedida(medida, relatorio, referencia) {
  const atual = medida.valor(relatorio);
  const anterior = relatorio.anterior ? medida.valor(relatorio.anterior) : null;
  const valor = atual === null ? escaparHtml(medida.vazio ?? 'Sem dados') : numeroFormatado(atual, medida.formato);
  const comparacao = `<small class="comparacao">${textoDaComparacao(atual, anterior, medida, referencia)}</small>`;
  return cartao(medida.rotulo, valor, comparacao, { destaque: medida.destaque, explicacao: medida.explicacao, semValor: atual === null });
}

/** @param {number} antigas senhas de dias passados ainda aguardando @param {boolean} incluiHoje @returns {string} */
function avisoDePendencia(antigas, incluiHoje) {
  if (!antigas) return '';
  const quantas = antigas === 1 ? '1 senha ficou' : `${antigas} senhas ficaram`;
  return `<small class="pendencia">${incluiHoje ? `Mais ${antigas} de dias anteriores sem encerrar.` : `${quantas} sem encerrar.`}
          Use o Fechamento do dia, no fim da página.</small>`;
}

/**
 * Hoje no período: a fila de agora; as de dias anteriores que ficaram aguardando são o que pede ação (encerrar no
 * Fechamento do dia). Só dias passados: o número é das senhas que não foram encerradas naqueles dias.
 * @param {RelatorioDoPeriodo} relatorio @param {'recepcao' | 'consultorio'} fila @returns {string}
 */
function cartaoDeAguardando(relatorio, fila) {
  const noPeriodo = somar(relatorio, fila, ['aguardando']);
  const incluiHoje = Boolean(relatorio.hoje && relatorio.hoje >= relatorio.de && relatorio.hoje <= relatorio.ate);
  const agora = relatorio.aguardando_hoje.find((linha) => linha.fila === fila)?.total ?? 0;
  const antigas = incluiHoje ? noPeriodo - agora : noPeriodo;
  const pendencia = avisoDePendencia(antigas, incluiHoje);
  if (incluiHoje) {
    return cartao('Pessoas aguardando', String(agora), `<small class="comparacao">Na fila agora, em tempo real</small>${pendencia}`, {
      destaque: true, alerta: antigas > 0, explicacao: 'Senhas de hoje que ainda não foram chamadas.',
    });
  }
  return cartao('Senhas não encerradas', String(antigas), antigas ? pendencia : '<small class="comparacao">Todas as senhas do período foram encerradas</small>', {
    destaque: true, alerta: antigas > 0, explicacao: 'Senhas desses dias que ficaram aguardando e não foram chamadas nem encerradas.',
  });
}

/**
 * @param {{ titulo: string, dica: string, classe: string, aviso?: string, vazio?: string, fila?: 'recepcao' | 'consultorio' }} cabecalho
 *   vazio: a mensagem quando tudo é zero; fila: o grupo tem o cartão "Pessoas aguardando"
 * @param {Medida[]} medidas @param {RelatorioDoPeriodo} relatorio
 * @returns {string}
 */
function grupo({ titulo, dica, classe, aviso, vazio, fila }, medidas, relatorio) {
  const referencia = referenciaDaComparacao(relatorio, relatorio.hoje ?? relatorio.ate);
  const tudoZerado = medidas.every(({ valor }) => !valor(relatorio));
  const cartoes = medidas.map((medida) => cartaoDaMedida(medida, relatorio, referencia));
  // "Pessoas aguardando" é o segundo destaque das filas
  if (fila) cartoes.splice(1, 0, cartaoDeAguardando(relatorio, fila));
  const conteudo = vazio && tudoZerado
    ? `<p class="grupo-vazio">${vazio}</p>`
    : `<div class="indicadores-do-grupo">${cartoes.join('')}</div>`;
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
 * @param {RelatorioDoPeriodo} relatorio @param {{ fila: string, tipo_id: string }} filtros
 * @returns {string}
 */
export function gruposDeIndicadores(relatorio, { fila, tipo_id: tipo }) {
  const recepcao = fila !== 'consultorio';
  const consultorio = fila !== 'recepcao' && !tipo;
  return [
    recepcao ? grupo({ titulo: 'Recepção', dica: 'senhas do totem', classe: 'grupo-recepcao', fila: 'recepcao' }, medidasDaFila('recepcao'), relatorio) : '',
    consultorio ? grupo({
      titulo: 'Consultório', dica: 'senhas de consulta', classe: 'grupo-consultorio', vazio: 'Nenhuma senha de consultório no período.', fila: 'consultorio',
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
