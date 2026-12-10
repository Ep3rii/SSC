/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const { Router } = require('express');
const { corpoDaRequisicao } = require('../comum/campos-da-requisicao');
const { gerarTemaDaClinica } = require('../aparencia/tema-da-clinica');
const { PALETAS_PRONTAS } = require('../aparencia/paletas-prontas');

/** As paletas vão para o painel daqui: a tela de Configurações não guarda uma cópia que poderia divergir. */
const PALETAS_PARA_O_PAINEL = Object.entries(PALETAS_PRONTAS).map(([id, paleta]) => ({ id, ...paleta }));
const { validarConfiguracoes } = require('./validar-configuracoes');

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeConfiguracoes({ ambiente, auditoria, backup, configuracoes, controleDeAcesso, logoDaClinica, manutencao, notificador }) {
  const rotas = Router();

  rotas.get('/api/admin/config', controleDeAcesso.exigirPerfil('admin'), (requisicao, resposta) => {
    const situacaoDoBackup = { ultimo: backup.dataDoUltimo(), pasta: ambiente.pastaDeBackup, dias: ambiente.diasDeBackup };
    const salvas = configuracoes.ler();
    // _tema.ajustes: cores escurecidas para manter a leitura, mostradas como aviso no painel
    const tema = { ajustes: gerarTemaDaClinica(salvas).ajustes };
    const logos = { geral: logoDaClinica.endereco(), telas: logoDaClinica.proprios() };
    resposta.json({ ...salvas, _versao: ambiente.versao, _backup: situacaoDoBackup, _tema: tema, _paletas: PALETAS_PARA_O_PAINEL, _logos: logos });
  });

  rotas.put('/api/admin/config', controleDeAcesso.exigirPerfil('admin'), (requisicao, resposta) => {
    const antes = Object.entries(configuracoes.ler());
    configuracoes.salvar(validarConfiguracoes(corpoDaRequisicao(requisicao)));
    const depois = configuracoes.ler();
    const alteradas = antes.filter(([chave, valor]) => Object(depois)[chave] !== valor).map(([chave]) => chave);
    if (alteradas.length) auditoria.registrarDaRequisicao(requisicao, 'config_alterada', alteradas.join(', '));
    // prazo menor vale na hora, sem esperar a próxima manutenção
    if (alteradas.includes('retencao_dias')) manutencao.executar();
    notificador.configuracoesAlteradas();
    resposta.json(depois);
  });

  return rotas;
}

module.exports = { criarRotasDeConfiguracoes };
