/** @import { Agendamento, PedidoDeEspera } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { consultasNaTela } from '../../nucleo/consultas-na-tela.js';
import { areaDeConteudo, campoDoEvento } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel, usuarioTemPerfil } from '../../nucleo/estado-do-painel.js';
import { estadoVazio } from '../../nucleo/estado-vazio.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { cartaoDoCalendario, ligarCalendarioDaAgenda, periodoDoCalendario } from './calendario-da-agenda.js';
import { cartaoDoDia } from './consultas-do-dia.js';
import { carregarIndisponibilidades, descricaoDoDiaSemAtendimento, indisponibilidadesNaTela } from './indisponibilidades-da-agenda.js';
import { cartaoDaListaDeEspera } from './lista-de-espera.js';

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

/** A agenda é por profissional: sem nenhum ativo, não há o que marcar. @returns {boolean} */
function semProfissionais() {
  if (estadoDoPainel.profissionais.some(({ ativo }) => ativo)) return false;
  areaDeConteudo().innerHTML = `
    <div class="cabecalho"><div><h1>Agenda</h1><div class="subtitulo">Consultas marcadas por profissional</div></div></div>
    <div class="cartao">${estadoVazio({
    titulo: 'Nenhum profissional cadastrado',
    texto: 'A agenda marca consultas para cada profissional. Cadastre os profissionais (e, se quiser, o consultório de cada um) para começar a agendar.',
    passo: { rotulo: 'Cadastrar profissionais', perfil: 'gerente', tela: 'profissionais' },
  })}</div>`;
  return true;
}

/** @returns {Promise<void>} */
export async function desenharAgenda() {
  if (semProfissionais()) return;
  const { de, ate } = periodoDoCalendario();
  const filtro = estadoDoPainel.profissionalFiltrado ? `&profissional_id=${estadoDoPainel.profissionalFiltrado}` : '';
  const [consultas, indisponiveis, pedidos] = await Promise.all([
    /** @type {Promise<Agendamento[]>} */ (chamarApi(`/agendamentos?de=${de}&ate=${ate}${filtro}`)),
    carregarIndisponibilidades({ de, ate, profissionalId: estadoDoPainel.profissionalFiltrado }),
    /** @type {Promise<PedidoDeEspera[]>} */ (chamarApi('/lista-de-espera')),
  ]);
  consultasNaTela.lista = consultas;
  Object.assign(indisponibilidadesNaTela, indisponiveis);
  const dia = estadoDoPainel.dataDaAgenda;
  const doDia = {
    feriado: descricaoDoDiaSemAtendimento(indisponiveis.dias, dia),
    bloqueios: indisponiveis.bloqueios.filter(({ data_inicio: inicio, data_fim: fim }) => inicio <= dia && fim >= dia),
  };
  areaDeConteudo().innerHTML = `
    <div class="cabecalho">
      <div>
        <h1>Agenda</h1>
        <div class="subtitulo">Consultas marcadas por profissional</div>
      </div>
      <div class="ferramentas">
        ${filtroDeProfissional()}
        ${usuarioTemPerfil('gerente') ? '<button class="btn secundario" data-acao="diasSemAtendimento">Dias sem atendimento</button>' : ''}
        <button class="btn secundario" data-acao="bloquearHorario">Bloquear horário</button>
        <button class="btn" data-acao="novoAgendamento">+ Nova consulta</button>
      </div>
    </div>
    <div class="agenda">
      ${cartaoDoCalendario(consultas, indisponiveis.dias, estadoDoPainel.profissionais.find(({ id }) => id === Number(estadoDoPainel.profissionalFiltrado)) ?? null)}
      ${cartaoDoDia(consultas.filter(({ data }) => data === dia), doDia)}
      ${cartaoDaListaDeEspera(pedidos)}
    </div>`;
  areaDeConteudo().querySelector('#filtro-prof')?.addEventListener('change', (evento) => {
    estadoDoPainel.profissionalFiltrado = campoDoEvento(evento.target).value;
    renderizar();
  });
  ligarCalendarioDaAgenda();
}
