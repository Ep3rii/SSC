/** @import { Agendamento, ConsultaPreenchida, DadosDoFormulario, Profissional } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataBrasileira, dataIsoLocal, horaMinutoLocal } from '../../../shared/formatos-de-data.js';
import { elemento } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel, usuarioTemPerfil } from '../../nucleo/estado-do-painel.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { GradeDeHorarios } from './grade-de-horarios.js';
import { ehHoraMinuto } from './horarios-da-agenda.js';
import { limparDestaqueDaEspera } from './lista-de-espera.js';
import { camposDaRepeticao, escolhaDaSerie, ligarCamposDaRepeticao, mostrarPreviaDaSerie } from './serie-de-consultas.js';

/** @param {Agendamento | null} consulta @param {Profissional[]} profissionais @param {ConsultaPreenchida | null} inicial @returns {number | string} */
function profissionalPreEscolhido(consulta, profissionais, inicial) {
  const unico = profissionais.length === 1 ? profissionais[0].id : '';
  return consulta?.profissional_id || inicial?.profissional_id || Number(estadoDoPainel.profissionalFiltrado) || unico;
}

/** Não se agenda no passado; na edição, a data original continua válida. @param {Agendamento | null} consulta @param {ConsultaPreenchida | null} inicial */
function datasIniciais(consulta, inicial) {
  const hoje = dataIsoLocal();
  const daAgenda = estadoDoPainel.dataDaAgenda < hoje ? hoje : estadoDoPainel.dataDaAgenda;
  return { dataMinima: consulta && consulta.data < hoje ? consulta.data : hoje, dataInicial: consulta?.data || inicial?.data || daAgenda };
}

/**
 * @param {Agendamento | null} consulta @param {Profissional[]} profissionais @param {ConsultaPreenchida | null} inicial
 * @returns {{ preEscolhido: number | string, dataMinima: string, dataInicial: string }}
 */
const valoresIniciais = (consulta, profissionais, inicial) => ({
  preEscolhido: profissionalPreEscolhido(consulta, profissionais, inicial), ...datasIniciais(consulta, inicial),
});

/**
 * Nova consulta: repetição; consulta da série: "só esta" ou "as próximas"; encaixe: o pedido da lista de espera.
 * @param {Agendamento | null} consulta @param {ConsultaPreenchida | null} inicial @returns {{ antes: string, depois: string }}
 */
function camposDoCaso(consulta, inicial) {
  const daSerie = consulta?.serie_id ? escolhaDaSerie('Esta consulta faz parte de uma série. Aplicar a mudança a:') : '';
  const doPedido = inicial?.lista_de_espera_id ? `<input type="hidden" name="lista_de_espera_id" value="${inicial.lista_de_espera_id}">` : '';
  return { antes: consulta ? '' : camposDaRepeticao(inicial), depois: `${daSerie}${doPedido}` };
}

/**
 * @param {Agendamento | null} consulta @param {Profissional[]} profissionais @param {ConsultaPreenchida | null} inicial
 * @returns {string}
 */
function campos(consulta, profissionais, inicial) {
  const { preEscolhido, dataMinima, dataInicial } = valoresIniciais(consulta, profissionais, inicial);
  const extras = camposDoCaso(consulta, inicial);
  const opcoes = profissionais.map(({ id, nome, especialidade }) => (
    `<option value="${id}" data-detalhe="${escaparHtml(especialidade || '')}" ${id === Number(preEscolhido) ? 'selected' : ''}>${escaparHtml(nome)}</option>`)).join('');
  const preenchida = consulta ?? inicial;
  /** @param {'paciente' | 'telefone' | 'documento' | 'observacoes' | 'hora'} campo */
  const valor = (campo) => escaparHtml(preenchida?.[campo] || '');
  return `
      <label>Nome do paciente <input name="paciente" required maxlength="120" value="${valor('paciente')}"></label>
      <div class="grade formulario">
        <label>Telefone <input name="telefone" maxlength="30" inputmode="tel" value="${valor('telefone')}"></label>
        <label>Documento (CPF/cartão) <input name="documento" maxlength="30" value="${valor('documento')}"></label>
      </div>
      <div class="grade formulario">
        <label>Profissional
          <select name="profissional_id" id="ag-prof" required>
            <option value="">Selecione…</option>
            ${opcoes}
          </select>
        </label>
        <label>Data <input type="date" name="data" id="ag-data" required min="${dataMinima}" value="${escaparHtml(dataInicial)}"></label>
      </div>
      <div class="campo-horarios">
        <span class="rotulo-campo">Horário <span id="ag-hora-escolhida" class="hora-escolhida"></span></span>
        <input type="hidden" name="hora" id="ag-hora" value="${valor('hora')}">
        <div id="ag-horarios" class="horarios" role="radiogroup" aria-label="Horários disponíveis"></div>
        <label class="encaixe">Encaixe em outro horário <input id="ag-encaixe" placeholder="hh:mm" inputmode="numeric" maxlength="5" autocomplete="off"></label>
      </div>
      ${extras.antes}
      <label>Observações <textarea name="observacoes" rows="2" maxlength="500">${valor('observacoes')}</textarea></label>
      ${extras.depois}`;
}

