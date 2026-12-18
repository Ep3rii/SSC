/** @import { Express } from 'express' */
/** @import { Componentes } from './compor-componentes' */
const path = require('node:path');
const express = require('express');
const { criarRotasDeAgendamentos } = require('../agendamentos/rotas-de-agendamentos');
const { criarRotasDeAcompanhamento } = require('../acompanhamento/rotas-de-acompanhamento');
const { criarRotasDeAparencia } = require('../aparencia/rotas-de-aparencia');
const { criarRotasDeAvisosDaTv } = require('../avisos-da-tv/rotas-de-avisos-da-tv');
const { criarRotasDePerfisDeAparencia } = require('../aparencia/rotas-de-perfis-de-aparencia');
const { criarRotasDeAtualizacao } = require('../atualizacoes/rotas-de-atualizacao');
const { criarRotasDeAuditoria } = require('../auditoria/rotas-de-auditoria');
const { criarRotasDeAutenticacao } = require('../autenticacao/rotas-de-autenticacao');
const { criarRotasDeCertificado } = require('../certificados/rotas-de-certificado');
const { criarRotasDeConfiguracoes } = require('../configuracoes/rotas-de-configuracoes');
const { criarRotasDeLocais } = require('../locais/rotas-de-locais');
const { criarRotasDeBackup } = require('../manutencao/rotas-de-backup');
const { criarRotasDeProfissionais } = require('../profissionais/rotas-de-profissionais');
const { criarRotasDeRede } = require('../rede/rotas-de-rede');
const { criarRotasDeRelatorios } = require('../relatorios/rotas-de-relatorios');
const { criarRotasDeEncerramentoDoDia } = require('../senhas/rotas-de-encerramento-do-dia');
const { criarRotasDeSenhas } = require('../senhas/rotas-de-senhas');
const { criarRotasDoSobre } = require('../sobre/rotas-do-sobre');
const { criarRotasPublicas } = require('../telas-publicas/rotas-publicas');
const { criarRotasDeTiposDeSenha } = require('../tipos-de-senha/rotas-de-tipos-de-senha');
const { criarRotasDeTvs } = require('../tvs/rotas-de-tvs');
const { criarRotasDeSeries } = require('../agendamentos/rotas-de-series');
const { criarRotasDeBloqueios } = require('../bloqueios-de-agenda/rotas-de-bloqueios');
const { criarRotasDeDiasSemAtendimento } = require('../dias-sem-atendimento/rotas-de-dias-sem-atendimento');
const { criarRotasDaListaDeEspera } = require('../lista-de-espera/rotas-da-lista-de-espera');
const { criarRotasDeRemocao } = require('../cadastros/rotas-de-remocao');
const { criarRotasDeUsuarios } = require('../usuarios/rotas-de-usuarios');
const { criarRotasDeImpressoras } = require('../impressoras/rotas-de-impressoras');
const { criarRotasDosProgramasDeImpressao } = require('../impressoras/rotas-dos-programas');
const { criarRotasDeDiagnostico } = require('../diagnostico/rotas-de-diagnostico');
const { aplicarCabecalhosDeSeguranca } = require('./cabecalhos-de-seguranca');
const { RAIZ_DO_PROJETO } = require('./ler-ambiente');
const { responderErros, responderRotaInexistente } = require('./responder-erros');

const CRIADORES_DE_ROTAS = [
  criarRotasPublicas, criarRotasDeCertificado, criarRotasDeAutenticacao, criarRotasDeLocais, criarRotasDeProfissionais, criarRotasDeSenhas,
  criarRotasDeAgendamentos, criarRotasDeUsuarios, criarRotasDeRelatorios, criarRotasDeConfiguracoes, criarRotasDeEncerramentoDoDia,
  criarRotasDeAuditoria, criarRotasDeRede, criarRotasDeTiposDeSenha, criarRotasDeAparencia, criarRotasDeBackup,
  criarRotasDeAtualizacao, criarRotasDePerfisDeAparencia, criarRotasDoSobre, criarRotasDeTvs,
  criarRotasDeAvisosDaTv, criarRotasDeAcompanhamento, criarRotasDeSeries, criarRotasDeBloqueios, criarRotasDeDiasSemAtendimento,
  criarRotasDaListaDeEspera, criarRotasDeRemocao, criarRotasDeImpressoras, criarRotasDosProgramasDeImpressao, criarRotasDeDiagnostico,
];

/** @param {Express} aplicacaoWeb @param {Componentes} componentes @returns {void} */
function registrarRotas(aplicacaoWeb, componentes) {
  aplicacaoWeb.disable('x-powered-by');
  aplicacaoWeb.use(aplicarCabecalhosDeSeguranca({ somenteHttps: Boolean(componentes.ambiente.tlsProprio) }));
  aplicacaoWeb.use(express.json({ limit: '100kb' }));
  aplicacaoWeb.use(express.static(path.join(RAIZ_DO_PROJETO, 'web'), { extensions: ['html'] }));
  for (const criarRotas of CRIADORES_DE_ROTAS) aplicacaoWeb.use(criarRotas(componentes));
  aplicacaoWeb.use('/api', responderRotaInexistente);
  aplicacaoWeb.use(responderErros(componentes.logger));
}

module.exports = { registrarRotas };
