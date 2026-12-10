/** @import { RepositorioDeBloqueios } from '../bloqueios-de-agenda/repositorio-de-bloqueios' */
/** @import { RepositorioDeDiasSemAtendimento } from '../dias-sem-atendimento/repositorio-de-dias-sem-atendimento' */
/** @import { DadosDoAgendamento, SituacaoDoHorario } from '../tipos' */
/** @import { RepositorioDeAgendamentos } from './repositorio-de-agendamentos' */
const { ErroHttp } = require('../comum/erro-http');
const { dataBrasileiraDoIso } = require('../comum/datas-iso');

/** @typedef {Pick<DadosDoAgendamento, 'profissional_id' | 'data' | 'hora'>} HorarioPedido */

/** Se um horário pode receber consulta: o dia sem atendimento vale para todos; o bloqueio, para o profissional. */
class DisponibilidadeDaAgenda {
  /**
   * @param {{ agendamentos: RepositorioDeAgendamentos, bloqueios: RepositorioDeBloqueios, diasSemAtendimento: RepositorioDeDiasSemAtendimento }} dependencias
   */
  constructor({ agendamentos, bloqueios, diasSemAtendimento }) {
    this.agendamentos = agendamentos;
    this.bloqueios = bloqueios;
    this.diasSemAtendimento = diasSemAtendimento;
  }

  /** @param {HorarioPedido} horario @param {number | null} [ignorarId] a própria consulta, ao editar @returns {SituacaoDoHorario} */
  situacao(horario, ignorarId = null) {
    const feriado = this.diasSemAtendimento.descricaoDoDia(horario.data);
    if (feriado) return { situacao: 'sem_atendimento', motivo: feriado };
    const bloqueio = this.bloqueios.queCobre(horario.profissional_id, horario.data, horario.hora);
    if (bloqueio) return { situacao: 'bloqueada', motivo: bloqueio.motivo };
    const ocupante = this.agendamentos.ocupante(horario, ignorarId);
    return ocupante ? { situacao: 'ocupada', motivo: ocupante } : { situacao: 'livre', motivo: null };
  }

  /** @param {HorarioPedido} horario @param {number | null} [ignorarId] @returns {void} */
  exigirLivre(horario, ignorarId = null) {
    const { situacao, motivo } = this.situacao(horario, ignorarId);
    const quando = `${horario.hora} de ${dataBrasileiraDoIso(horario.data)}`;
    if (situacao === 'sem_atendimento') throw new ErroHttp(409, `Não há atendimento em ${dataBrasileiraDoIso(horario.data)} (${motivo}). Escolha outra data.`);
    if (situacao === 'bloqueada') throw new ErroHttp(409, `O horário ${quando} está bloqueado na agenda do profissional (${motivo}).`);
    if (situacao === 'ocupada') throw new ErroHttp(409, `Este horário já está ocupado (${motivo}).`);
  }
}

module.exports = { DisponibilidadeDaAgenda };
