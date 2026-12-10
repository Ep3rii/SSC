/** @import { RelatorioDoPeriodo } from '../../tipos-do-painel' */
import { minutos } from './tabelas-do-relatorio.js';

/** @param {string} rotulo @param {string | number} valor @returns {string} */
const indicador = (rotulo, valor) => `<div class="indicador"><span>${rotulo}</span><strong>${valor}</strong></div>`;

/** @param {RelatorioDoPeriodo} relatorio @returns {string} */
export function indicadoresDoPeriodo({ porStatus, espera, atendimento, agenda }) {
  /** @param {string | null} fila @param {string[] | null} status */
  const somar = (fila, status) => porStatus
    .filter((linha) => (!fila || linha.fila === fila) && (!status || status.includes(linha.status)))
    .reduce((soma, { total }) => soma + total, 0);
  /** @param {string} fila */
  const esperaMedia = (fila) => espera.find((linha) => linha.fila === fila)?.espera_media_min ?? null;
  /** @param {string} fila */
  const atendimentoMedio = (fila) => atendimento.find((linha) => linha.fila === fila)?.atendimento_medio_min ?? null;
  const faltas = agenda.find(({ status }) => status === 'faltou')?.total || 0;
  return [
    indicador('Senhas do totem', somar('recepcao', null)),
    indicador('Senhas do consultório', somar('consultorio', null)),
    indicador('Agendados / faltas', `${agenda.reduce((soma, { total }) => soma + total, 0)} / ${faltas}`),
    indicador('Ainda na fila', somar(null, ['aguardando'])),
    indicador('Finalizadas', somar(null, ['finalizada'])),
    indicador('Ausentes', somar(null, ['ausente'])),
    indicador('Espera na recepção', minutos(esperaMedia('recepcao'))),
    indicador('Espera no consultório', minutos(esperaMedia('consultorio'))),
    indicador('Atendimento na recepção', minutos(atendimentoMedio('recepcao'))),
    indicador('Atendimento no consultório', minutos(atendimentoMedio('consultorio'))),
  ].join('\n      ');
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
