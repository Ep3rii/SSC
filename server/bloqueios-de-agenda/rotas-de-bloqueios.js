/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { BloqueioDeAgenda } from '../tipos' */
const { Router } = require('express');
const { corpoDaRequisicao, inteiroOuNulo } = require('../comum/campos-da-requisicao');
const { dataBrasileiraDoIso } = require('../comum/datas-iso');
const { consultaEmConflito } = require('../agendamentos/consultas-em-conflito');
const { lerFiltroDeAgendamentos } = require('../agendamentos/validar-agendamento');
const { dataLocal } = require('../comum/data-hora-local');
const { bloqueioCobre } = require('./bloqueio-cobre');
const { validarBloqueio } = require('./validar-bloqueio');

/** Para a auditoria. @param {BloqueioDeAgenda} bloqueio @returns {string} */
function descreverBloqueio({ id, profissional_nome: profissional, data_inicio: inicio, data_fim: fim, hora_inicio: de, hora_fim: ate, motivo }) {
  const dias = inicio === fim ? dataBrasileiraDoIso(inicio) : `${dataBrasileiraDoIso(inicio)} a ${dataBrasileiraDoIso(fim)}`;
  return `bloqueio ${id}: ${profissional ?? 'profissional'}, ${dias}, ${de ? `${de} às ${ate}` : 'dia inteiro'} (${motivo})`;
}

/** A agenda é de todos os perfis: quem marca consultas também bloqueia horários. @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeBloqueios({ agendamentos, auditoria, bloqueios, controleDeAcesso, notificador, profissionais, relogio }) {
  const rotas = Router();
  const qualquerPerfil = controleDeAcesso.exigirPerfil();

  rotas.get('/api/bloqueios', qualquerPerfil, (requisicao, resposta) => {
    resposta.json(bloqueios.listar(lerFiltroDeAgendamentos(requisicao.query, dataLocal(relogio()))));
  });

  rotas.post('/api/bloqueios', qualquerPerfil, (requisicao, resposta) => {
    const bloqueio = bloqueios.criar(validarBloqueio(corpoDaRequisicao(requisicao), profissionais), requisicao.usuario.id);
    const conflitos = agendamentos.abertas({ de: bloqueio.data_inicio, ate: bloqueio.data_fim, profissionalId: bloqueio.profissional_id })
      .filter(({ data, hora }) => bloqueioCobre(bloqueio, data, hora)).map(consultaEmConflito);
    auditoria.registrarDaRequisicao(requisicao, 'bloqueio_criado', descreverBloqueio(bloqueio));
    notificador.filaAtualizada('agenda');
    resposta.json({ bloqueio, conflitos });
  });

  rotas.delete('/api/bloqueios/:id', qualquerPerfil, (requisicao, resposta) => {
    const bloqueio = bloqueios.remover(inteiroOuNulo(requisicao.params.id));
    auditoria.registrarDaRequisicao(requisicao, 'bloqueio_removido', descreverBloqueio(bloqueio));
    notificador.filaAtualizada('agenda');
    resposta.json({ ok: true });
  });

  return rotas;
}

module.exports = { criarRotasDeBloqueios };
