// "Atualizar agora" (edição AT): confirma a senha, acompanha o download e a instalação e, no Windows, recarrega
// o painel quando o servidor volta na versão nova. No Linux, mostra o comando para rodar como root.
/** @import { SituacaoDaAtualizacao, TermosDaVersaoNova } from '../tipos-do-painel' */
import { mostrarAviso } from '../../shared/avisos-na-tela.js';
import { chamarApi } from '../../shared/cliente-da-api.js';
import { copiarTexto } from '../../shared/copiar-texto.js';
import { escaparHtml } from '../../shared/escapar-html.js';
import { abrirJanela } from '../nucleo/janela-modal.js';
import { markdownSimplesEmHtml } from '../nucleo/markdown-simples.js';
import { executarComTratamento } from '../nucleo/tratamento-de-erros.js';

const INTERVALO_MS = 2000;
/** O instalador leva cerca de 1 minuto; depois disso, algo deu errado e o administrador precisa saber. */
const PRAZO_DA_VOLTA_MS = 5 * 60_000;

/** @param {number} ms @returns {Promise<void>} */
const esperar = (ms) => new Promise((pronto) => { setTimeout(pronto, ms); });

/**
 * O texto do botão, ou null quando este servidor não atualiza pelo painel (edição MN ou versão sem instalador).
 * @param {SituacaoDaAtualizacao | null | undefined} situacao @returns {string | null}
 */
export function rotuloDoAtualizar(situacao) {
  const instalador = situacao?.edicao === 'AT' ? situacao.disponivel?.instalador : null;
  if (!instalador) return null;
  return instalador.nome.endsWith('.run') ? 'Baixar no servidor' : 'Atualizar agora';
}

/** Cortina sobre o painel enquanto o servidor baixa e instala. @param {string | null} texto null esconde @returns {void} */
function mostrarCortina(texto) {
  document.getElementById('cortina-de-atualizacao')?.remove();
  if (!texto) return;
  document.body.insertAdjacentHTML('beforeend', `<div id="cortina-de-atualizacao" class="cortina-de-atualizacao" role="status" aria-live="polite">
    <div class="cartao"><span class="girando" aria-hidden="true"></span><p>${escaparHtml(texto)}</p></div></div>`);
}

/** @param {string} versaoAnterior @returns {Promise<void>} recarrega o painel quando o servidor responde com outra versão */
async function esperarAVersaoNova(versaoAnterior) {
  const limite = Date.now() + PRAZO_DA_VOLTA_MS;
  while (Date.now() < limite) {
    await esperar(INTERVALO_MS * 2);
    const sobre = /** @type {{ versao: string } | null} */ (await chamarApi('/sobre').catch(() => null));
    if (sobre && sobre.versao !== versaoAnterior) {
      location.reload();
      return;
    }
  }
  mostrarCortina(null);
  // se a versão nova não sobe, o instalador volta à anterior sozinho e conta o motivo em instalacao.log
  mostrarAviso('A atualização está demorando mais que o esperado. Confira o servidor e o andamento em C:\\SSC\\instalacao.log.', 'erro');
}

/** @param {string} comando @returns {void} */
function mostrarComandoDoLinux(comando) {
  abrirJanela({
    titulo: 'Instalador baixado no servidor',
    ok: 'Copiar comando',
    corpo: `<p>No servidor (Linux), rode como administrador:</p>
      <p><code class="comando-de-atualizacao">${escaparHtml(comando)}</code></p>
      <p class="dica">O instalador atualiza o SSC e mantém os dados. Depois, recarregue esta página.</p>`,
    aoConfirmar: async () => {
      mostrarAviso(await copiarTexto(comando) ? 'Comando copiado.' : 'Não foi possível copiar: selecione o comando e copie.', 'ok');
    },
  });
}

