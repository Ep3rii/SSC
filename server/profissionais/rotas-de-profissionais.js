/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { RepositorioDeLocais } from '../locais/repositorio-de-locais' */
/** @import { CorpoDaRequisicao, DadosDoProfissional } from '../tipos' */
const { Router } = require('express');
const { temPerfil } = require('../autenticacao/controle-de-acesso');
const { corpoDaRequisicao, exigirPreenchido, inteiroOuNulo, situacaoAtivo, textoOuNulo } = require('../comum/campos-da-requisicao');
const { validarHorario } = require('./horario-do-profissional');

/**
 * Sem o campo horario (painel antigo em cache), o horário salvo continua.
 * @param {CorpoDaRequisicao} corpo @param {RepositorioDeLocais} locais @param {DadosDoProfissional['horario']} [horarioAtual]
 * @returns {DadosDoProfissional}
 */
function validarProfissional(corpo, locais, horarioAtual = null) {
  const consultorioId = inteiroOuNulo(corpo.consultorio_id);
  if (consultorioId) locais.exigirConsultorioAtivo(consultorioId);
  return {
    nome: exigirPreenchido(textoOuNulo(corpo.nome, 80), 'o nome'),
    especialidade: textoOuNulo(corpo.especialidade, 60),
    consultorio_id: consultorioId,
    ativo: situacaoAtivo(corpo.ativo),
    horario: corpo.horario === undefined ? horarioAtual : validarHorario(corpo.horario),
  };
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeProfissionais({ agendamentos, auditoria, controleDeAcesso, locais, notificador, profissionais }) {
  const rotas = Router();

  rotas.get('/api/profissionais', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    resposta.json(profissionais.listar({ incluirInativos: requisicao.query.todos === '1' && temPerfil(requisicao.usuario, 'gerente') }));
  });

  rotas.post('/api/profissionais', controleDeAcesso.exigirPerfil('gerente'), (requisicao, resposta) => {
    const profissional = profissionais.criar(validarProfissional(corpoDaRequisicao(requisicao), locais));
    auditoria.registrarDaRequisicao(requisicao, 'profissional_criado', `${profissional.nome} (id ${profissional.id})`);
    notificador.filaAtualizada('agenda');
    resposta.json(profissional);
  });

  rotas.put('/api/profissionais/:id', controleDeAcesso.exigirPerfil('gerente'), (requisicao, resposta) => {
    const atual = profissionais.exigirPorId(inteiroOuNulo(requisicao.params.id));
    const dados = validarProfissional(corpoDaRequisicao(requisicao), locais, atual.horario);
    const profissional = profissionais.alterar(atual.id, dados);
    agendamentos.mudarConsultorioDosAbertos(profissional.id, profissional.consultorio_id);
    const situacao = profissional.ativo ? '' : ', inativo';
    auditoria.registrarDaRequisicao(requisicao, 'profissional_alterado', `${profissional.nome} (id ${profissional.id})${situacao}`);
    notificador.filaAtualizada('agenda');
    resposta.json(profissional);
  });

  return rotas;
}

module.exports = { criarRotasDeProfissionais };
