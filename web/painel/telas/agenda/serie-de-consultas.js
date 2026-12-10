// Consultas recorrentes: a janela de nova consulta pede a repetição, o servidor devolve a prévia das datas
// e só as livres são marcadas. Numa consulta da série, alterar e desmarcar perguntam "só esta" ou "esta e as próximas".
/** @import { Agendamento, ConsultaPreenchida, DadosDoFormulario, DataDaSerie } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataBrasileira } from '../../../shared/formatos-de-data.js';
import { comPlural } from '../../../shared/plural.js';
import { elemento } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { renderizar } from '../../nucleo/renderizacao.js';

const REPETICOES = [['', 'Não repete'], ['semanal', 'Toda semana'], ['quinzenal', 'A cada 2 semanas'], ['mensal', 'Todo mês (no mesmo dia)']];
const VEZES_PADRAO = 4;
/** @type {Record<DataDaSerie['situacao'], string>} */
const NOMES_DAS_SITUACOES = {
  livre: 'Livre', ocupada: 'Ocupado', sem_atendimento: 'Dia sem atendimento', bloqueada: 'Horário bloqueado', fora_do_horario: 'Fora do horário',
};

/** @param {ConsultaPreenchida | null} inicial @returns {string} só na consulta nova */
export function camposDaRepeticao(inicial) {
  const repetir = inicial?.repetir ?? '';
  return `
      <div class="grade formulario repeticao">
        <label>Repetir <select name="repetir" id="ag-repetir">${REPETICOES.map(([valor, nome]) => `<option value="${valor}" ${valor === repetir ? 'selected' : ''}>${nome}</option>`).join('')}</select></label>
        <label class="quantas-vezes" ${repetir ? '' : 'hidden'}>Quantas vezes <input type="number" name="vezes" min="2" max="52" value="${inicial?.vezes ?? VEZES_PADRAO}"></label>
      </div>`;
}

/** @returns {void} */
export function ligarCamposDaRepeticao() {
  const repetir = /** @type {HTMLSelectElement | null} */ (document.querySelector('#ag-repetir'));
  repetir?.addEventListener('change', () => { elemento('#modal .quantas-vezes').hidden = !repetir.value; });
}

/** @param {string} pergunta @returns {string} rádio "Só esta" / "Esta e as próximas" (name=serie) */
export const escolhaDaSerie = (pergunta) => `
      <fieldset class="escolha-da-serie"><legend>${escaparHtml(pergunta)}</legend>
        <label class="linha-check"><input type="radio" name="serie" value="esta" checked> Só esta</label>
        <label class="linha-check"><input type="radio" name="serie" value="proximas"> Esta e as próximas da série</label>
      </fieldset>`;

/** @param {DataDaSerie} data @returns {string} */
function itemDaPrevia({ data, hora, situacao, motivo }) {
  const detalhe = situacao === 'livre' ? '' : ` (${escaparHtml(motivo ?? '')})`;
  return `<li data-situacao="${situacao}"><strong>${escaparHtml(dataBrasileira(data))} às ${escaparHtml(hora)}</strong>
          <span class="situacao-da-data">${NOMES_DAS_SITUACOES[situacao]}${detalhe}</span></li>`;
}

/**
 * @param {DadosDoFormulario} dados os da janela de nova consulta
 * @param {(inicial: ConsultaPreenchida) => void} voltar reabre a janela de nova consulta com os mesmos dados
 * @returns {Promise<void>}
 */
export async function mostrarPreviaDaSerie(dados, voltar) {
  /** @type {{ datas: DataDaSerie[] }} */
  const { datas } = await chamarApi('/agendamentos/serie/previa', { metodo: 'POST', corpo: dados });
  const livres = datas.filter(({ situacao }) => situacao === 'livre').length;
  const preenchida = /** @type {ConsultaPreenchida} */ ({ ...dados, profissional_id: Number(dados.profissional_id), vezes: Number(dados.vezes) });
  // abre depois que a janela da consulta fecha
  setTimeout(() => {
    abrirJanela({
      titulo: `Série de ${datas.length} consultas`, ok: livres ? `Marcar as livres (${livres})` : 'Voltar e ajustar', largo: true,
      corpo: `
      <p>${escaparHtml(String(dados.paciente))}: ${livres === datas.length ? 'todas as datas estão livres.' : 'as datas que não estão livres serão puladas.'}</p>
      <ul class="previa-da-serie">${datas.map(itemDaPrevia).join('')}</ul>
      <button type="button" class="btn secundario" id="voltar-da-serie">Voltar e ajustar</button>`,
      aoConfirmar: async () => {
        if (livres) await marcarSerie(dados);
        else setTimeout(() => voltar(preenchida));
      },
    });
    elemento('#voltar-da-serie').addEventListener('click', () => voltar(preenchida));
  });
}

/** @param {DadosDoFormulario} dados @returns {Promise<void>} */
async function marcarSerie(dados) {
  /** @type {{ criadas: Agendamento[], puladas: DataDaSerie[] }} */
  const { criadas, puladas } = await chamarApi('/agendamentos/serie', { metodo: 'POST', corpo: dados });
  const pulou = puladas.length ? `; ${comPlural(puladas.length, 'data pulada', 'datas puladas')}` : '';
  mostrarAviso(`${comPlural(criadas.length, 'consulta marcada', 'consultas marcadas')}${pulou}.`, 'ok');
  estadoDoPainel.dataDaAgenda = criadas[0].data;
  if (estadoDoPainel.telaAtual === 'agenda') renderizar();
}
