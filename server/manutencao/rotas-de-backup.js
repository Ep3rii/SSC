/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const express = require('express');
const { Router } = express;
const { exigirSenhaConfirmada } = require('../autenticacao/confirmar-senha');
const { corpoDaRequisicao } = require('../comum/campos-da-requisicao');

/** Um banco de clínica com anos de uso fica em dezenas de MB; folga para o envio de um backup. */
const TAMANHO_MAXIMO_DO_ENVIO = '300mb';

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDaListaDeBackups({ ambiente, auditoria, controleDeAcesso, copiaDoBackup, listaDeBackups, notificador, restauracaoDeBackup, usuarios }) {
  const rotas = Router();
  const somenteAdmin = controleDeAcesso.exigirPerfil('admin');

  rotas.get('/api/admin/backups', somenteAdmin, (requisicao, resposta) => {
    resposta.json({ pasta: ambiente.pastaDeBackup, dias: ambiente.diasDeBackup, itens: listaDeBackups.listar(), copia: copiaDoBackup.situacao() });
  });

  rotas.post('/api/admin/backups', somenteAdmin, (requisicao, resposta) => {
    const nome = listaDeBackups.fazerManual();
    auditoria.registrarDaRequisicao(requisicao, 'backup_manual', nome);
    resposta.json({ nome });
  });

  // o arquivo chega sozinho (sem senha junto); restaurá-lo depois pede a senha, como qualquer backup da lista
  rotas.post('/api/admin/backups/enviar', somenteAdmin, express.raw({ type: () => true, limit: TAMANHO_MAXIMO_DO_ENVIO }), (requisicao, resposta) => {
    const nome = listaDeBackups.guardarEnviado(Buffer.isBuffer(requisicao.body) ? requisicao.body : Buffer.alloc(0));
    auditoria.registrarDaRequisicao(requisicao, 'backup_enviado', nome);
    resposta.json({ nome });
  });

  // o backup tem dados de pacientes: quem baixa fica registrado
  rotas.get('/api/admin/backups/:nome', somenteAdmin, (requisicao, resposta) => {
    const caminho = listaDeBackups.caminhoDe(String(requisicao.params.nome));
    auditoria.registrarDaRequisicao(requisicao, 'backup_baixado', String(requisicao.params.nome));
    resposta.download(caminho);
  });

  rotas.post('/api/admin/backups/:nome/restaurar', somenteAdmin, (requisicao, resposta) => {
    const nome = String(requisicao.params.nome);
    exigirSenhaConfirmada(requisicao, corpoDaRequisicao(requisicao).senha, {
      usuarios, auditoria, acaoNegada: 'backup_senha_incorreta', mensagem: 'Para restaurar um backup, confirme a sua senha de administrador.',
    });
    const { usuario, nome: nomeDoAdministrador, senha_hash: senhaHash } = usuarios.exigirPorId(requisicao.usuario.id);
    const { seguranca } = restauracaoDeBackup.restaurar(nome, { usuario, nome: nomeDoAdministrador, senhaHash });
    // gravado já no banco restaurado, que é o que segue em uso
    auditoria.registrarDaRequisicao(requisicao, 'backup_restaurado', `${nome} (o estado de antes ficou em ${seguranca})`);
    notificador.configuracoesAlteradas();
    notificador.filaAtualizada();
    resposta.json({ seguranca });
  });

  return rotas;
}

/** Cópia num pen drive ou pasta da rede. @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDaCopiaDoBackup({ auditoria, backup, controleDeAcesso, copiaDoBackup }) {
  const rotas = Router();
  const somenteAdmin = controleDeAcesso.exigirPerfil('admin');

  // a faixa de aviso do painel: cópia que falhou, atrasada, ou disco quase cheio
  rotas.get('/api/admin/backups/alertas', somenteAdmin, (requisicao, resposta) => {
    resposta.json(copiaDoBackup.situacao().alertas);
  });

  // pen drive ou pasta da rede; vazio desliga. Já tenta copiar o backup de hoje
  rotas.put('/api/admin/backups/destino', somenteAdmin, (requisicao, resposta) => {
    const destino = copiaDoBackup.definirDestino(corpoDaRequisicao(requisicao).destino);
    auditoria.registrarDaRequisicao(requisicao, 'backup_destino_alterado', destino || 'cópia desligada');
    if (destino) copiarAgora(requisicao);
    resposta.json(copiaDoBackup.situacao());
  });

  rotas.post('/api/admin/backups/copiar', somenteAdmin, (requisicao, resposta) => {
    copiarAgora(requisicao);
    resposta.json(copiaDoBackup.situacao());
  });

  /** Sem backup de hoje, faz um antes. A falha fica na situação (alerta), e não derruba a resposta. @param {import('express').Request} requisicao */
  function copiarAgora(requisicao) {
    try {
      backup.fazerSeFaltar();
      const arquivo = copiaDoBackup.copiarSeFaltar();
      if (arquivo) auditoria.registrarDaRequisicao(requisicao, 'backup_copiado', `${arquivo} → ${copiaDoBackup.destino()}`);
    } catch {
      // a mensagem já está em situacao().erro
    }
  }

  return rotas;
}

/** @param {Componentes} componentes @returns {TipoRouter} */
const criarRotasDeBackup = (componentes) => Router().use(criarRotasDaCopiaDoBackup(componentes), criarRotasDaListaDeBackups(componentes));

module.exports = { criarRotasDeBackup };
