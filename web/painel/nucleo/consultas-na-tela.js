/** @import { Agendamento } from '../tipos-do-painel' */

/** Consultas desenhadas por último (Agenda ou "Agendados hoje"): check-in e edição agem sobre elas. */
export const consultasNaTela = {
  /** @type {Agendamento[]} */
  lista: [],
};

/** @param {string | undefined} id @returns {Agendamento | undefined} */
export const consultaNaTela = (id) => consultasNaTela.lista.find((consulta) => consulta.id === Number(id));
