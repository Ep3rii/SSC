/** @import { RepositorioDeBloqueios } from '../bloqueios-de-agenda/repositorio-de-bloqueios' */
/** @import { RepositorioDeDiasSemAtendimento } from '../dias-sem-atendimento/repositorio-de-dias-sem-atendimento' */
/** @import { RepositorioDeProfissionais } from '../profissionais/repositorio-de-profissionais' */
/** @import { DadosDoAgendamento, SituacaoDoHorario } from '../tipos' */
/** @import { RepositorioDeAgendamentos } from './repositorio-de-agendamentos' */
const { ErroHttp } = require('../comum/erro-http');
const { dataBrasileiraDoIso } = require('../comum/datas-iso');
const { diaNoPlural, intervalosDoDia } = require('../profissionais/horario-do-profissional');

/** @typedef {Pick<DadosDoAgendamento, 'profissional_id' | 'data' | 'hora'>} HorarioPedido */

/**
 * Se um horário pode receber consulta: o dia sem atendimento vale para todos; o dia fora do horário próprio e o
 * bloqueio, para o profissional. Dentro do dia em que ele atende, um horário fora dos intervalos é encaixe, e vale.
 */
class DisponibilidadeDaAgenda {
  /**
   * @param {{ agendamentos: RepositorioDeAgendamentos, bloqueios: RepositorioDeBloqueios, diasSemAtendimento: RepositorioDeDiasSemAtendimento,
   *   profissionais: RepositorioDeProfissionais }} dependencias
   */
  constructor({ agendamentos, bloqueios, diasSemAtendimento, profissionais }) {
    this.agendamentos = agendamentos;
    this.profissionais = profissionais;
    this.bloqueios = bloqueios;
    this.diasSemAtendimento = diasSemAtendimento;
  }

  /** @param {HorarioPedido} horario @param {number | null} [ignorarId] a própria consulta, ao editar @returns {SituacaoDoHorario} */
  situacao(horario, ignorarId = null) {
    const feriado = this.diasSemAtendimento.descricaoDoDia(horario.data);
    if (feriado) return { situacao: 'sem_atendimento', motivo: feriado };
    const foraDoHorario = this.foraDoHorario(horario);
    if (foraDoHorario) return foraDoHorario;
    const bloqueio = this.bloqueios.queCobre(horario.profissional_id, horario.data, horario.hora);
    if (bloqueio) return { situacao: 'bloqueada', motivo: bloqueio.motivo };
    const ocupante = this.agendamentos.ocupante(horario, ignorarId);
    return ocupante ? { situacao: 'ocupada', motivo: ocupante } : { situacao: 'livre', motivo: null };
  }

  /** Dia da semana em que o profissional (com horário próprio) não atende. @param {HorarioPedido} horario @returns {SituacaoDoHorario | null} */
  foraDoHorario({ profissional_id: profissionalId, data }) {
    const profissional = this.profissionais.buscarPorId(profissionalId);
    if (intervalosDoDia(profissional?.horario ?? null, data)?.length !== 0) return null;
    return { situacao: 'fora_do_horario', motivo: `${profissional?.nome ?? 'O profissional'} não atende ${diaNoPlural(data)}` };
  }

  /** @param {HorarioPedido} horario @param {number | null} [ignorarId] @returns {void} */
  exigirLivre(horario, ignorarId = null) {
    const { situacao, motivo } = this.situacao(horario, ignorarId);
    const quando = `${horario.hora} de ${dataBrasileiraDoIso(horario.data)}`;
    if (situacao === 'sem_atendimento') throw new ErroHttp(409, `Não há atendimento em ${dataBrasileiraDoIso(horario.data)} (${motivo}). Escolha outra data.`);
    if (situacao === 'bloqueada') throw new ErroHttp(409, `O horário ${quando} está bloqueado na agenda do profissional (${motivo}).`);
    if (situacao === 'ocupada') throw new ErroHttp(409, `Este horário já está ocupado (${motivo}).`);
    if (situacao === 'fora_do_horario') throw new ErroHttp(409, `${motivo}. Escolha outra data.`);
  }
}

module.exports = { DisponibilidadeDaAgenda };
