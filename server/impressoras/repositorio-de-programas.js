/** @import { BancoDeDados } from '../banco/banco-de-dados' */
/** @import { ImpressoraDoComputador, ProgramaDeImpressao, Relogio } from '../tipos' */
const { createHash, timingSafeEqual } = require('node:crypto');
const { ErroHttp } = require('../comum/erro-http');

/** Sem notícia do programa por mais que isso, o painel o mostra desconectado (ele chama o servidor a cada 25 s). */
const CONECTADO_ATE_MS = 60_000;
/** Um computador com mais impressoras que isso é engano: a lista vai para o painel. */
const MAXIMO_DE_IMPRESSORAS = 30;
/** O programa do computador (Windows ou Linux) e o app SSC Totem dos tablets Android. */
const SISTEMAS = ['windows', 'linux', 'android'];
const ID_DO_PROGRAMA = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/**
 * Quem se apresenta não precisa de login: sem limite, um aparelho na rede encheria o painel de "Aguardando
 * aprovação" com nomes enganosos. Uma clínica tem poucos totens.
 */
const MAXIMO_AGUARDANDO = 10;
const MAXIMO_AGUARDANDO_POR_IP = 3;

/**
 * @typedef {{ id: string, segredo_hash: string, computador: string, sistema: string, versao: string | null, impressoras: string,
 *   aprovado: number, criado_em: string, visto_em: string, ip: string | null, conexao_segura: number }} LinhaDoPrograma
 */

/** @param {string} segredo @returns {Buffer} */
const hashDoSegredo = (segredo) => createHash('sha256').update(segredo).digest();

/** @param {unknown} lista @returns {ImpressoraDoComputador[]} só os campos esperados, com tamanho limitado */
function impressorasInformadas(lista) {
  if (!Array.isArray(lista)) return [];
  return lista.slice(0, MAXIMO_DE_IMPRESSORAS).filter((item) => item && typeof item.nome === 'string' && item.nome.trim())
    .map((item) => ({ nome: String(item.nome).slice(0, 120), padrao: item.padrao === true, situacao: String(item.situacao ?? 'pronta').slice(0, 20) }));
}

/**
 * Os programas de impressão dos computadores do totem. Cada um se apresenta com um id e um segredo gerados na
 * instalação; o servidor guarda só o hash do segredo, e o programa só recebe senhas depois de aprovado no painel.
 */
class RepositorioDeProgramas {
  /** @param {{ banco: BancoDeDados, relogio: Relogio }} dependencias */
  constructor({ banco, relogio }) {
    this.banco = banco;
    this.relogio = relogio;
  }

