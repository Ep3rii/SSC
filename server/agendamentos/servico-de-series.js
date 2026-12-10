/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { Agendamento, CorpoDaRequisicao, DadosDoAgendamento, DataDaSerie } from '../tipos' */
/** @import { DisponibilidadeDaAgenda } from './disponibilidade-da-agenda' */
/** @import { RepositorioDeAgendamentos } from './repositorio-de-agendamentos' */
/** @import { RepeticaoDaSerie } from './datas-da-serie' */
const { exigirOpcao, inteiroOuNulo } = require('../comum/campos-da-requisicao');
const { dataBrasileiraDoIso } = require('../comum/datas-iso');
const { ErroHttp } = require('../comum/erro-http');
const { REPETICOES, datasDaSerie } = require('./datas-da-serie');

const VEZES = { minimo: 2, maximo: 52 };

/** @param {CorpoDaRequisicao} corpo @returns {{ repeticao: RepeticaoDaSerie, vezes: number }} */
function lerRepeticao(corpo) {
  const repeticao = exigirOpcao(corpo.repetir, REPETICOES, 'Repetir');
  const vezes = inteiroOuNulo(corpo.vezes) ?? 0;
  if (vezes < VEZES.minimo || vezes > VEZES.maximo) throw new ErroHttp(400, `Quantas vezes: recebido ${vezes}, esperado de ${VEZES.minimo} a ${VEZES.maximo}.`);
  return { repeticao, vezes };
}

/** @param {Agendamento} consulta @param {DadosDoAgendamento} dados @returns {boolean} se o horário (e não só os dados do paciente) mudou */
const mudouOHorario = (consulta, dados) => consulta.profissional_id !== dados.profissional_id || consulta.hora !== dados.hora;

/** Consultas recorrentes (9c): cada uma é uma consulta comum, ligada às outras pelo serie_id. */
class ServicoDeSeries {
  /** @param {{ banco: BancoDeDados, agendamentos: RepositorioDeAgendamentos, disponibilidade: DisponibilidadeDaAgenda }} dependencias */
  constructor({ banco, agendamentos, disponibilidade }) {
    this.banco = banco;
    this.agendamentos = agendamentos;
    this.disponibilidade = disponibilidade;
  }

  /** @param {DadosDoAgendamento} dados @param {RepeticaoDaSerie} repeticao @param {number} vezes @returns {DataDaSerie[]} */
  previa(dados, repeticao, vezes) {
    return datasDaSerie(dados.data, repeticao, vezes).map((data) => ({ data, hora: dados.hora, ...this.disponibilidade.situacao({ ...dados, data }) }));
  }

  /**
   * Marca só as datas livres, de uma vez.
   * @param {DadosDoAgendamento} dados @param {RepeticaoDaSerie} repeticao @param {number} vezes @param {number} usuarioId
   * @returns {{ serie_id: number, criadas: Agendamento[], puladas: DataDaSerie[] }}
   */
  criar(dados, repeticao, vezes, usuarioId) {
    const datas = this.previa(dados, repeticao, vezes);
    const livres = datas.filter(({ situacao }) => situacao === 'livre');
    if (!livres.length) throw new ErroHttp(409, 'Nenhuma das datas da série está livre: ajuste o horário, o profissional ou a primeira data.');
    const criadas = this.banco.emTransacao(() => {
      const primeira = this.agendamentos.criar({ ...dados, data: livres[0].data }, usuarioId);
      this.agendamentos.abrirSerie(primeira.id);
      const outras = livres.slice(1).map(({ data }) => this.agendamentos.criar({ ...dados, data }, usuarioId, primeira.id));
      return [this.agendamentos.exigirPorId(primeira.id), ...outras];
    });
    return { serie_id: criadas[0].id, criadas, puladas: datas.filter(({ situacao }) => situacao !== 'livre') };
  }

  /** @param {Agendamento} consulta @returns {Agendamento[]} ela e as próximas ainda marcadas da mesma série */
  estaEAsProximas(consulta) {
    if (!consulta.serie_id) return [consulta];
    const proximas = this.agendamentos.daSerieAPartirDe(consulta.serie_id, consulta.data).filter(({ id }) => id !== consulta.id);
    return [consulta, ...proximas];
  }

  /**
   * "Esta e as próximas": os dados do paciente, o profissional e a hora valem para as outras; cada uma mantém a sua data.
   * @param {Agendamento} consulta a que foi editada (já conferida pela rota) @param {DadosDoAgendamento} dados
   * @returns {number} quantas outras mudaram
   */
  alterarAsProximas(consulta, dados) {
    const outras = this.estaEAsProximas(consulta).slice(1);
    const conflitos = outras.filter((outra) => mudouOHorario(outra, dados))
      .map((outra) => ({ data: outra.data, ...this.disponibilidade.situacao({ ...dados, data: outra.data }, outra.id) }))
      .filter(({ situacao }) => situacao !== 'livre');
    if (conflitos.length) {
      const lista = conflitos.map(({ data, motivo }) => `${dataBrasileiraDoIso(data)} (${motivo})`).join(', ');
      throw new ErroHttp(409, `As próximas consultas da série não cabem no novo horário: ${lista}. Altere só esta, ou escolha outro horário.`);
    }
    this.banco.emTransacao(() => outras.forEach((outra) => this.agendamentos.alterar(outra.id, { ...dados, data: outra.data })));
    return outras.length;
  }
}

module.exports = { ServicoDeSeries, lerRepeticao, mudouOHorario };
