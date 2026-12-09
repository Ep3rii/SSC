/** @import { Agendamento, DadosDoFormulario, Profissional } from '../../tipos-do-painel' */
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

/** @param {Agendamento | null} consulta @param {Profissional[]} profissionais @returns {string} */
function campos(consulta, profissionais) {
  const hoje = dataIsoLocal();
  const preEscolhido = consulta?.profissional_id || Number(estadoDoPainel.profissionalFiltrado) || (profissionais.length === 1 ? profissionais[0].id : '');
  // não se agenda no passado; na edição, a data original continua válida
  const dataMinima = consulta && consulta.data < hoje ? consulta.data : hoje;
  const dataInicial = consulta?.data || (estadoDoPainel.dataDaAgenda < hoje ? hoje : estadoDoPainel.dataDaAgenda);
  const opcoes = profissionais.map(({ id, nome, especialidade }) => (
    `<option value="${id}" data-detalhe="${escaparHtml(especialidade || '')}" ${id === Number(preEscolhido) ? 'selected' : ''}>${escaparHtml(nome)}</option>`)).join('');
  /** @param {'paciente' | 'telefone' | 'documento' | 'observacoes' | 'hora'} campo */
  const valor = (campo) => escaparHtml(consulta?.[campo] || '');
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
      <label>Observações <textarea name="observacoes" rows="2" maxlength="500">${valor('observacoes')}</textarea></label>`;
}

/**
 * Na edição, o horário original continua aceito mesmo que já tenha passado.
 * @param {Agendamento | null} consulta
 * @param {string} data
 * @param {string} hora
 * @returns {void}
 */
function exigirHorarioValido(consulta, data, hora) {
  if (!ehHoraMinuto(hora)) throw new Error(`Escolha um horário livre ou informe um encaixe no formato hh:mm (recebido: "${hora}").`);
  const passou = data < dataIsoLocal() || (data === dataIsoLocal() && hora < horaMinutoLocal());
  const original = data === consulta?.data && hora === consulta?.hora;
  if (passou && !original) throw new Error(`O horário ${hora} de ${dataBrasileira(data)} já passou. Escolha outro horário ou outra data.`);
}

/** @param {Agendamento | null} consulta @param {DadosDoFormulario} dados @returns {Promise<void>} */
async function salvarConsulta(consulta, dados) {
  const data = String(dados.data);
  const hora = String(dados.hora || '');
  exigirHorarioValido(consulta, data, hora);
  await chamarApi(consulta ? `/agendamentos/${consulta.id}` : '/agendamentos', { metodo: consulta ? 'PUT' : 'POST', corpo: dados });
  mostrarAviso(`Agendado: ${dataBrasileira(data)} às ${hora}.`, 'ok');
  estadoDoPainel.dataDaAgenda = data;
  if (estadoDoPainel.telaAtual === 'agenda') renderizar();
}

/** @param {Agendamento | null} [consulta] null para uma consulta nova @returns {void} */
export function abrirAgendamento(consulta = null) {
  const profissionais = estadoDoPainel.profissionais.filter(({ ativo, id }) => ativo || id === consulta?.profissional_id);
  if (!profissionais.length) {
    const comoResolver = usuarioTemPerfil('gerente') ? 'Cadastre um profissional antes (menu Profissionais).' : 'Nenhum profissional cadastrado. Peça ao gerente para cadastrar.';
    mostrarAviso(comoResolver, 'erro');
    return;
  }
  abrirJanela({
    titulo: consulta ? 'Editar agendamento' : 'Novo agendamento',
    ok: consulta ? 'Salvar' : 'Agendar',
    largo: true,
    corpo: campos(consulta, profissionais),
    aoConfirmar: (dados) => salvarConsulta(consulta, dados),
  });
  const grade = new GradeDeHorarios(consulta);
  const carregar = () => grade.carregar();
  elemento('#ag-prof').addEventListener('change', carregar);
  elemento('#ag-data').addEventListener('change', carregar);
  carregar();
}
