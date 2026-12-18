/** @import { RepositorioDeProfissionais } from '../profissionais/repositorio-de-profissionais' */
/** @import { ServicoDeSenhas } from '../senhas/servico-de-senhas' */
/** @import { Agendamento, Senha } from '../tipos' */
/** @import { RepositorioDeAgendamentos } from './repositorio-de-agendamentos' */
const { ErroHttp } = require('../comum/erro-http');

class ServicoDeCheckin {
  /**
   * @param {{ agendamentos: RepositorioDeAgendamentos, profissionais: RepositorioDeProfissionais, servicoDeSenhas: ServicoDeSenhas }} dependencias
   */
  constructor({ agendamentos, profissionais, servicoDeSenhas }) {
    this.agendamentos = agendamentos;
    this.profissionais = profissionais;
    this.servicoDeSenhas = servicoDeSenhas;
  }

  /**
   * O paciente chegou: gera a senha na fila do consultório atual do profissional.
   * @param {Agendamento} agendamento
   * @param {{ prioridade: boolean, senhaOrigemId: number | null, usuarioId: number }} opcoes
   * @returns {Senha}
   */
  fazerCheckin(agendamento, opcoes) {
    if (agendamento.senha_id) throw new ErroHttp(400, 'Este paciente já fez check-in.');
    const encerrado = ['cancelado', 'atendido'].includes(agendamento.status);
    if (encerrado) throw new ErroHttp(400, `Este agendamento já foi ${agendamento.status}: não dá para fazer o check-in.`);
    const profissional = this.profissionais.buscarPorId(agendamento.profissional_id);
    const senha = this.servicoDeSenhas.emitir({
      ...opcoes, fila: 'consultorio', origem: 'painel', paciente: agendamento.paciente, agendamentoId: agendamento.id,
      consultorioId: profissional ? profissional.consultorio_id : agendamento.consultorio_id,
    });
    this.agendamentos.registrarChegada(agendamento.id, senha.id);
    return senha;
  }
}

module.exports = { ServicoDeCheckin };
