/** @import { Agendamento } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataIsoLocal, horaMinutoLocal } from '../../../shared/formatos-de-data.js';
import { elemento } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { ehHoraMinuto, formatarEncaixe, horariosDaAgenda } from './horarios-da-agenda.js';

/** @param {string} hora @param {string | undefined} ocupadoPor @param {boolean} passou @param {boolean} marcado @returns {string} */
function botaoDoHorario(hora, ocupadoPor, passou, marcado) {
  const motivo = ocupadoPor ? `Ocupado: ${ocupadoPor}` : passou ? 'Horário já passou' : 'Livre';
  return `<button type="button" class="horario ${ocupadoPor ? 'ocupado' : ''}" role="radio" data-h="${hora}" aria-checked="${marcado}"
        aria-label="${hora}, ${escaparHtml(motivo.toLowerCase())}" title="${escaparHtml(motivo)}" tabindex="-1" ${ocupadoPor || passou ? 'disabled' : ''}>${hora}</button>`;
}

/** @param {number} livres @param {boolean} diaPassou @returns {string} */
function avisoSemHorario(livres, diaPassou) {
  if (livres) return '';
  const texto = diaPassou ? 'Esta data já passou. Escolha outra data.' : 'Nenhum horário livre neste dia. Use um encaixe ou escolha outra data.';
  return `<p class="dica sem-horario">${texto}</p>`;
}

/** Setas andam pelos horários livres, pulando os indisponíveis. @param {HTMLElement} grade @param {KeyboardEvent} evento @returns {void} */
function navegarNosHorarios(grade, evento) {
  const livres = /** @type {HTMLElement[]} */ ([...grade.querySelectorAll('.horario:not(:disabled)')]);
  const posicao = livres.indexOf(/** @type {HTMLElement} */ (document.activeElement));
  if (posicao < 0) return;
  const colunas = Math.max(1, Math.round(grade.clientWidth / (livres[0].offsetWidth || 1)));
  /** @type {Record<string, number>} */
  const passos = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -colunas, ArrowDown: colunas };
  if (passos[evento.key] === undefined) return;
  evento.preventDefault();
  livres[Math.max(0, Math.min(livres.length - 1, posicao + passos[evento.key]))]?.focus();
}

/** @param {string} data @returns {(hora: string) => boolean} */
function horarioJaPassou(data) {
  const hoje = dataIsoLocal();
  const agora = horaMinutoLocal();
  return (hora) => data < hoje || (data === hoje && hora < agora);
}

/** Horários livres do profissional no dia escolhido, como botões de rádio; também aceita um encaixe. */
export class GradeDeHorarios {
  /** @param {Agendamento | null} consultaEditada */
  constructor(consultaEditada) {
    this.consultaEditada = consultaEditada;
    this.campoDaHora = /** @type {HTMLInputElement} */ (elemento('#ag-hora'));
    this.encaixe = /** @type {HTMLInputElement} */ (elemento('#ag-encaixe'));
    this.grade = elemento('#ag-horarios');
    this.escolhida = elemento('#ag-hora-escolhida');
    this.ultimoPedido = 0;
    this.ligarEventos();
    this.mostrarEscolha();
  }

  /** @returns {void} */
  ligarEventos() {
    this.grade.addEventListener('keydown', (evento) => navegarNosHorarios(this.grade, evento));
    this.grade.addEventListener('click', (evento) => {
      const botao = /** @type {HTMLButtonElement | null} */ (/** @type {HTMLElement} */ (evento.target).closest('.horario'));
      if (!botao || botao.disabled) return;
      this.encaixe.value = '';
      this.escolher(botao.dataset.h ?? '');
    });
    this.encaixe.addEventListener('input', () => {
      this.encaixe.value = formatarEncaixe(this.encaixe.value);
      this.escolher(ehHoraMinuto(this.encaixe.value) ? this.encaixe.value : '');
    });
  }

