/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const { Router } = require('express');
const { corpoDaRequisicao } = require('../comum/campos-da-requisicao');
const { enderecoParaOCelular } = require('../acompanhamento/link-de-acompanhamento');
const { gerarTemaDaClinica } = require('../aparencia/tema-da-clinica');
const { PALETAS_PRONTAS } = require('../aparencia/paletas-prontas');

/** As paletas vão para o painel daqui: a tela de Configurações não guarda uma cópia que poderia divergir. */
const PALETAS_PARA_O_PAINEL = Object.entries(PALETAS_PRONTAS).map(([id, paleta]) => ({ id, ...paleta }));
const { validarConfiguracoes } = require('./validar-configuracoes');
const { exigirOpcao } = require('../comum/campos-da-requisicao');
const { dataLocalDiasAntes } = require('../comum/data-hora-local');
const { contarPacientesAnterioresA } = require('../manutencao/anonimizar-pacientes');
const { RETENCOES_DIAS } = require('./configuracoes-padrao');

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeConfiguracoes(componentes) {
  const { ambiente, auditoria, backup, configuracoes, controleDeAcesso, descobrirIpDoServidor, logoDaClinica, manutencao, notificador } = componentes;
  const rotas = Router();

  // antes de reduzir o prazo de retenção, o painel mostra quantos registros a próxima manutenção vai anonimizar
  rotas.get('/api/admin/retencao/previa', controleDeAcesso.exigirPerfil('admin'), (requisicao, resposta) => {
    const dias = exigirOpcao(Number(requisicao.query.dias), RETENCOES_DIAS.filter((opcao) => opcao > 0), 'Prazo de retenção');
    resposta.json(contarPacientesAnterioresA(componentes.banco, dataLocalDiasAntes(componentes.relogio(), dias)));
  });

  rotas.get('/api/admin/config', controleDeAcesso.exigirPerfil('admin'), async (requisicao, resposta) => {
    const situacaoDoBackup = { ultimo: backup.dataDoUltimo(), pasta: ambiente.pastaDeBackup, dias: ambiente.diasDeBackup };
    const todas = configuracoes.ler();
    // a chave derivada da senha da cópia do backup nunca sai do servidor
    const salvas = Object.fromEntries(Object.entries(todas).filter(([chave]) => chave !== 'backup_cifragem'));
    // _tema.ajustes: cores escurecidas para manter a leitura, mostradas como aviso no painel
    const tema = { ajustes: gerarTemaDaClinica(todas).ajustes };
    const logos = { geral: logoDaClinica.endereco(), telas: logoDaClinica.proprios() };
    // o que o QR da senha usa quando o endereço para o celular fica vazio (aparece como exemplo no campo)
    const enderecoAutomatico = enderecoParaOCelular({ endereco_celular: '' }, { ip: await descobrirIpDoServidor(), porta: ambiente.porta });
    resposta.json({
      ...salvas, _versao: ambiente.versao, _backup: situacaoDoBackup, _tema: tema, _paletas: PALETAS_PARA_O_PAINEL, _logos: logos,
      _endereco_celular_automatico: enderecoAutomatico,
    });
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
