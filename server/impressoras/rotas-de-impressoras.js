/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
/** @import { ImpressoraDoTotem } from '../tipos' */
const express = require('express');
const { corpoDaRequisicao, exigirOpcao, inteiroOuNulo } = require('../comum/campos-da-requisicao');
const { listarIpsDaMaquina } = require('../rede/enderecos-do-servidor');
const { atalhoDoTotem } = require('./atalho-do-totem');
const { PORTA_DAS_TERMICAS, procurarImpressoras, vizinhosNaRede } = require('./procurar-impressoras');
const { validarImpressora } = require('./validar-impressora');

const API = '/api/admin/impressoras';

/**
 * Configurações › Impressoras do totem (só o administrador): cadastro, busca na rede, teste e o atalho do modo quiosque.
 * @param {Componentes} componentes @returns {TipoRouter}
 */
function criarRotasDeImpressoras(componentes) {
  const { ambiente, auditoria, controleDeAcesso, impressoras, impressoraDeRede, impressaoDaSenha, programasDeImpressao } = componentes;
  /** @param {string} id */
  const impressorasDoPrograma = (id) => programasDeImpressao.exigirPorId(id).impressoras;
  /** @param {ImpressoraDoTotem} impressora */
  const descricao = (impressora) => (impressora.programa_id ? `${impressora.nome} (${impressora.impressora_local})` : `${impressora.nome} (${impressora.endereco}:${impressora.porta})`);
  const rotas = express.Router();
  const somenteAdmin = controleDeAcesso.exigirPerfil('admin');

  rotas.get(API, somenteAdmin, (requisicao, resposta) => resposta.json(impressoras.listar()));

  rotas.post(`${API}/procurar`, somenteAdmin, async (requisicao, resposta) => {
    const candidatos = ambiente.buscaDeImpressoras
      ?? vizinhosNaRede(listarIpsDaMaquina().map(({ ip }) => ip)).map((endereco) => ({ endereco, porta: PORTA_DAS_TERMICAS }));
    const encontradas = await procurarImpressoras({
      candidatos,
      portaAberta: (endereco, porta) => impressoraDeRede.portaAberta(endereco, porta),
      modelo: (endereco, porta) => impressoraDeRede.modelo(endereco, porta),
    });
    const cadastradas = impressoras.listar();
    /** @param {{ endereco: string, porta: number }} achada */
    const jaCadastrada = (achada) => cadastradas.some(({ endereco, porta }) => endereco === achada.endereco && porta === achada.porta);
    resposta.json(encontradas.map((achada) => ({ ...achada, cadastrada: jaCadastrada(achada) })));
  });

  rotas.post(API, somenteAdmin, (requisicao, resposta) => {
    const impressora = impressoras.criar(validarImpressora(corpoDaRequisicao(requisicao), impressorasDoPrograma));
    auditoria.registrarDaRequisicao(requisicao, 'impressora_criada', descricao(impressora));
    resposta.json(impressora);
  });

  rotas.put(`${API}/:id`, somenteAdmin, (requisicao, resposta) => {
    const impressora = impressoras.alterar(inteiroOuNulo(requisicao.params.id), validarImpressora(corpoDaRequisicao(requisicao), impressorasDoPrograma));
    auditoria.registrarDaRequisicao(requisicao, 'impressora_alterada', descricao(impressora));
    resposta.json(impressora);
  });

  rotas.delete(`${API}/:id`, somenteAdmin, (requisicao, resposta) => {
    const impressora = impressoras.excluir(inteiroOuNulo(requisicao.params.id));
    auditoria.registrarDaRequisicao(requisicao, 'impressora_excluida', impressora.nome);
    resposta.json({ ok: true });
  });

  rotas.post(`${API}/:id/teste`, somenteAdmin, async (requisicao, resposta) => {
    resposta.json(await impressaoDaSenha.imprimirTeste(inteiroOuNulo(requisicao.params.id)));
  });

  criarRotaDoAtalho(rotas, componentes);
  return rotas;
}

/**
 * O atalho leva o IP do servidor (o totem é outro computador) e, se escolhida, a impressora daquele totem.
 * @param {TipoRouter} rotas @param {Componentes} componentes
 */
function criarRotaDoAtalho(rotas, { ambiente, controleDeAcesso, descobrirIpDoServidor, impressoras }) {
  rotas.get('/api/admin/totem/atalho', controleDeAcesso.exigirPerfil('admin'), async (requisicao, resposta) => {
    const sistema = /** @type {'windows' | 'linux'} */ (exigirOpcao(requisicao.query.sistema, ['windows', 'linux'], 'Sistema do totem'));
    const impressoraId = inteiroOuNulo(requisicao.query.impressora);
    const escolhida = impressoraId ? impressoras.exigirPorId(impressoraId) : null;
    const ip = (await descobrirIpDoServidor()) ?? 'localhost';
    const { arquivo, tipo, conteudo } = atalhoDoTotem(sistema, `http://${ip}:${ambiente.porta}/totem/${escolhida ? `?impressora=${escolhida.id}` : ''}`);
    resposta.set({ 'Content-Type': `${tipo}; charset=utf-8`, 'Content-Disposition': `attachment; filename="${arquivo}"` }).send(conteudo);
  });
}

module.exports = { criarRotasDeImpressoras };