  /** @param {string} [aviso] @returns {void} */
  mostrarEscolha(aviso = '') {
    const hora = this.campoDaHora.value;
    this.escolhida.textContent = hora ? `· ${hora}` : aviso && `· ${aviso}`;
    this.escolhida.classList.toggle('alerta', !hora && Boolean(aviso));
  }

  /** Tabindex móvel: o horário marcado (ou o primeiro livre) é o único alcançável pelo Tab. @param {string} hora @param {string} [aviso] @returns {void} */
  escolher(hora, aviso = '') {
    this.campoDaHora.value = hora;
    this.grade.querySelectorAll('.horario').forEach((botao) => {
      botao.setAttribute('aria-checked', String(/** @type {HTMLElement} */ (botao).dataset.h === hora));
      /** @type {HTMLElement} */ (botao).tabIndex = -1;
    });
    (this.grade.querySelector('.horario[aria-checked="true"]:not(:disabled)') || this.grade.querySelector('.horario:not(:disabled)'))?.setAttribute('tabindex', '0');
    this.mostrarEscolha(aviso);
  }

  /** @returns {Promise<void>} */
  async carregar() {
    const profissionalId = /** @type {HTMLSelectElement} */ (elemento('#ag-prof')).value;
    const data = /** @type {HTMLInputElement} */ (elemento('#ag-data')).value;
    if (!profissionalId || !data) {
      this.grade.innerHTML = '<p class="dica">Escolha o profissional e a data para ver os horários livres.</p>';
      return;
    }
    const pedido = ++this.ultimoPedido;
    this.grade.innerHTML = '<p class="dica">Carregando horários…</p>';
    /** @type {Agendamento[]} */
    const marcadas = await /** @type {Promise<Agendamento[]>} */ (chamarApi(`/agendamentos?data=${data}&profissional_id=${profissionalId}`)).catch(() => []);
    // a pessoa trocou de data ou profissional enquanto carregava
    if (pedido === this.ultimoPedido) this.desenhar(data, marcadas);
  }

  /** @param {Agendamento[]} marcadas @returns {Record<string, string>} hora → paciente */
  ocupados(marcadas) {
    const valendo = marcadas.filter(({ status, id }) => status !== 'cancelado' && id !== this.consultaEditada?.id);
    return Object.fromEntries(valendo.map(({ hora, paciente }) => [hora, paciente]));
  }

  /** @param {string} data @param {Agendamento[]} marcadas @returns {void} */
  desenhar(data, marcadas) {
    const ocupados = this.ocupados(marcadas);
    const passou = horarioJaPassou(data);
    const diaPassou = data < dataIsoLocal();
    const horarios = horariosDaAgenda(estadoDoPainel.configuracao);
    const livres = horarios.filter((hora) => !ocupados[hora] && !passou(hora)).length;
    this.encaixe.disabled = diaPassou && !this.consultaEditada;
    this.grade.innerHTML = horarios.map((hora) => botaoDoHorario(hora, ocupados[hora], passou(hora), this.campoDaHora.value === hora)).join('') + avisoSemHorario(livres, diaPassou);
    this.manterOuLimparEscolha(data, horarios, (hora) => Boolean(ocupados[hora]) || passou(hora));
  }

  /** @param {string} data @param {string} hora @returns {boolean} */
  ehOHorarioOriginal(data, hora) {
    return data === this.consultaEditada?.data && hora === this.consultaEditada?.hora;
  }

  /**
   * Horário salvo fora da grade vai para o campo de encaixe; o que deixou de valer (ocupado ou passado) é limpo, com aviso.
   * @param {string} data
   * @param {string[]} horarios
   * @param {(hora: string) => boolean} indisponivel
   * @returns {void}
   */
  manterOuLimparEscolha(data, horarios, indisponivel) {
    const atual = this.campoDaHora.value;
    const naGrade = horarios.includes(atual);
    if (atual && !naGrade) this.encaixe.value = atual;
    const deixouDeValer = naGrade && !this.ehOHorarioOriginal(data, atual) && indisponivel(atual);
    this.escolher(deixouDeValer ? '' : atual, deixouDeValer ? 'escolha outro horário' : '');
  }
}
