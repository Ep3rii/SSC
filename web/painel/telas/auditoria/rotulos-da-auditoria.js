/** @type {Record<string, string>} */
export const ROTULO_DA_ACAO = {
  login: 'Entrou no sistema', logout: 'Saiu do sistema', sessao_bloqueada: 'Tela bloqueada por inatividade', sessao_expirada: 'Sessão encerrada por inatividade',
  login_falhou: 'Tentativa de login falhou', login_bloqueado: 'Login bloqueado (muitas tentativas)',
  senha_trocada: 'Trocou a própria senha', usuario_criado: 'Criou usuário', usuario_alterado: 'Alterou usuário', usuario_senha_incorreta: 'Senha incorreta ao criar ou alterar o acesso de um usuário',
  config_alterada: 'Alterou configurações', local_criado: 'Criou local', local_alterado: 'Alterou local',
  tv_criada: 'Cadastrou TV', tv_alterada: 'Alterou TV',
  aviso_criado: 'Criou aviso da TV', aviso_alterado: 'Alterou aviso da TV', aviso_excluido: 'Excluiu aviso da TV',
  impressora_criada: 'Cadastrou impressora', impressora_alterada: 'Alterou impressora', impressora_excluida: 'Excluiu impressora',
  programa_de_impressao_aprovado: 'Aprovou computador do totem', programa_de_impressao_excluido: 'Excluiu computador do totem',
  profissional_criado: 'Criou profissional', profissional_alterado: 'Alterou profissional',
  tipo_de_senha_criado: 'Criou tipo de senha', tipo_de_senha_alterado: 'Alterou tipo de senha',
  logo_alterado: 'Alterou o logo da clínica', personalizacao_da_instalacao: 'Aparência escolhida na instalação',
  perfil_de_aparencia: 'Perfil de aparência',
  senha_emitida: 'Emitiu senha', senha_chamada: 'Chamou senha', senha_status: 'Mudou situação da senha', senha_finalizacao_desfeita: 'Desfez a finalização de uma senha', senha_encaminhada: 'Encaminhou ao consultório',
  senhas_encerradas: 'Encerrou senhas pendentes',
  agendamento_criado: 'Marcou consulta', agendamento_alterado: 'Alterou consulta', agendamento_status: 'Mudou situação da consulta', agendamento_checkin: 'Fez check-in',
  backup_copiado: 'Copiou o backup para fora do servidor', backup_copia_falhou: 'Cópia do backup falhou',
  backup_destino_alterado: 'Mudou a pasta da cópia do backup', backup_trazido: 'Trouxe um backup da cópia para o servidor',
  backup_apagado: 'Excluiu um backup', diagnostico_baixado: 'Baixou o diagnóstico para o suporte', backup_senha_da_copia: 'Mudou a senha da cópia do backup', backups_vencidos_apagados: 'Excluiu backups do painel vencidos (LGPD)',
  metas_alteradas: 'Mudou as metas dos relatórios',
  atualizacao_iniciada: 'Iniciou a atualização do SSC', termos_aceitos: 'Aceitou os Termos de Licença de Uso', atualizacao_senha_incorreta: 'Senha incorreta ao atualizar o SSC',
  profissional_excluido: 'Excluiu profissional', profissional_arquivado: 'Arquivou profissional', profissional_desarquivado: 'Desarquivou profissional',
  local_excluido: 'Excluiu local', local_arquivado: 'Arquivou local', local_desarquivado: 'Desarquivou local',
  tipo_de_senha_excluido: 'Excluiu tipo de senha', tipo_de_senha_arquivado: 'Arquivou tipo de senha', tipo_de_senha_desarquivado: 'Desarquivou tipo de senha',
  usuario_excluido: 'Excluiu usuário', usuario_arquivado: 'Arquivou usuário', usuario_desarquivado: 'Desarquivou usuário', tv_excluido: 'Excluiu TV', serie_criada: 'Marcou série de consultas', bloqueio_criado: 'Bloqueou horário', bloqueio_removido: 'Removeu bloqueio de horário',
  dia_sem_atendimento_criado: 'Cadastrou dia sem atendimento', dia_sem_atendimento_removido: 'Removeu dia sem atendimento',
  espera_criada: 'Adicionou à lista de espera', espera_alterada: 'Alterou pedido da lista de espera',
  espera_situacao: 'Mudou situação na lista de espera', espera_encaixada: 'Encaixou da lista de espera',
  servidor_iniciado: 'Servidor iniciado', backup: 'Backup automático', anonimizacao: 'Anonimização (LGPD)', certificado_emitido: 'Certificado HTTPS emitido',
  ip_alterado: 'IP do servidor mudou', ip_confirmado: 'Confirmou o novo IP do servidor',
  ip_fixado: 'Fixou o IP do servidor', ip_fixar_falhou: 'Não conseguiu fixar o IP do servidor',
  ip_automatico: 'Voltou o servidor ao IP automático', ip_automatico_falhou: 'Não conseguiu voltar ao IP automático',
  ip_senha_incorreta: 'Senha incorreta ao mudar a rede',
  auditoria_exportada: 'Exportou a auditoria', auditoria_verificada: 'Verificou a integridade da auditoria',
};

/** @type {Record<string, string>} */
export const ROTULO_DA_CATEGORIA = {
  acesso: 'Acesso', usuarios: 'Usuários', cadastros: 'Cadastros', configuracoes: 'Configurações', atendimento: 'Atendimento', agenda: 'Agenda', sistema: 'Sistema',
};

/** Tentativas de invasão aparecem em destaque. */
export const ACOES_DE_ALERTA = ['login_falhou', 'login_bloqueado'];

/** Nomes das configurações, para o detalhe de "Alterou configurações" (o servidor registra as chaves). @type {Record<string, string>} */
export const ROTULO_DA_CONFIGURACAO = {
  nome_clinica: 'Nome da clínica', tv_nome_formato: 'Nome do paciente na TV', tv_voz: 'Voz na TV', tv_voz_velocidade: 'Velocidade da voz da TV', tv_destaque_segundos: 'Tempo da chamada em destaque', tv_voz_nome: 'Voz da TV', totem_mensagem: 'Mensagem do totem',
  totem_impressao: 'Impressão no totem', totem_modo_impressao: 'Quem imprime a senha', totem_papel: 'Largura do papel do totem', agenda_inicio: 'Início da agenda', agenda_fim: 'Fim da agenda', agenda_intervalo: 'Duração das consultas',
  retencao_dias: 'Prazo para apagar dados de pacientes', inatividade_min: 'Bloqueio por inatividade', paleta: 'Paleta de cores',
  cor_principal: 'Cor primária', cor_destaque: 'Cor secundária', cor_terciaria: 'Cor terciária', logo: 'Logo',
};

/** Ações cujo detalhe é uma lista de configurações. */
export const ACOES_COM_CONFIGURACOES = ['config_alterada', 'personalizacao_da_instalacao'];
