/** @import { Router as TipoRouter } from 'express' */
/** @import { Componentes } from '../aplicacao/compor-componentes' */
const express = require('express');
const { Router } = express;
const { exigirSenhaConfirmada } = require('../autenticacao/confirmar-senha');
const { corpoDaRequisicao } = require('../comum/campos-da-requisicao');

/** Um banco de clínica com anos de uso fica em dezenas de MB; folga para o envio de um backup. */
const TAMANHO_MAXIMO_DO_ENVIO = '300mb';

/** @param {Componentes} componentes @returns {TipoRouter} */
function criarRotasDeBackup({ ambiente, auditoria, controleDeAcesso, listaDeBackups, notificador, restauracaoDeBackup, usuarios }) {
  const rotas = Router();
  const somenteAdmin = controleDeAcesso.exigirPerfil('admin');

  rotas.get('/api/admin/backups', somenteAdmin, (requisicao, resposta) => {
    resposta.json({ pasta: ambiente.pastaDeBackup, dias: ambiente.diasDeBackup, itens: listaDeBackups.listar() });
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

module.exports = { criarRotasDeBackup };
