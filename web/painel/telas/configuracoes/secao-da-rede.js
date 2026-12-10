// Configurações › Rede: o IP deste servidor, que a TV, o totem e os outros PCs usam, e as opções
// "Manter sempre este IP" e "Voltar ao IP automático" (o mesmo rede.ps1 do instalador do Windows).
/** @import { SituacaoDoIp } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { mostrarAviso } from '../../../shared/avisos-na-tela.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { abrirJanela } from '../../nucleo/janela-modal.js';
import { executarComTratamento } from '../../nucleo/tratamento-de-erros.js';

/** Enquanto a mudança roda no servidor, a seção pergunta de novo a cada intervalo. */
const INTERVALO_DE_ACOMPANHAMENTO_MS = 1500;
const DICA_DO_ROTEADOR = 'O mais seguro é também reservar este IP no roteador da clínica (reserva de DHCP), para ele não ser dado a outro aparelho.';

const RESULTADO_DA_OPERACAO = {
  ok: ['ok', 'Concluído'], falhou: ['erro', 'Não foi possível'], desfeito: ['erro', 'Desfeito'], nao_aplicavel: ['erro', 'Nada foi mudado'],
};

/** @returns {string} a seção vazia; o conteúdo chega por carregarSecaoDaRede */
export const secaoDaRede = () => `
    <section id="secao-rede" class="cartao secao-rede" aria-live="polite">
      <h2>Rede</h2>
      <div class="conteudo-da-rede"><p class="dica">Lendo a rede deste servidor…</p></div>
    </section>`;

/** @param {SituacaoDoIp} situacao @returns {string} */
function textoDaSituacao({ rede, fixadoPeloSsc }) {
  if (!rede) return '';
  if (rede.virtual) return 'Conexão virtual (VPN ou máquina virtual): o IP não é fixado por aqui.';
  if (fixadoPeloSsc) return 'IP fixo, mantido pelo SSC.';
  if (rede.dhcp) return `IP automático: o roteador pode trocá-lo, e a TV e o totem perderiam o SSC.${rede.semFio ? ' Conexão por Wi-Fi: prefira o cabo no servidor.' : ''}`;
  return 'IP fixo, configurado fora do SSC. Nada precisa ser feito.';
}

/** @param {SituacaoDoIp} situacao @returns {string} */
function dadosDaRede(situacao) {
  const { rede, erro } = situacao;
  if (!rede) return `<p class="dica">${escaparHtml(erro ? `Não foi possível ler a rede: ${erro}` : 'Nenhuma rede com roteador encontrada neste servidor.')}</p>`;
  return `
      <dl class="dados-da-rede">
        <div><dt>Conexão</dt><dd>${escaparHtml(rede.nome)}</dd></div>
        <div><dt>IP deste servidor</dt><dd><strong>${escaparHtml(rede.ip)}</strong></dd></div>
        <div><dt>Roteador</dt><dd>${escaparHtml(rede.gateway)}</dd></div>
      </dl>
      <p class="situacao-da-rede">${escaparHtml(textoDaSituacao(situacao))}</p>`;
}

/** @param {SituacaoDoIp['operacao']} operacao @returns {string} */
function resultadoDaUltimaMudanca(operacao) {
  if (!operacao || operacao.situacao === 'andamento') return '';
  const [classe, titulo] = RESULTADO_DA_OPERACAO[operacao.situacao];
  return `<p class="resultado-da-rede ${classe}"><strong>${titulo}:</strong> ${escaparHtml(operacao.mensagem)}</p>`;
}

/** @param {SituacaoDoIp} situacao @returns {string} */
function conteudoDaRede(situacao) {
  if (!situacao.suportado) {
    const ip = situacao.ipDoServidor
      ? `<dl class="dados-da-rede"><div><dt>IP deste servidor</dt><dd><strong>${escaparHtml(situacao.ipDoServidor)}</strong></dd></div></dl>` : '';
    return `${ip}<p>A rede deste servidor não é mudada pelo painel (só no Windows com o SSC instalado).</p>
      <p class="dica">Para a TV e o totem não perderem o SSC, reserve este IP no roteador da clínica (reserva de DHCP).</p>`;
  }
  if (situacao.operacao?.situacao === 'andamento') {
    return `<p class="aplicando-rede"><strong>Aplicando…</strong> A conexão pode piscar por alguns segundos. Se a rede não voltar, o SSC desfaz a mudança sozinho.</p>`;
  }
  const botoes = [
    situacao.podeFixar ? '<button type="button" class="btn" data-rede="fixar">Manter sempre este IP</button>' : '',
    situacao.fixadoPeloSsc ? '<button type="button" class="btn secundario" data-rede="automatico">Voltar ao IP automático</button>' : '',
  ].join('');
  return `${dadosDaRede(situacao)}${resultadoDaUltimaMudanca(situacao.operacao)}
      ${botoes ? `<div class="acoes-da-rede">${botoes}</div>` : ''}
      <p class="dica">${DICA_DO_ROTEADOR}</p>`;
}

/** @returns {HTMLElement | null} a seção, se a tela de Configurações ainda está aberta */
const secaoNaTela = () => document.getElementById('secao-rede');

/** Busca a situação e redesenha; durante uma mudança, continua acompanhando. @returns {Promise<void>} */
export async function carregarSecaoDaRede() {
  /** @type {SituacaoDoIp} */
  const situacao = await chamarApi('/admin/rede/ip');
  const secao = secaoNaTela();
  if (!secao) return;
  /** @type {HTMLElement} */ (secao.querySelector('.conteudo-da-rede')).innerHTML = conteudoDaRede(situacao);
  if (situacao.operacao?.situacao === 'andamento') setTimeout(() => executarComTratamento(carregarSecaoDaRede), INTERVALO_DE_ACOMPANHAMENTO_MS);
}

/** @param {'fixar' | 'automatico'} acao @returns {void} */
function confirmarMudanca(acao) {
  const fixar = acao === 'fixar';
  abrirJanela({
    titulo: fixar ? 'Manter sempre este IP' : 'Voltar ao IP automático',
    ok: fixar ? 'Manter este IP' : 'Voltar ao automático',
    corpo: `
      <p>${fixar
    ? 'O IP atual deste servidor passa a ser fixo, e a TV, o totem e os outros computadores continuam usando o mesmo endereço. Use só se este computador fica sempre nesta rede.'
    : 'Use se a clínica trocou de roteador ou de operadora. O endereço pode mudar: depois, confira os atalhos da TV, do totem e dos outros computadores.'}</p>
      <p class="dica">A conexão pode piscar por alguns segundos. Se a rede não voltar, o SSC desfaz a mudança sozinho.</p>
      <label>Confirme a sua senha de administrador <input name="senha" type="password" required autocomplete="current-password"></label>`,
    aoConfirmar: async ({ senha }) => {
      await chamarApi('/admin/rede/ip', { metodo: 'POST', corpo: { acao, senha } });
      mostrarAviso(fixar ? 'Fixando o IP deste servidor…' : 'Voltando ao IP automático…', 'ok');
      executarComTratamento(carregarSecaoDaRede);
    },
  });
}

/** @returns {void} */
export function ligarSecaoDaRede() {
  secaoNaTela()?.addEventListener('click', (evento) => {
    const botao = /** @type {HTMLElement} */ (evento.target).closest('[data-rede]');
    if (botao) confirmarMudanca(/** @type {'fixar' | 'automatico'} */ (/** @type {HTMLElement} */ (botao).dataset.rede));
  });
  executarComTratamento(carregarSecaoDaRede);
}
