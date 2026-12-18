/** @import { Agendamento, BloqueioDeAgenda, Profissional } from '../../tipos-do-painel' */
/** @import { Indisponibilidades } from './indisponibilidades-da-agenda.js' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { dataIsoLocal, horaMinutoLocal } from '../../../shared/formatos-de-data.js';
import { elemento } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { ehHoraMinuto, formatarEncaixe, horariosDoDia } from './horarios-da-agenda.js';
import { bloqueioCobre, carregarIndisponibilidades, descricaoDoDiaSemAtendimento } from './indisponibilidades-da-agenda.js';

/** @typedef {{ ocupadoPor?: string, bloqueio?: BloqueioDeAgenda, passou: boolean }} SituacaoNaGrade */

/** @param {SituacaoNaGrade} situacao @returns {string} */
function motivoDoHorario({ ocupadoPor, bloqueio, passou }) {
  if (bloqueio) return `Bloqueado: ${bloqueio.motivo}`;
  if (ocupadoPor) return `Ocupado: ${ocupadoPor}`;
  return passou ? 'Horário já passou' : 'Livre';
}

/** @param {string} hora @param {SituacaoNaGrade} situacao @param {boolean} marcado @returns {string} */
function botaoDoHorario(hora, situacao, marcado) {
  const motivo = motivoDoHorario(situacao);
  const classe = situacao.bloqueio ? 'bloqueado' : situacao.ocupadoPor ? 'ocupado' : '';
  const indisponivel = Boolean(situacao.bloqueio || situacao.ocupadoPor || situacao.passou);
  return `<button type="button" class="horario ${classe}" role="radio" data-h="${hora}" aria-checked="${marcado}"
        aria-label="${hora}, ${escaparHtml(motivo.toLowerCase())}" title="${escaparHtml(motivo)}" tabindex="-1" ${indisponivel ? 'disabled' : ''}>${hora}</button>`;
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
    const resultado = await Promise.all([
      /** @type {Promise<Agendamento[]>} */ (chamarApi(`/agendamentos?data=${data}&profissional_id=${profissionalId}`)),
      carregarIndisponibilidades({ de: data, ate: data, profissionalId }),
    ]).catch(() => null);
    // a pessoa trocou de data ou profissional enquanto carregava
    if (pedido !== this.ultimoPedido) return;
    if (!resultado) {
      this.desenharFalha();
      return;
    }
    const profissional = estadoDoPainel.profissionais.find(({ id }) => id === Number(profissionalId)) ?? null;
    this.desenhar(data, resultado[0], resultado[1], profissional);
  }

  /**
   * Sem as consultas e os bloqueios do dia, a grade mostraria horário ocupado como livre: melhor nenhum horário e o
   * pedido de tentar de novo.
   * @returns {void}
   */
  desenharFalha() {
    this.grade.innerHTML = `<p class="dica falha-da-grade" role="alert">Não foi possível carregar os horários deste dia.
      <button type="button" class="btn secundario pequeno" data-grade="tentar">Tentar de novo</button></p>`;
    this.grade.querySelector('[data-grade="tentar"]')?.addEventListener('click', () => this.carregar());
  }

  /**
   * Dia sem atendimento (da clínica ou do profissional): nenhum horário, nem encaixe. Na edição, o horário original
   * continua (para corrigir um telefone, por exemplo).
   * @param {string} data @param {string} motivo ex.: "Não há atendimento neste dia (Natal)." @returns {void}
   */
  desenharSemHorarios(data, motivo) {
    const original = this.ehOHorarioOriginal(data, this.campoDaHora.value);
    this.encaixe.disabled = true;
    this.encaixe.value = '';
    const texto = original ? 'Mantido o horário já marcado; para mudar, escolha outra data.' : 'Escolha outra data.';
    this.grade.innerHTML = `<p class="dica sem-horario">${escaparHtml(motivo)} ${texto}</p>`;
    if (!original) this.escolher('', this.campoDaHora.value ? 'escolha outra data' : '');
  }

  /** @param {Agendamento[]} marcadas @returns {Record<string, string>} hora → paciente */
  ocupados(marcadas) {
    const valendo = marcadas.filter(({ status, id }) => status !== 'cancelado' && id !== this.consultaEditada?.id);
    return Object.fromEntries(valendo.map(({ hora, paciente }) => [hora, paciente]));
  }

  /**
   * @param {string} data @param {Agendamento[]} marcadas @param {Indisponibilidades} indisponiveis
   * @param {Profissional | null} profissional o horário próprio dele, se tiver, define os horários oferecidos
   * @returns {void}
   */
  desenhar(data, marcadas, { dias, bloqueios }, profissional) {
    const feriado = descricaoDoDiaSemAtendimento(dias, data);
    const horarios = horariosDoDia(estadoDoPainel.configuracao, profissional?.horario, data);
    if (feriado) {
      this.desenharSemHorarios(data, `Não há atendimento neste dia (${feriado}).`);
      return;
    }
    if (profissional?.horario && !horarios.length) {
      this.desenharSemHorarios(data, `${profissional.nome} não atende neste dia da semana.`);
      return;
    }
    const ocupados = this.ocupados(marcadas);
    const passou = horarioJaPassou(data);
    const diaPassou = data < dataIsoLocal();
    /** @param {string} hora @returns {SituacaoNaGrade} */
    const situacao = (hora) => ({
      ocupadoPor: ocupados[hora], bloqueio: bloqueios.find((bloqueio) => bloqueioCobre(bloqueio, data, hora)), passou: passou(hora),
    });
    const indisponivel = (/** @type {string} */ hora) => {
      const { ocupadoPor, bloqueio, passou: jaPassou } = situacao(hora);
      return Boolean(ocupadoPor || bloqueio || jaPassou);
    };
    const livres = horarios.filter((hora) => !indisponivel(hora)).length;
    this.encaixe.disabled = diaPassou && !this.consultaEditada;
    this.grade.innerHTML = horarios.map((hora) => botaoDoHorario(hora, situacao(hora), this.campoDaHora.value === hora)).join('') + avisoSemHorario(livres, diaPassou);
    this.manterOuLimparEscolha(data, horarios, indisponivel);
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