/** @param {SituacaoDaAtualizacao & { instalacao: NonNullable<SituacaoDaAtualizacao['instalacao']> }} situacao @returns {void} */
function acompanhar(situacao) {
  const { etapa, erro, comando } = situacao.instalacao;
  if (etapa === 'baixando') {
    mostrarCortina('Baixando e conferindo a versão nova…');
    setTimeout(() => executarComTratamento(async () => acompanhar(await chamarApi('/admin/atualizacao'))), INTERVALO_MS);
    return;
  }
  if (etapa === 'instalando') {
    mostrarCortina('Instalando a versão nova. O SSC volta em cerca de 1 minuto; a TV e o totem voltam sozinhos.');
    void esperarAVersaoNova(situacao.atual);
    return;
  }
  mostrarCortina(null);
  if (etapa === 'pronta' && comando) mostrarComandoDoLinux(comando);
  if (etapa === 'erro') mostrarAviso(`Não foi possível atualizar: ${erro ?? 'motivo desconhecido'}`, 'erro');
}

/**
 * Termos que mudaram desde o último aceite: o texto inteiro, conferido pelo servidor com a assinatura da versão, e a
 * caixa de aceite (obrigatória). Termos iguais: só o aviso, com o link.
 * @param {TermosDaVersaoNova | null} termos @param {string} versaoDoSsc @returns {string}
 */
function blocoDosTermos(termos, versaoDoSsc) {
  if (termos?.precisaAceitar && termos.texto) {
    const antes = termos.aceitaAqui ? ` (nesta instalação foram aceitos os ${escaparHtml(termos.aceitaAqui)})` : '';
    return `<p>Os Termos de Licença de Uso mudaram na versão nova: versão ${escaparHtml(termos.versao ?? '')}${antes}. Leia e aceite para atualizar.</p>
      <div class="termos-da-versao" tabindex="0" role="document" aria-label="Termos de Licença de Uso ${escaparHtml(termos.versao ?? '')}">${markdownSimplesEmHtml(termos.texto)}</div>
      <label class="linha-check"><input type="checkbox" name="aceito_os_termos" required>
        Li e aceito os Termos de Licença de Uso, versão ${escaparHtml(termos.versao ?? '')}</label>`;
  }
  const endereco = `https://github.com/Ep3rii/SSC/blob/v${encodeURIComponent(versaoDoSsc)}/TERMOS-DE-LICENCA.md`;
  const iguais = termos?.versao ? ` (versão ${escaparHtml(termos.versao)}, a mesma já aceita)` : '';
  return `<p class="dica">Os dados são mantidos. A versão nova segue os <a href="${endereco}" target="_blank" rel="noopener noreferrer">Termos de Licença de Uso</a>${iguais}.</p>`;
}

/** @param {SituacaoDaAtualizacao | null | undefined} situacao @returns {Promise<void>} */
export async function pedirAtualizacao(situacao) {
  const disponivel = situacao?.disponivel;
  const rotulo = rotuloDoAtualizar(situacao);
  if (!disponivel || !rotulo) return;
  const linux = rotulo === 'Baixar no servidor';
  /** @type {TermosDaVersaoNova | null} */
  const termos = disponivel.termos ? await chamarApi('/admin/atualizacao/termos') : null;
  abrirJanela({
    titulo: `Atualizar para o SSC ${disponivel.versao}`,
    ok: rotulo,
    corpo: `<p>${linux
      ? 'O servidor baixa o instalador da versão nova e confere se é o publicado. Depois, é só rodar no servidor o comando que aparecer (no Linux, instalar exige administrador).'
      : 'O servidor baixa o instalador da versão nova, confere se é o publicado e instala. O SSC fica fora do ar por cerca de 1 minuto.'}</p>
      ${blocoDosTermos(termos, disponivel.versao)}
      <label>Confirme a sua senha de administrador <input name="senha" type="password" required autocomplete="current-password"></label>`,
    aoConfirmar: async ({ senha }) => {
      const termosAceitos = termos?.precisaAceitar ? termos.versao : undefined;
      acompanhar(await chamarApi('/admin/atualizacao/instalar', { metodo: 'POST', corpo: { senha, termos_aceitos: termosAceitos } }));
    },
  });
}
