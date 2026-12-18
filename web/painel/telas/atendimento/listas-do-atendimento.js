/** @import { Agendamento, Senha } from '../../tipos-do-painel' */
import { escaparHtml } from '../../../shared/escapar-html.js';
import { horaDe, minutosDesde } from '../../../shared/formatos-de-data.js';
import { seloDeStatus } from '../../../shared/selo-de-status.js';
import { estiloDaCorDoTipo, rotuloDoTipo, tipoDaSenha } from '../../nucleo/tipo-da-senha.js';

/** @param {Senha} senha @param {number} posicao @returns {string} */
function itemDaFila(senha, posicao) {
  const codigo = escaparHtml(senha.codigo);
  return `
            <li class="${posicao === 0 ? 'proxima' : ''}">
              <i class="ponto ${tipoDaSenha(senha)}"${estiloDaCorDoTipo(senha.tipo_cor)}></i>
              <span class="f-codigo">${codigo}</span>
              <span class="f-tipo">${rotuloDoTipo(senha)}${senha.paciente ? `<small>${escaparHtml(senha.paciente)}</small>` : ''}</span>
              <span>${posicao === 0 ? '<span class="selo-proxima">Próxima</span>' : ''}</span>
              <span class="f-hora"><strong>${minutosDesde(senha.criada_em)} min</strong><small>chegou ${horaDe(senha.criada_em)}</small></span>
              <span class="f-acoes">
                <button class="btn pequeno claro" data-acao="chamar" data-id="${senha.id}" aria-label="Chamar ${codigo}">Chamar</button>
                <button class="btn pequeno link f-cancelar" data-acao="status" data-status="cancelada" data-id="${senha.id}" title="Cancelar senha" aria-label="Cancelar senha ${codigo}">✕</button>
              </span>
            </li>`;
}

/** @param {Senha[]} aguardando @param {number} paraOutrosConsultorios @returns {string} */
export function cartaoDaFila(aguardando, paraOutrosConsultorios) {
  const pessoas = `${aguardando.length} ${aguardando.length === 1 ? 'pessoa' : 'pessoas'}`;
  const outros = paraOutrosConsultorios ? ` · ${paraOutrosConsultorios} p/ outros consultórios` : '';
  const lista = aguardando.length ? `<ul class="lista-fila">${aguardando.map(itemDaFila).join('')}</ul>` : '<p class="vazio-msg">Ninguém aguardando no momento.</p>';
  return `<section class="cartao">
          <h2>Fila de espera <span class="contador">${pessoas}${outros}</span></h2>
          ${lista}
        </section>`;
}

/** No guichê, consulta ainda sem senha ganha o botão de check-in. @param {Agendamento} consulta @param {string} fila @returns {string} */
function linhaDoAgendado(consulta, fila) {
  const checkin = fila === 'recepcao' && consulta.status === 'agendado' && !consulta.senha_id;
  const situacao = checkin
    ? `<button class="btn pequeno claro" data-acao="checkin" data-id="${consulta.id}" aria-label="Check-in de ${escaparHtml(consulta.paciente)}">Check-in</button>`
    : seloDeStatus(consulta.status);
  return `
            <span class="a-hora">${escaparHtml(consulta.hora)}</span>
            <span class="a-nome">${escaparHtml(consulta.paciente)}</span>
            <span class="a-extra">${consulta.senha_codigo ? `Senha ${escaparHtml(consulta.senha_codigo)}` : escaparHtml(consulta.profissional_nome || '')}</span>
            <span class="a-status">${situacao}</span>`;
}

/** @param {Agendamento[]} agendados @param {string} fila @returns {string} */
export function cartaoDosAgendados(agendados, fila) {
  const consultas = `${agendados.length} ${agendados.length === 1 ? 'consulta' : 'consultas'}`;
  const lista = agendados.length
    ? `<div class="lista-agenda">${agendados.map((consulta) => linhaDoAgendado(consulta, fila)).join('')}</div>`
    : '<p class="vazio-msg">Nenhuma consulta pendente hoje.</p>';
  return `<section class="cartao">
          <h2>Agendados hoje <span class="contador">${consultas}</span></h2>
          ${lista}
        </section>`;
}
