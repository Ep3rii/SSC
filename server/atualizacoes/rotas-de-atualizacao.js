/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const { Router } = require('express');
const { exigirSenhaConfirmada } = require('../autenticacao/confirmar-senha');
const { corpoDaRequisicao } = require('../comum/campos-da-requisicao');
const { ErroHttp } = require('../comum/erro-http');
const { partesDaVersao } = require('./comparar-versoes');

/**
 * "Atualizar agora" (edição AT): confere a senha de quem pediu e começa a baixar; o painel acompanha pelo GET.
 * @param {TipoRouter} rotas @param {Componentes} componentes @param {() => object} situacaoCompleta
 */
function criarRotaDeInstalar(rotas, componentes, situacaoCompleta) {
  const { ambiente, auditoria, controleDeAcesso, instaladorDeAtualizacao, limiteDeTentativas, usuarios, verificadorDeAtualizacao } = componentes;
  rotas.post('/api/admin/atualizacao/instalar', controleDeAcesso.exigirPerfil('admin'), (requisicao, resposta) => {
    if (ambiente.edicao === 'MN') throw new ErroHttp(409, 'Esta é a edição MN (manual): para atualizar, instale a versão nova à mão. Os dados são mantidos.');
    const disponivel = verificadorDeAtualizacao.situacao().disponivel;
    if (!disponivel?.instalador) throw new ErroHttp(409, 'Não há versão nova com instalador para este servidor. Clique em "Verificar agora".');
    exigirSenhaConfirmada(requisicao, corpoDaRequisicao(requisicao).senha, {
      usuarios, auditoria, limiteDeTentativas, acaoNegada: 'atualizacao_senha_incorreta', mensagem: 'Para atualizar o SSC, confirme a sua senha de administrador.',
    });
    const pacote = { instalador: disponivel.instalador, manifesto: disponivel.manifesto, assinatura: disponivel.assinatura };
    void instaladorDeAtualizacao.iniciar(pacote, disponivel.versao, requisicao.usuario.usuario);
    auditoria.registrarDaRequisicao(requisicao, 'atualizacao_iniciada', `da ${ambiente.versao} para a ${disponivel.versao} (${ambiente.edicao})`);
    resposta.status(202).json(situacaoCompleta());
  });
}

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeAtualizacao(componentes) {
  const { controleDeAcesso, instaladorDeAtualizacao, verificadorDeAtualizacao } = componentes;
  const rotas = Router();
  const somenteAdmin = controleDeAcesso.exigirPerfil('admin');
  const situacaoCompleta = () => ({ ...verificadorDeAtualizacao.situacao(), instalacao: instaladorDeAtualizacao.situacao() });

  rotas.get('/api/admin/atualizacao', somenteAdmin, (requisicao, resposta) => {
    resposta.json(situacaoCompleta());
  });

  rotas.post('/api/admin/atualizacao/verificar', somenteAdmin, async (requisicao, resposta) => {
    await verificadorDeAtualizacao.verificar();
    resposta.json(situacaoCompleta());
  });
  criarRotaDeInstalar(rotas, componentes, situacaoCompleta);

  rotas.post('/api/admin/atualizacao/dispensar', somenteAdmin, (requisicao, resposta) => {
    const versao = String(corpoDaRequisicao(requisicao).versao ?? '');
    if (!partesDaVersao(versao)) throw new ErroHttp(400, `Versão inválida: recebido "${versao.slice(0, 20)}", esperado o formato 2.14.0.`);
    verificadorDeAtualizacao.dispensar(versao);
    resposta.json(situacaoCompleta());
  });

  return rotas;
}

module.exports = { criarRotasDeAtualizacao };
