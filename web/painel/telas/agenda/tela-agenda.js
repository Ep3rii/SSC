/** @import { Agendamento } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { consultasNaTela } from '../../nucleo/consultas-na-tela.js';
import { areaDeConteudo, campoDoEvento } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { cartaoDoCalendario, ligarCalendarioDaAgenda, periodoDoCalendario } from './calendario-da-agenda.js';
import { cartaoDoDia } from './consultas-do-dia.js';

/** @returns {string} */
function filtroDeProfissional() {
  const opcoes = estadoDoPainel.profissionais.filter(({ ativo }) => ativo).map((profissional) => {
    const marcado = Number(estadoDoPainel.profissionalFiltrado) === profissional.id ? 'selected' : '';
    return `<option value="${profissional.id}" data-detalhe="${escaparHtml(profissional.especialidade || '')}" ${marcado}>${escaparHtml(profissional.nome)}</option>`;
  }).join('');
  return `<select id="filtro-prof" aria-label="Filtrar por profissional">
          <option value="">Todos os profissionais</option>
          ${opcoes}
        </select>`;
}

/** @returns {Promise<void>} */
export async function desenharAgenda() {
  const { de, ate } = periodoDoCalendario();
  const filtro = estadoDoPainel.profissionalFiltrado ? `&profissional_id=${estadoDoPainel.profissionalFiltrado}` : '';
  /** @type {Agendamento[]} */
  const consultas = await chamarApi(`/agendamentos?de=${de}&ate=${ate}${filtro}`);
  consultasNaTela.lista = consultas;
  areaDeConteudo().innerHTML = `
    <div class="cabecalho">
      <div>
        <h1>Agenda</h1>
        <div class="subtitulo">Consultas marcadas por profissional</div>
      </div>
      <div class="ferramentas">
        ${filtroDeProfissional()}
        <button class="btn" data-acao="novoAgendamento">+ Novo agendamento</button>
      </div>
    </div>
    <div class="agenda">
      ${cartaoDoCalendario(consultas)}
      ${cartaoDoDia(consultas.filter(({ data }) => data === estadoDoPainel.dataDaAgenda))}
    </div>`;
  areaDeConteudo().querySelector('#filtro-prof')?.addEventListener('change', (evento) => {
    estadoDoPainel.profissionalFiltrado = campoDoEvento(evento.target).value;
    renderizar();
  });
  ligarCalendarioDaAgenda();
}
