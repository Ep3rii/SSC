// Funções compartilhadas pelas três telas
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

// O login vale só enquanto o navegador (ou o app) estiver aberto: fechou, pede a senha de novo.
const CHAVE_TOKEN = 'ssc_token';
localStorage.removeItem(CHAVE_TOKEN); // versões antigas guardavam o login por 7 dias
export const token = {
  get: () => sessionStorage.getItem(CHAVE_TOKEN),
  set: (t) => sessionStorage.setItem(CHAVE_TOKEN, t),
  limpar: () => sessionStorage.removeItem(CHAVE_TOKEN),
};

// Painel: segundos sem teclado/mouse/toque, enviados ao servidor (atualizações automáticas não contam como uso)
export const uso = { segundosOcioso: () => 0, aoEnviar: () => {} };

export class ErroApi extends Error {
  constructor(status, message, codigo) { super(message); this.status = status; this.codigo = codigo; }
}

export async function api(caminho, { metodo = 'GET', corpo } = {}) {
  const headers = {};
  const t = token.get();
  if (t) {
    headers.Authorization = `Bearer ${t}`;
    headers['X-SSC-Ocioso'] = String(uso.segundosOcioso());
    uso.aoEnviar();
  }
  if (corpo !== undefined) headers['Content-Type'] = 'application/json';
  let resp;
  try {
    resp = await fetch(`/api${caminho}`, { method: metodo, headers, body: corpo !== undefined ? JSON.stringify(corpo) : undefined });
  } catch {
    throw new ErroApi(0, 'Sem conexão com o servidor.');
  }
  const dados = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new ErroApi(resp.status, dados.erro || `Erro ${resp.status}`, dados.codigo);
  return dados;
}

let timerAviso;
// acao (opcional): { rotulo, aoClicar } — mostra um botão no aviso (ex.: "Desfazer") e o mantém por mais tempo
export function avisar(msg, tipo = '', acao = null) {
  document.querySelector('.aviso')?.remove();
  clearTimeout(timerAviso);
  const el = document.createElement('div');
  el.className = `aviso ${tipo}`;
  el.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
  const texto = document.createElement('span');
  texto.textContent = msg;
  el.appendChild(texto);
  if (acao) {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'aviso-acao';
    botao.textContent = acao.rotulo;
    botao.addEventListener('click', () => { el.remove(); clearTimeout(timerAviso); acao.aoClicar(); });
    el.appendChild(botao);
  }
  document.body.appendChild(el);
  timerAviso = setTimeout(() => el.remove(), acao ? 8000 : 3500);
}

const pad = (n) => String(n).padStart(2, '0');
export const hojeISO = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hora = (dt) => (dt ? dt.slice(11, 16) : '');
export const dataBR = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');

export function minutosDesde(dt) {
  if (!dt) return 0;
  return Math.max(0, Math.round((Date.now() - new Date(dt.replace(' ', 'T')).getTime()) / 60000));
}

export const ROTULO_STATUS = {
  aguardando: 'Aguardando',
  chamada: 'Chamada',
  em_atendimento: 'Em atendimento',
  finalizada: 'Finalizada',
  ausente: 'Ausente',
  cancelada: 'Cancelada',
  agendado: 'Agendado',
  chegou: 'Chegou',
  atendido: 'Atendido',
  faltou: 'Faltou',
  cancelado: 'Cancelado',
};

export const selo = (status) => `<span class="selo ${esc(status)}">${esc(ROTULO_STATUS[status] || status)}</span>`;

// Relógio simples: atualiza o elemento a cada segundo
export function relogio(el, { comData = false } = {}) {
  const atualizar = () => {
    const d = new Date();
    const h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    el.innerHTML = comData
      ? `<strong>${h}</strong><span>${d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}</span>`
      : h;
  };
  atualizar();
  setInterval(atualizar, 1000);
}
