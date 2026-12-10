/** @import { GrupoDoMenu, TelaDoPainel } from '../tipos-do-painel' */
import { desenharAgenda } from './agenda/tela-agenda.js';
import { desenharAtendimento } from './atendimento/tela-atendimento.js';
import { desenharAuditoria } from './auditoria/tela-auditoria.js';
import { desenharLocais } from './cadastros/tela-locais.js';
import { desenharProfissionais } from './cadastros/tela-profissionais.js';
import { desenharTiposDeSenha } from './cadastros/tela-tipos-de-senha.js';
import { desenharUsuarios } from './cadastros/tela-usuarios.js';
import { desenharConfiguracoes } from './configuracoes/tela-configuracoes.js';
import { desenharEmitir } from './emitir/tela-emitir.js';
import { desenharRelatorios } from './relatorios/tela-relatorios.js';
import { desenharSenhasDoDia } from './senhas-do-dia/tela-senhas-do-dia.js';
import { desenharTvs } from './tvs/tela-tvs.js';

/** Ordem do menu; os grupos viram separadores. Nível: 1 atendente, 2 gerente, 3 administrador. @type {(TelaDoPainel | GrupoDoMenu)[]} */
export const ITENS_DO_MENU = [
  { grupo: 'Operação' },
  { id: 'atendimento', nome: 'Atendimento', nivel: 1, desenhar: desenharAtendimento, aoVivo: true },
  { id: 'agenda', nome: 'Agenda', nivel: 1, desenhar: desenharAgenda, aoVivo: true },
  { id: 'emitir', nome: 'Emitir senha', nivel: 1, desenhar: desenharEmitir },
  { id: 'senhas', nome: 'Senhas do dia', nivel: 1, desenhar: desenharSenhasDoDia, aoVivo: true },
  { grupo: 'Gestão', nivel: 2 },
  { id: 'relatorios', nome: 'Relatórios', nivel: 2, desenhar: desenharRelatorios },
  { id: 'profissionais', nome: 'Profissionais', nivel: 2, desenhar: desenharProfissionais },
  { id: 'locais', nome: 'Guichês e consultórios', nivel: 2, desenhar: desenharLocais },
  { id: 'tipos', nome: 'Tipos de senha', nivel: 2, desenhar: desenharTiposDeSenha },
  { id: 'tvs', nome: 'TVs', nivel: 2, desenhar: desenharTvs },
  { id: 'usuarios', nome: 'Usuários', nivel: 2, desenhar: desenharUsuarios },
  { grupo: 'Sistema', nivel: 3 },
  { id: 'config', nome: 'Configurações', nivel: 3, desenhar: desenharConfiguracoes },
  { id: 'auditoria', nome: 'Auditoria', nivel: 3, desenhar: desenharAuditoria },
];

/** @returns {TelaDoPainel[]} */
export const telasDoMenu = () => /** @type {TelaDoPainel[]} */ (ITENS_DO_MENU.filter((item) => 'id' in item));