/**
 * Na edição, o horário original continua aceito mesmo que já tenha passado.
 * @param {Agendamento | null} consulta
 * @param {string} data
 * @param {string} hora
 * @returns {void}
 */
function exigirHorarioValido(consulta, data, hora) {
  if (!hora) throw new Error('Escolha um horário livre na grade ou informe um encaixe (por exemplo, 14:30).');
  if (!ehHoraMinuto(hora)) throw new Error(`O encaixe "${hora}" não é um horário: use horas e minutos, por exemplo 14:30.`);
  const passou = data < dataIsoLocal() || (data === dataIsoLocal() && hora < horaMinutoLocal());
  const original = data === consulta?.data && hora === consulta?.hora;
  if (passou && !original) throw new Error(`O horário ${hora} de ${dataBrasileira(data)} já passou. Escolha outro horário ou outra data.`);
}

/** @param {Agendamento | null} consulta @param {DadosDoFormulario} dados @returns {Promise<void>} */
async function salvarConsulta(consulta, dados) {
  const data = String(dados.data);
  const hora = String(dados.hora || '');
  exigirHorarioValido(consulta, data, hora);
  if (!consulta && dados.repetir) {
    await mostrarPreviaDaSerie(dados, (inicial) => abrirAgendamento(null, inicial));
    return;
  }
  /** @type {{ outras_alteradas?: number }} */
  const salva = await chamarApi(consulta ? `/agendamentos/${consulta.id}` : '/agendamentos', { metodo: consulta ? 'PUT' : 'POST', corpo: dados });
  const daSerie = salva.outras_alteradas ? ` As próximas ${salva.outras_alteradas} da série também mudaram.` : '';
  mostrarAviso(`Agendado: ${dataBrasileira(data)} às ${hora}.${daSerie}`, 'ok');
  if (dados.lista_de_espera_id) limparDestaqueDaEspera();
  estadoDoPainel.dataDaAgenda = data;
  if (estadoDoPainel.telaAtual === 'agenda') renderizar();
}

/**
 * @param {Agendamento | null} [consulta] null para uma consulta nova
 * @param {ConsultaPreenchida | null} [inicial] a consulta nova já preenchida (encaixe, ou volta da prévia da série)
 * @returns {void}
 */
export function abrirAgendamento(consulta = null, inicial = null) {
  const profissionais = estadoDoPainel.profissionais.filter(({ ativo, id }) => ativo || id === consulta?.profissional_id);
  if (!profissionais.length) {
    const comoResolver = usuarioTemPerfil('gerente') ? 'Cadastre um profissional antes (menu Profissionais).' : 'Nenhum profissional cadastrado. Peça ao gerente para cadastrar.';
    mostrarAviso(comoResolver, 'erro');
    return;
  }
  abrirJanela({
    titulo: consulta ? 'Editar consulta' : 'Nova consulta',
    ok: consulta ? 'Salvar' : 'Agendar',
    largo: true,
    corpo: campos(consulta, profissionais, inicial),
    aoConfirmar: (dados) => salvarConsulta(consulta, dados),
  });
  ligarCamposDaRepeticao();
  const grade = new GradeDeHorarios(consulta);
  const carregar = () => grade.carregar();
  elemento('#ag-prof').addEventListener('change', carregar);
  elemento('#ag-data').addEventListener('change', carregar);
  carregar();
}
