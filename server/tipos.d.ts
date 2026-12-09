export type Perfil = 'atendente' | 'gerente' | 'admin';
export type TipoDeLocal = 'guiche' | 'consultorio';
export type Fila = 'recepcao' | 'consultorio';
export type StatusDaSenha = 'aguardando' | 'chamada' | 'em_atendimento' | 'finalizada' | 'ausente' | 'cancelada';
export type StatusDoAgendamento = 'agendado' | 'chegou' | 'atendido' | 'faltou' | 'cancelado';
export type Relogio = () => Date;
export type CorpoDaRequisicao = Record<string, unknown>;
export type ValorSql = string | number | null;

export interface Usuario {
  id: number;
  nome: string;
  usuario: string;
  senha_hash: string;
  perfil: Perfil;
  ativo: number;
  trocar_senha: number;
}
export type UsuarioDaSessao = Pick<Usuario, 'id' | 'nome' | 'usuario' | 'perfil' | 'trocar_senha'>;
export type AutorDaAcao = Pick<Usuario, 'id' | 'usuario'>;

export interface Local {
  id: number;
  nome: string;
  tipo: TipoDeLocal;
  profissional: string | null;
  ativo: number;
}
export type DadosDoLocal = Omit<Local, 'id'>;

export interface Profissional {
  id: number;
  nome: string;
  especialidade: string | null;
  consultorio_id: number | null;
  ativo: number;
}
export type DadosDoProfissional = Omit<Profissional, 'id'>;

/** Linha de `senhas` com os nomes trazidos das tabelas relacionadas. */
export interface Senha {
  id: number;
  codigo: string;
  fila: Fila;
  prioridade: number;
  paciente: string | null;
  consultorio_id: number | null;
  agendamento_id: number | null;
  status: StatusDaSenha;
  criada_em: string;
  chamada_em: string | null;
  local_id: number | null;
  vezes_chamada: number;
  local_nome: string | null;
  local_tipo: TipoDeLocal | null;
  consultorio_profissional: string | null;
  agenda_profissional: string | null;
}
export interface NovaSenha {
  fila: Fila;
  origem: 'totem' | 'painel';
  prioridade?: boolean;
  paciente?: string | null;
  consultorioId?: number | null;
  agendamentoId?: number | null;
  senhaOrigemId?: number | null;
  usuarioId?: number | null;
}
export interface FiltroDeSenhas {
  data: string;
  fila: string | null;
  status: string[];
}

export interface DadosDoAgendamento {
  paciente: string;
  telefone: string | null;
  documento: string | null;
  profissional_id: number;
  consultorio_id: number | null;
  data: string;
  hora: string;
  observacoes: string | null;
}
export interface Agendamento extends DadosDoAgendamento {
  id: number;
  status: StatusDoAgendamento;
  senha_id: number | null;
}

export interface Configuracoes {
  nome_clinica: string;
  tv_nome_formato: string;
  tv_voz: string;
  totem_mensagem: string;
  totem_impressao: string;
  agenda_inicio: string;
  agenda_fim: string;
  agenda_intervalo: string;
  retencao_dias: string;
  inatividade_min: string;
}

export interface EventoDeAuditoria {
  acao: string;
  detalhe?: string;
  autor?: AutorDaAcao | null;
  ip?: string | null;
}
export interface RegistroDeAuditoria {
  id: number;
  quando: string;
  usuario_id: number | null;
  usuario: string | null;
  acao: string;
  detalhe: string | null;
  ip: string | null;
  hash_anterior: string | null;
  hash: string | null;
}
export interface FiltroDeAuditoria {
  de: string;
  ate: string;
  categoria: string | null;
  usuario: string | null;
  busca: string | null;
  acao: string | null;
  pagina: number;
}

export interface Logger {
  info(evento: string, campos?: Record<string, unknown>): void;
  erro(evento: string, erro: unknown, campos?: Record<string, unknown>): void;
}

export interface NotificadorDasTelas {
  filaAtualizada(fila?: Fila | 'agenda'): void;
  senhaChamada(chamada: object): void;
  configuracoesAlteradas(): void;
  redeAlterada(): void;
}

export interface ParTls {
  key: string | Buffer;
  cert: string | Buffer;
}
export interface ParPem {
  certificado: string;
  chave: string;
}
export interface EnderecosDoServidor {
  ips: string[];
  nomes: string[];
}
export interface AlertaDeIp {
  anterior: string;
  atual: string;
}

export interface Ambiente {
  pastaDeDados: string;
  pastaDeBackup: string;
  diasDeBackup: number;
  host: string;
  porta: number;
  portaHttps: number;
  httpsAutomatico: boolean;
  tlsProprio: ParTls | null;
  senhaInicial: string | null;
  portasDedicadas: { tela: string; porta: number }[];
  versao: string;
}

declare global {
  namespace Express {
    interface Request {
      usuario: UsuarioDaSessao;
      token: string;
    }
  }
}
