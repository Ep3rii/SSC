export type Perfil = 'atendente' | 'gerente' | 'admin';
export type Fila = 'recepcao' | 'consultorio';

export interface UsuarioDoPainel {
  id: number;
  nome: string;
  usuario: string;
  perfil: Perfil;
  trocar_senha: boolean | number;
  ativo?: number;
}
export interface LocalDeAtendimento {
  id: number;
  nome: string;
  tipo: 'guiche' | 'consultorio';
  profissional: string | null;
  ativo: number;
}
export interface Profissional {
  id: number;
  nome: string;
  especialidade: string | null;
  consultorio_id: number | null;
  consultorio_nome: string | null;
  ativo: number;
}
export interface Senha {
  id: number;
  codigo: string;
  fila: Fila;
  prioridade: number;
  paciente: string | null;
  status: string;
  consultorio_id: number | null;
  consultorio_nome: string | null;
  agendamento_id: number | null;
  local_id: number | null;
  local_nome: string | null;
  chamada_por_nome: string | null;
  criada_em: string;
  chamada_em: string | null;
  vezes_chamada: number;
}
export interface Agendamento {
  id: number;
  paciente: string;
  telefone: string | null;
  documento: string | null;
  observacoes: string | null;
  profissional_id: number;
  profissional_nome: string | null;
  consultorio_id: number | null;
  consultorio_nome: string | null;
  data: string;
  hora: string;
  status: string;
  senha_id: number | null;
  senha_codigo: string | null;
  senha_status: string | null;
}
export interface ConfiguracaoPublica {
  nome_clinica?: string;
  agenda_inicio?: string;
  agenda_fim?: string;
  agenda_intervalo?: number;
  inatividade_min?: number;
  primeiro_acesso?: boolean;
}
export interface FiltroDaAuditoria {
  de: string;
  ate: string;
  usuario: string;
  categoria: string;
  q: string;
  pagina: number;
}
export interface ResultadoDaIntegridade {
  integra: boolean;
  verificados: number;
  problema_id: number | null;
  motivo?: string;
}

/** Uma tela do menu lateral. */
export interface TelaDoPainel {
  id: string;
  nome: string;
  /** 1 = atendente, 2 = gerente, 3 = administrador */
  nivel: number;
  desenhar: () => void | Promise<void>;
  /** redesenha sozinha quando a fila ou a agenda mudam */
  aoVivo?: boolean;
}
export interface GrupoDoMenu {
  grupo: string;
  nivel?: number;
}

/** Ação disparada por um elemento com data-acao; recebe o data-* do elemento. */
export type AcaoDeClique = (dados: DOMStringMap, elemento: HTMLElement) => void;
export type DadosDoFormulario = Record<string, string | boolean>;

declare global {
  /** Cliente do Socket.IO, carregado por <script src="/socket.io/socket.io.js">. */
  function io(): {
    on(evento: string, ouvinte: (dados?: { fila?: string }) => void): void;
  };
}
