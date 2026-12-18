/** @import { Senha } from '../../tipos-do-painel' */
import { escaparHtml } from '../../../shared/escapar-html.js';
import { horaDe, minutosEntre } from '../../../shared/formatos-de-data.js';
import { rotuloDoTipo } from '../../nucleo/tipo-da-senha.js';
import { rechamarTravado } from './trava-do-rechamar.js';

/** @param {Senha | null} atual @param {string} nomeDoLocal @returns {string} */
export function blocoDaSenhaAtual(atual, nomeDoLocal) {
  if (!atual) {
    return `
      <div class="topo-atual"><h2>Em atendimento</h2></div>
      <div class="vazio-atual"><strong>Nenhuma senha</strong>${escaparHtml(nomeDoLocal)} está livre.</div>`;
  }
  const vezes = atual.vezes_chamada > 1 ? ` (${atual.vezes_chamada}x)` : '';
  return `
      <div class="topo-atual">
        <h2>${atual.status === 'chamada' ? `Chamada${vezes}` : 'Em atendimento'}</h2>
        <span class="cronometro"><i class="ponto"></i><span id="cronometro" data-desde="${escaparHtml(atual.chamada_em)}">00:00</span></span>
      </div>
      <div class="codigo-gigante">${escaparHtml(atual.codigo)}</div>
      ${atual.paciente ? `<div class="paciente-atual">${escaparHtml(atual.paciente)}</div>` : ''}
      <div class="detalhes-atual">
        <div><span>Tipo</span><strong>${rotuloDoTipo(atual)}</strong></div>
        <div><span>Chegada</span><strong>${horaDe(atual.criada_em)}</strong></div>
        <div><span>Espera</span><strong>${minutosEntre(atual.criada_em, /** @type {string} */ (atual.chamada_em))} min</strong></div>
      </div>`;
}

/**
 * Botões conforme a fila e a situação: no guichê, encaminhar ao consultório vem primeiro.
 * @param {Senha | null} atual
 * @param {'recepcao' | 'consultorio'} fila
 * @returns {string}
 */
export function botoesDaSenhaAtual(atual, fila) {
  if (!atual) return '';
  /** @param {string} classes @param {string} atributos @param {string} texto */
  const botao = (classes, atributos, texto) => `<button class="btn claro${classes}" ${atributos} data-id="${atual.id}">${texto}</button>`;
  const rechamar = rechamarTravado(atual.id)
    ? botao('', 'disabled title="A TV está anunciando esta senha. O Rechamar volta em alguns segundos."', 'Rechamada')
    : botao('', 'data-acao="rechamar" aria-keyshortcuts="R"', 'Rechamar');
  /** @param {boolean} largo */
  const finalizar = (largo) => botao(largo ? ' largo' : '', 'data-acao="status" data-status="finalizada" aria-keyshortcuts="F"', 'Finalizar');
  const ausente = botao('', 'data-acao="status" data-status="ausente" aria-keyshortcuts="A"', 'Ausente');
  const chamada = atual.status === 'chamada';
  if (fila === 'recepcao') {
    const botoes = botao(' largo', 'data-acao="encaminhar" aria-keyshortcuts="E"', 'Encaminhar ao consultório') + rechamar + (chamada ? ausente : '') + finalizar(false);
    return `<div class="acoes-atual${chamada ? ' tres' : ''}">${botoes}</div>`;
  }
  if (!chamada) return `<div class="acoes-atual">${rechamar}${finalizar(false)}</div>`;
  const iniciar = botao('', 'data-acao="status" data-status="em_atendimento" aria-keyshortcuts="I"', 'Iniciar atendimento');
  return `<div class="acoes-atual tres">${rechamar}${iniciar}${ausente}${finalizar(true)}</div>`;
}
