/** @type {Record<string, string[]>} */
const CATEGORIAS_DE_AUDITORIA = {
  acesso: ['login', 'logout', 'login_falhou', 'login_bloqueado', 'senha_trocada', 'sessao_bloqueada', 'sessao_expirada'],
  usuarios: ['usuario_criado', 'usuario_alterado', 'usuario_senha_incorreta'],
  cadastros: ['local_criado', 'local_alterado', 'tv_criada', 'tv_alterada', 'aviso_criado', 'aviso_alterado', 'aviso_excluido', 'impressora_criada', 'impressora_alterada', 'impressora_excluida', 'programa_de_impressao_aprovado', 'programa_de_impressao_excluido', 'profissional_criado', 'profissional_alterado', 'tipo_de_senha_criado', 'tipo_de_senha_alterado'],
  configuracoes: [
    'config_alterada', 'logo_alterado', 'personalizacao_da_instalacao', 'perfil_de_aparencia',
    'ip_fixado', 'ip_fixar_falhou', 'ip_automatico', 'ip_automatico_falhou', 'ip_senha_incorreta',
    'backup_manual', 'backup_enviado', 'backup_baixado', 'backup_restaurado', 'backup_senha_incorreta', 'backup_apagado', 'backup_senha_da_copia', 'diagnostico_baixado',
    'atualizacao_iniciada', 'atualizacao_senha_incorreta', 'termos_aceitos',
  ],
  atendimento: ['senha_emitida', 'senha_chamada', 'senha_status', 'senha_finalizacao_desfeita', 'senha_encaminhada', 'senhas_encerradas'],
  agenda: ['agendamento_criado', 'agendamento_alterado', 'agendamento_status', 'agendamento_checkin'],
  sistema: [
    'servidor_iniciado', 'backup', 'backups_vencidos_apagados', 'anonimizacao', 'certificado_emitido', 'ip_alterado', 'ip_confirmado',
    'auditoria_exportada', 'auditoria_verificada',
  ],
};

const ACOES_ADMINISTRATIVAS = [
  ...CATEGORIAS_DE_AUDITORIA.usuarios, ...CATEGORIAS_DE_AUDITORIA.cadastros, ...CATEGORIAS_DE_AUDITORIA.configuracoes, 'senhas_encerradas',
];

/** @param {string} acao @returns {string} */
function categoriaDaAcao(acao) {
  return Object.keys(CATEGORIAS_DE_AUDITORIA).find((categoria) => CATEGORIAS_DE_AUDITORIA[categoria].includes(acao)) ?? 'sistema';
}

module.exports = { CATEGORIAS_DE_AUDITORIA, ACOES_ADMINISTRATIVAS, categoriaDaAcao };