  /**
   * O programa chega (ou volta): cria aguardando aprovação, ou confere o segredo e atualiza o que ele informou.
   * @param {{ id: string, segredo: string }} credenciais
   * @param {{ computador?: unknown, sistema?: unknown, versao?: unknown, impressoras?: unknown }} informado
   * @param {{ ip: string, segura: boolean }} origem de onde se apresentou (aparece no painel, para conferir antes de aprovar)
   *   e se veio pela porta HTTPS da clínica
   * @returns {ProgramaDeImpressao}
   */
  apresentar({ id, segredo }, { computador, sistema, versao, impressoras }, { ip, segura }) {
    const agora = this.relogio().toISOString();
    const dados = [String(computador ?? '').slice(0, 63) || 'Computador sem nome', SISTEMAS.includes(String(sistema)) ? String(sistema) : 'windows',
      String(versao ?? '').slice(0, 20) || null, JSON.stringify(impressorasInformadas(impressoras))];
    if (this.buscar(id)) {
      this.autenticar({ id, segredo });
      this.banco.executar(`UPDATE programas_de_impressao SET computador = ?, sistema = ?, versao = ?, impressoras = ?, visto_em = ?, ip = ?,
        conexao_segura = ? WHERE id = ?`, ...dados, agora, ip, segura ? 1 : 0, id);
    } else {
      this.exigirVagaParaAguardar(ip);
      this.banco.executar(`INSERT INTO programas_de_impressao (id, segredo_hash, computador, sistema, versao, impressoras, criado_em, visto_em, ip,
        conexao_segura) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, hashDoSegredo(segredo).toString('hex'), ...dados, agora, agora, ip, segura ? 1 : 0);
    }
    return this.exigirPorId(id);
  }

  /** @param {string} ip @returns {void} lança 429 se já há computadores demais aguardando aprovação */
  exigirVagaParaAguardar(ip) {
    const aguardando = this.banco.contar('SELECT COUNT(*) AS total FROM programas_de_impressao WHERE aprovado = 0');
    const doIp = this.banco.contar('SELECT COUNT(*) AS total FROM programas_de_impressao WHERE aprovado = 0 AND ip = ?', ip);
    if (aguardando < MAXIMO_AGUARDANDO && doIp < MAXIMO_AGUARDANDO_POR_IP) return;
    throw new ErroHttp(429, 'Há computadores demais aguardando aprovação. Aprove ou exclua os que estão em Configurações › Impressoras do totem.');
  }

  /** @param {{ id: string, segredo: string }} credenciais @returns {ProgramaDeImpressao} */
  autenticar({ id, segredo }) {
    const linha = this.buscar(id);
    const confere = linha && timingSafeEqual(Buffer.from(linha.segredo_hash, 'hex'), hashDoSegredo(segredo));
    if (!confere) throw new ErroHttp(401, 'Programa de impressão não reconhecido: reinstale o programa no computador do totem.');
    return this.paraOPainel(linha);
  }

  /** Cada pedido de senha do programa conta como sinal de vida. @param {string} id @returns {void} */
  registrarVisita(id) {
    this.banco.executar('UPDATE programas_de_impressao SET visto_em = ? WHERE id = ?', this.relogio().toISOString(), id);
  }

  /** @returns {ProgramaDeImpressao[]} os aguardando aprovação primeiro */
  listar() {
    /** @type {LinhaDoPrograma[]} */
    const linhas = this.banco.buscarTodos('SELECT * FROM programas_de_impressao ORDER BY aprovado, computador, id');
    return linhas.map((linha) => this.paraOPainel(linha));
  }

  /** @param {string} id @returns {ProgramaDeImpressao} */
  exigirPorId(id) {
    const linha = this.buscar(id);
    if (!linha) throw new ErroHttp(404, `Programa de impressão não encontrado (id ${String(id).slice(0, 40)}).`);
    return this.paraOPainel(linha);
  }

  /** @param {string} id @returns {ProgramaDeImpressao} */
  aprovar(id) {
    this.exigirPorId(id);
    this.banco.executar('UPDATE programas_de_impressao SET aprovado = 1 WHERE id = ?', id);
    return this.exigirPorId(id);
  }

  /** O computador saiu do totem: o programa e as impressoras dele. @param {string} id @returns {ProgramaDeImpressao} */
  excluir(id) {
    const programa = this.exigirPorId(id);
    this.banco.emTransacao(() => {
      this.banco.executar('DELETE FROM impressoras WHERE programa_id = ?', id);
      this.banco.executar('DELETE FROM programas_de_impressao WHERE id = ?', id);
    });
    return programa;
  }

  /** @param {string} id @returns {LinhaDoPrograma | undefined} */
  buscar(id) {
    if (!ID_DO_PROGRAMA.test(id)) return undefined;
    return this.banco.buscarUm('SELECT * FROM programas_de_impressao WHERE id = ?', id);
  }

  /** @param {LinhaDoPrograma} linha @returns {ProgramaDeImpressao} */
  paraOPainel(linha) {
    return {
      id: linha.id, computador: linha.computador, sistema: linha.sistema, versao: linha.versao, impressoras: JSON.parse(linha.impressoras),
      aprovado: linha.aprovado === 1, visto_em: linha.visto_em, ip: linha.ip ?? null, conexao_segura: linha.conexao_segura === 1,
      conectado: this.relogio().getTime() - new Date(linha.visto_em).getTime() < CONECTADO_ATE_MS,
    };
  }
}

module.exports = { ID_DO_PROGRAMA, RepositorioDeProgramas };
