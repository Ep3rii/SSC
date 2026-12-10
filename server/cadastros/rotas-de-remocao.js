/** @import { Router as TipoRouter, Request, Response, NextFunction } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const { Router } = require('express');
const { corpoDaRequisicao, inteiroOuNulo } = require('../comum/campos-da-requisicao');
const { ENTIDADES } = require('./remocao-de-cadastros');

/**
 * /api/cadastros/<cadastro>/…: histórico dos inativos, arquivados, excluir e arquivar. Usuários: só o administrador;
 * os outros cadastros: gerente e administrador (os mesmos que os editam).
 * @param {Componentes} componentes @returns {TipoRouter}
 */
function criarRotasDeRemocao({ auditoria, controleDeAcesso, notificador, remocaoDeCadastros }) {
  const rotas = Router();
  /** O perfil depende do cadastro do endereço. @param {Request} requisicao @param {Response} resposta @param {NextFunction} proximo */
  const perfilDoCadastro = (requisicao, resposta, proximo) => {
    const entidade = ENTIDADES[String(requisicao.params.cadastro)];
    controleDeAcesso.exigirPerfil(entidade?.perfil ?? 'gerente')(requisicao, resposta, proximo);
  };
  /** Listas, filtros, TVs e o totem refletem a mudança na hora. */
  const avisarTelas = () => {
    notificador.configuracoesAlteradas();
    notificador.filaAtualizada();
  };

  rotas.get('/api/cadastros/:cadastro/historico', perfilDoCadastro, (requisicao, resposta) => {
    resposta.json(remocaoDeCadastros.historicoDosInativos(String(requisicao.params.cadastro)));
  });

  rotas.get('/api/cadastros/:cadastro/arquivados', perfilDoCadastro, (requisicao, resposta) => {
    resposta.json(remocaoDeCadastros.arquivados(String(requisicao.params.cadastro)));
  });

  rotas.delete('/api/cadastros/:cadastro/:id', perfilDoCadastro, (requisicao, resposta) => {
    const { entidade, cadastro } = remocaoDeCadastros.excluir(String(requisicao.params.cadastro), inteiroOuNulo(requisicao.params.id), requisicao.usuario.id);
    auditoria.registrarDaRequisicao(requisicao, `${entidade.acao}_excluido`, `${cadastro.nome} (id ${cadastro.id})`);
    avisarTelas();
    resposta.json({ ok: true });
  });

  rotas.post('/api/cadastros/:cadastro/:id/arquivar', perfilDoCadastro, (requisicao, resposta) => {
    const arquivado = corpoDaRequisicao(requisicao).arquivado !== false;
    const { entidade, cadastro } = remocaoDeCadastros.arquivar(String(requisicao.params.cadastro), inteiroOuNulo(requisicao.params.id), arquivado);
    auditoria.registrarDaRequisicao(requisicao, `${entidade.acao}_${arquivado ? 'arquivado' : 'desarquivado'}`, `${cadastro.nome} (id ${cadastro.id})`);
    avisarTelas();
    resposta.json({ ok: true });
  });

  return rotas;
}

module.exports = { criarRotasDeRemocao };
