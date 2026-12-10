// Cartão "Lista de espera" da Agenda: quem espera uma vaga. Quando um horário vaga, quem combina com ele fica destacado.
/** @import { HorarioLiberado, PedidoDeEspera } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataBrasileira } from '../../../shared/formatos-de-data.js';
import { comPlural } from '../../../shared/plural.js';

const NOMES_DOS_PERIODOS = { qualquer: 'qualquer período', manha: 'manhã', tarde: 'tarde' };
const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** O horário vago e quem combina com ele; null sem destaque. */
export const destaqueDaEspera = {
  /** @type {HorarioLiberado | null} */
  horario: null,
  /** @type {Set<number>} */
  ids: new Set(),
};

/** Os pedidos desenhados por último: as ações agem sobre eles. @type {PedidoDeEspera[]} */
export let pedidosNaTela = [];

/** @param {string | undefined} id @returns {PedidoDeEspera | undefined} */
export const pedidoNaTela = (id) => pedidosNaTela.find((pedido) => pedido.id === Number(id));

/** @param {HorarioLiberado} horario @returns {Promise<void>} */
export async function destacarInteressados(horario) {
  const { profissional_id: profissionalId, data, hora } = horario;
  /** @type {number[]} */
  const ids = await chamarApi(`/lista-de-espera/interessados?profissional_id=${profissionalId}&data=${data}&hora=${hora}`);
  Object.assign(destaqueDaEspera, { horario, ids: new Set(ids) });
}

/** @returns {void} */
export function limparDestaqueDaEspera() {
  Object.assign(destaqueDaEspera, { horario: null, ids: new Set() });
}

/** @param {PedidoDeEspera} pedido @returns {string} ex.: "Dra. Ana · manhã · seg/qua" */
function preferenciaDoPedido({ profissional_nome: profissional, periodo, dias_semana: dias }) {
  const quando = dias ? dias.split(',').map((dia) => DIAS_CURTOS[Number(dia)]).join('/') : 'qualquer dia';
  return `${profissional || 'Qualquer profissional'} · ${NOMES_DOS_PERIODOS[periodo] ?? periodo} · ${quando}`;
}

/** @param {PedidoDeEspera} pedido @returns {string} */
function itemAguardando(pedido) {
  const combina = destaqueDaEspera.ids.has(pedido.id);
  const quem = escaparHtml(pedido.paciente);
  return `
          <li class="aguardando${combina ? ' combina' : ''}">
            <div><strong>${quem}</strong>${pedido.telefone ? ` · ${escaparHtml(pedido.telefone)}` : ''}${combina ? ' <span class="selo-combina">combina com o horário</span>' : ''}
              <div class="dica">${escaparHtml(preferenciaDoPedido(pedido))} · desde ${escaparHtml(dataBrasileira(pedido.criado_em.slice(0, 10)))}</div>
              ${pedido.observacoes ? `<div class="dica">${escaparHtml(pedido.observacoes)}</div>` : ''}</div>
            <div class="acoes">
              <button class="btn pequeno claro" data-acao="encaixarEspera" data-id="${pedido.id}" aria-label="Encaixar ${quem}">Encaixar</button>
              <button class="btn pequeno link" data-acao="editarEspera" data-id="${pedido.id}" aria-label="Editar pedido de ${quem}">Editar</button>
              <button class="btn pequeno link perigo-texto" data-acao="situacaoEspera" data-situacao="desistiu" data-id="${pedido.id}"
                aria-label="${quem} desistiu">Desistiu</button>
            </div>
          </li>`;
}

/** @param {PedidoDeEspera[]} encerrados @returns {string} */
function encerradosRecentes(encerrados) {
  if (!encerrados.length) return '';
  const itens = encerrados.map((pedido) => `
            <li class="encerrado"><span>${escaparHtml(pedido.paciente)} · <span class="dica">${pedido.situacao === 'encaixado' ? 'encaixado' : 'desistiu'}</span></span>
              <button class="btn pequeno link" data-acao="situacaoEspera" data-situacao="aguardando" data-id="${pedido.id}">Voltar para a lista</button></li>`).join('');
  return `<details class="encerrados-da-espera"><summary>Encerrados recentemente (${encerrados.length})</summary><ul>${itens}</ul></details>`;
}

/** @returns {string} */
function avisoDoHorarioVago() {
  const { horario } = destaqueDaEspera;
  if (!horario) return '';
  return `
        <p class="aviso-tema horario-vago" role="note">Horário vago: ${escaparHtml(dataBrasileira(horario.data))} às ${escaparHtml(horario.hora)}
          · ${escaparHtml(horario.profissional_nome || 'profissional')}. Quem combina está destacado; "Encaixar" já usa este horário.
          <button class="btn pequeno link" data-acao="limparDestaqueDaEspera">Limpar</button></p>`;
}

/** @param {PedidoDeEspera[]} pedidos @returns {string} */
export function cartaoDaListaDeEspera(pedidos) {
  pedidosNaTela = pedidos;
  const aguardando = pedidos.filter(({ situacao }) => situacao === 'aguardando');
  // quem combina com o horário vago aparece primeiro
  const ordenados = [...aguardando].sort((um, outro) => Number(destaqueDaEspera.ids.has(outro.id)) - Number(destaqueDaEspera.ids.has(um.id)));
  const lista = aguardando.length ? `<ul class="pedidos-de-espera">${ordenados.map(itemAguardando).join('')}</ul>`
    : '<p class="dica">Ninguém na lista de espera. Quando um paciente quiser um horário que não há, adicione-o aqui.</p>';
  return `
      <section class="cartao lista-de-espera">
        <div class="topo-da-secao">
          <h2>Lista de espera <span class="contador">${comPlural(aguardando.length, 'pessoa', 'pessoas')}</span></h2>
          <button class="btn secundario" data-acao="novoPedidoDeEspera">+ Adicionar</button>
        </div>
        ${avisoDoHorarioVago()}
        ${lista}
        ${encerradosRecentes(pedidos.filter(({ situacao }) => situacao !== 'aguardando'))}
      </section>`;
}
