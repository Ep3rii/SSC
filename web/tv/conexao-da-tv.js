// Quando a TV perde o servidor, a sala precisa saber: as chamadas na tela podem estar velhas. O aviso espera alguns
// segundos (o Wi-Fi da TV oscila, e piscar o aviso assustaria quem espera) e mostra a hora da última atualização.
// A tela (principal.js) esmaece as chamadas e mostra o aviso em letra grande pelo "mostrar".
import { horaMinutoLocal } from '../shared/formatos-de-data.js';

/** Tempo real caído por menos que isso não vale aviso: a reconexão do Socket.IO costuma levar 1 a 3 s. */
const ESPERA_ANTES_DO_AVISO_MS = 5_000;
/** Consultas seguidas que falham, com o tempo real aparentemente de pé (ex.: servidor reiniciando). */
const FALHAS_PARA_AVISAR = 2;

export class ConexaoDaTv {
  /**
   * @param {{ mostrar: (texto: string | null) => void, agora?: () => Date,
   *   agendar?: (fazer: () => void, ms: number) => unknown, cancelar?: (tarefa: unknown) => void }} dependencias
   *   mostrar: o texto da última atualização (aviso ligado) ou null (conectada). Os temporizadores padrão vêm
   *   embrulhados: o setTimeout chamado como método de outro objeto dá "Illegal invocation" no navegador.
   */
  constructor({
    mostrar, agora = () => new Date(),
    agendar = (fazer, ms) => setTimeout(fazer, ms),
    cancelar = (tarefa) => clearTimeout(/** @type {ReturnType<typeof setTimeout> | undefined} */ (tarefa)),
  }) {
    this.mostrar = mostrar;
    this.agora = agora;
    this.agendar = agendar;
    this.cancelar = cancelar;
    /** @type {Date | null} */
    this.ultimaAtualizacao = null;
    this.falhasSeguidas = 0;
    this.tempoRealCaido = false;
    this.avisando = false;
    /** @type {unknown} */
    this.avisoAgendado = null;
  }

  /** As chamadas chegaram do servidor. @returns {void} */
  atualizou() {
    this.ultimaAtualizacao = this.agora();
    this.falhasSeguidas = 0;
    if (!this.tempoRealCaido) this.esconder();
  }

  /** Uma consulta das chamadas falhou. @returns {void} */
  falhou() {
    this.falhasSeguidas += 1;
    if (this.falhasSeguidas >= FALHAS_PARA_AVISAR) this.avisar();
  }

  /** O tempo real caiu: avisa se não voltar logo. @returns {void} */
  caiu() {
    this.tempoRealCaido = true;
    this.cancelar(this.avisoAgendado);
    this.avisoAgendado = this.agendar(() => this.avisar(), ESPERA_ANTES_DO_AVISO_MS);
  }

  /** O tempo real voltou (a TV recarrega as chamadas em seguida). @returns {void} */
  voltou() {
    this.tempoRealCaido = false;
    this.cancelar(this.avisoAgendado);
    this.avisoAgendado = null;
    this.esconder();
  }

  /** @returns {void} */
  avisar() {
    if (this.avisando) return;
    this.avisando = true;
    this.mostrar(this.ultimaAtualizacao ? `Atualizado às ${horaMinutoLocal(this.ultimaAtualizacao)}` : 'Ainda sem nenhuma atualização');
  }

  /** @returns {void} */
  esconder() {
    if (!this.avisando) return;
    this.avisando = false;
    this.mostrar(null);
  }
}
