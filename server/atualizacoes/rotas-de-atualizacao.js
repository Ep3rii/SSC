/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { ArquivoDaVersao, SituacaoDaAtualizacao, TermosDaVersaoNova } from '../tipos' */
const { Router } = require('express');
const { exigirSenhaConfirmada } = require('../autenticacao/confirmar-senha');
const { corpoDaRequisicao } = require('../comum/campos-da-requisicao');
const { ErroHttp } = require('../comum/erro-http');
const { partesDaVersao } = require('./comparar-versoes');

/**
 * Os Termos da versão nova, conferidos com a assinatura; um problema na conferência vira 502 com o motivo.
 * @param {Componentes['termosDaAtualizacao']} termosDaAtualizacao
 * @param {NonNullable<SituacaoDaAtualizacao['disponivel']>} disponivel
 * @returns {Promise<TermosDaVersaoNova | null>}
 */
async function termosConferidos(termosDaAtualizacao, disponivel) {
  try {
    return await termosDaAtualizacao.daVersao(disponivel);
  } catch (erro) {
    throw new ErroHttp(502, `Não foi possível conferir os Termos de Licença de Uso da versão nova: ${erro instanceof Error ? erro.message : String(erro)}`);
  }
}

/** @param {Componentes} componentes @returns {NonNullable<SituacaoDaAtualizacao['disponivel']>} */
function exigirVersaoParaInstalar({ ambiente, verificadorDeAtualizacao }) {
  if (ambiente.edicao === 'MN') throw new ErroHttp(409, 'Esta é a edição MN (manual): para atualizar, instale a versão nova à mão. Os dados são mantidos.');
  const disponivel = verificadorDeAtualizacao.situacao().disponivel;
  if (!disponivel?.instalador) throw new ErroHttp(409, 'Não há versão nova com instalador para este servidor. Clique em "Verificar agora".');
  return disponivel;
}

/**
 * Termos novos só passam com o aceite da mesma versão que o painel mostrou; o aceite fica no registro e na auditoria.
 * @param {TermosDaVersaoNova | null} termos @param {unknown} aceitos a versão que o administrador aceitou no painel
 * @returns {void}
 */
function exigirAceiteDosTermos(termos, aceitos) {
  if (!termos?.precisaAceitar || aceitos === termos.versao) return;
  throw new ErroHttp(409, `Para atualizar, leia e aceite os Termos de Licença de Uso ${termos.versao} da versão nova.`);
}

/**
 * "Atualizar agora" (edição AT): confere o aceite dos Termos novos e a senha de quem pediu e começa a baixar; o
 * painel acompanha pelo GET.
 * @param {TipoRouter} rotas @param {Componentes} componentes @param {() => object} situacaoCompleta
 */
function criarRotaDeInstalar(rotas, componentes, situacaoCompleta) {
  const { ambiente, auditoria, controleDeAcesso, instaladorDeAtualizacao, limiteDeTentativas, termosDaAtualizacao, usuarios } = componentes;
  rotas.post('/api/admin/atualizacao/instalar', controleDeAcesso.exigirPerfil('admin'), async (requisicao, resposta) => {
    const disponivel = exigirVersaoParaInstalar(componentes);
    const corpo = corpoDaRequisicao(requisicao);
    const termos = await termosConferidos(termosDaAtualizacao, disponivel);
    exigirAceiteDosTermos(termos, corpo.termos_aceitos);
    exigirSenhaConfirmada(requisicao, corpo.senha, {
      usuarios, auditoria, limiteDeTentativas, acaoNegada: 'atualizacao_senha_incorreta', mensagem: 'Para atualizar o SSC, confirme a sua senha de administrador.',
    });
    if (termos?.precisaAceitar) {
      termosDaAtualizacao.registrarAceite(termos, requisicao.usuario.usuario, disponivel.versao);
      auditoria.registrarDaRequisicao(requisicao, 'termos_aceitos', `Termos de Licença de Uso ${termos.versao}, antes de atualizar para a ${disponivel.versao}`);
    }
    const pacote = { instalador: /** @type {ArquivoDaVersao} */ (disponivel.instalador), manifesto: disponivel.manifesto, assinatura: disponivel.assinatura };
    void instaladorDeAtualizacao.iniciar(pacote, disponivel.versao, requisicao.usuario.usuario);
    auditoria.registrarDaRequisicao(requisicao, 'atualizacao_iniciada', `da ${ambiente.versao} para a ${disponivel.versao} (${ambiente.edicao})`);
    resposta.status(202).json(situacaoCompleta());
  });
  rotas.get('/api/admin/atualizacao/termos', controleDeAcesso.exigirPerfil('admin'), async (requisicao, resposta) => {
    const termos = await termosConferidos(termosDaAtualizacao, exigirVersaoParaInstalar(componentes));
    resposta.json(termos ?? { versao: null, texto: null, aceitaAqui: null, precisaAceitar: false });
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
