/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const { Router } = require('express');
const { corpoDaRequisicao } = require('../comum/campos-da-requisicao');
const { dataLocal } = require('../comum/data-hora-local');
const { dataBrasileiraDoIso } = require('../comum/datas-iso');
const { ErroHttp } = require('../comum/erro-http');
const { lerRepeticao } = require('./servico-de-series');
const { validarAgendamento } = require('./validar-agendamento');

const NOMES_DAS_REPETICOES = { semanal: 'toda semana', quinzenal: 'a cada 2 semanas', mensal: 'todo mês' };

/**
 * Duas etapas: a prévia mostra a situação de cada data; a confirmação marca as livres.
 * @param {Componentes} componentes @returns {TipoRouter}
 */
function criarRotasDeSeries({ auditoria, controleDeAcesso, notificador, profissionais, relogio, servicoDeSeries }) {
  const rotas = Router();

  /** @param {import('express').Request} requisicao */
  const lerPedido = (requisicao) => {
    const corpo = corpoDaRequisicao(requisicao);
    const dados = validarAgendamento(corpo, profissionais);
    if (dados.data < dataLocal(relogio())) throw new ErroHttp(400, `Não é possível agendar em uma data que já passou (${dados.data}).`);
    return { dados, ...lerRepeticao(corpo) };
  };

  rotas.post('/api/agendamentos/serie/previa', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    const { dados, repeticao, vezes } = lerPedido(requisicao);
    resposta.json({ datas: servicoDeSeries.previa(dados, repeticao, vezes) });
  });

  rotas.post('/api/agendamentos/serie', controleDeAcesso.exigirPerfil(), (requisicao, resposta) => {
    const { dados, repeticao, vezes } = lerPedido(requisicao);
    const serie = servicoDeSeries.criar(dados, repeticao, vezes, requisicao.usuario.id);
    const [primeira] = serie.criadas;
    const profissional = primeira.profissional_nome || `profissional ${primeira.profissional_id}`;
    auditoria.registrarDaRequisicao(requisicao, 'serie_criada', `série ${serie.serie_id}: ${serie.criadas.length} consultas `
      + `(${NOMES_DAS_REPETICOES[repeticao]}), a partir de ${dataBrasileiraDoIso(primeira.data)} às ${primeira.hora}, ${profissional}`);
    notificador.filaAtualizada('agenda');
    resposta.json(serie);
  });

  return rotas;
}

module.exports = { criarRotasDeSeries };
