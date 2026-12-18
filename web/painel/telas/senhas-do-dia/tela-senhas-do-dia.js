/** @import { Senha } from '../../tipos-do-painel' */
import { chamarApi } from '../../../shared/cliente-da-api.js';
import { escaparHtml } from '../../../shared/escapar-html.js';
import { horaDe } from '../../../shared/formatos-de-data.js';
import { hojeDasSenhas } from '../../nucleo/dia-das-senhas.js';
import { seloDeStatus } from '../../../shared/selo-de-status.js';
import { areaDeConteudo, campoDoEvento } from '../../nucleo/elementos-da-pagina.js';
import { estadoDoPainel } from '../../nucleo/estado-do-painel.js';
import { renderizar } from '../../nucleo/renderizacao.js';
import { estiloDaCorDoTipo, rotuloDoTipo, tipoDaSenha } from '../../nucleo/tipo-da-senha.js';

/** @type {Senha[]} */
let senhasCarregadas = [];

/** @param {string | null | undefined} texto @returns {string} para comparar sem acento nem maiúscula */
const semAcento = (texto) => String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** @param {Senha} senha @returns {string} */
function linhaDaSenha(senha) {
  const codigo = escaparHtml(senha.codigo);
  const nada = '<span class="dica">—</span>';
  const chamada = senha.chamada_em
    ? `${horaDe(senha.chamada_em)}${senha.vezes_chamada > 1 ? ` (${senha.vezes_chamada}x)` : ''} · ${escaparHtml(senha.local_nome || '')}${senha.chamada_por_nome ? `<div class="dica">${escaparHtml(senha.chamada_por_nome)}</div>` : ''}`
    : nada;
  const podeVoltar = estadoDoPainel.dataDasSenhas === hojeDasSenhas() && ['ausente', 'cancelada'].includes(senha.status);
  const voltar = podeVoltar ? `<button class="btn pequeno claro" data-acao="status" data-status="aguardando" data-id="${senha.id}" aria-label="Voltar ${codigo} à fila">Voltar à fila</button>` : '';
  return `
    <tr>
      <td class="codigo" data-rotulo="Senha"><span class="senha-com-tipo"><i class="ponto ${tipoDaSenha(senha)}"${estiloDaCorDoTipo(senha.tipo_cor)} title="${rotuloDoTipo(senha)}"></i>${codigo}</span></td>
      <td data-rotulo="Status">${seloDeStatus(senha.status)}</td>
      <td class="celula-fila" data-rotulo="Fila">${senha.fila === 'recepcao' ? 'Recepção' : 'Consultório'}<div class="dica">${rotuloDoTipo(senha)}</div></td>
      <td data-rotulo="Paciente">${senha.paciente ? escaparHtml(senha.paciente) : nada}${senha.consultorio_nome ? `<div class="dica">${escaparHtml(senha.consultorio_nome)}</div>` : ''}</td>
      <td data-rotulo="Emitida">${horaDe(senha.criada_em)}</td>
      <td data-rotulo="Chamada">${chamada}</td>
      <td class="celula-acoes"><div class="acoes">${voltar}</div></td>
    </tr>`;
}

/** A busca filtra no navegador, sem nova consulta ao servidor. @returns {void} */
function desenharLinhas() {
  const corpo = document.getElementById('corpo-senhas');
  if (!corpo) return;
  const termo = semAcento(estadoDoPainel.buscaDasSenhas).trim();
  const encontradas = senhasCarregadas.filter((senha) => !termo || semAcento(senha.codigo).includes(termo) || semAcento(senha.paciente).includes(termo));
  corpo.innerHTML = encontradas.map(linhaDaSenha).join('');
  document.getElementById('busca-vazia')?.classList.toggle('oculto', encontradas.length > 0);
}

/** @returns {string} */
function ferramentasDasSenhas() {
  const { filaFiltrada, buscaDasSenhas, dataDasSenhas } = estadoDoPainel;
  return `<div class="ferramentas">
        <input type="search" id="busca-senhas" class="campo-busca" placeholder="Senha ou paciente" aria-label="Buscar por senha ou nome do paciente" value="${escaparHtml(buscaDasSenhas)}">
        <select id="filtro-fila" aria-label="Fila">
          <option value="">Todas as filas</option>
          <option value="recepcao" ${filaFiltrada === 'recepcao' ? 'selected' : ''}>Recepção (totem)</option>
          <option value="consultorio" ${filaFiltrada === 'consultorio' ? 'selected' : ''}>Consultório</option>
        </select>
        <input type="date" id="data-senhas" value="${dataDasSenhas}" max="${hojeDasSenhas()}" aria-label="Data das senhas">
      </div>`;
}

/** @returns {void} */
function ligarFerramentas() {
  const area = areaDeConteudo();
  area.querySelector('#busca-senhas')?.addEventListener('input', (evento) => {
    estadoDoPainel.buscaDasSenhas = campoDoEvento(evento.target).value;
    desenharLinhas();
  });
  area.querySelector('#filtro-fila')?.addEventListener('change', (evento) => {
    estadoDoPainel.filaFiltrada = campoDoEvento(evento.target).value;
    renderizar();
  });
  area.querySelector('#data-senhas')?.addEventListener('change', (evento) => {
    estadoDoPainel.dataDasSenhas = campoDoEvento(evento.target).value || hojeDasSenhas();
    renderizar();
  });
}

/** @returns {Promise<void>} */
export async function desenharSenhasDoDia() {
  const fila = estadoDoPainel.filaFiltrada ? `&fila=${estadoDoPainel.filaFiltrada}` : '';
  /** @type {Senha[]} */
  const senhas = await chamarApi(`/senhas?data=${estadoDoPainel.dataDasSenhas}${fila}`);
  senhasCarregadas = senhas.sort((primeira, segunda) => segunda.id - primeira.id);
  const tabela = senhas.length ? `
      <div class="tabela-rolagem"><table class="tabela tabela-senhas em-cartoes">
        <colgroup><col class="c-senha"><col class="c-status"><col class="c-fila"><col><col class="c-emitida"><col class="c-chamada"><col class="c-acoes"></colgroup>
        <thead><tr><th>Senha</th><th>Status</th><th>Fila</th><th>Paciente</th><th>Emitida</th><th>Chamada</th><th><span class="sr-only">Ações</span></th></tr></thead>
        <tbody id="corpo-senhas"></tbody>
      </table></div>
      <p class="vazio-msg oculto" id="busca-vazia">Nenhuma senha corresponde à busca.</p>` : '<p class="vazio-msg">Nenhuma senha encontrada.</p>';
  areaDeConteudo().innerHTML = `
    <div class="cabecalho">
      <div>
        <h1>Senhas do dia</h1>
        <div class="subtitulo">Da mais recente para a mais antiga</div>
      </div>
      ${ferramentasDasSenhas()}
    </div>
    <div class="cartao">
      ${tabela}
    </div>`;
  desenharLinhas();
  ligarFerramentas();
}
