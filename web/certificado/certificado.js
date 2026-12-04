// Página do certificado da clínica: impressão digital, abas por sistema e endereços HTTPS
const $ = (s) => document.querySelector(s);

const info = await fetch('/api/https').then((r) => r.json()).catch(() => ({}));
if (!info.ativo || !info.automatico) {
  $('#indisponivel').classList.remove('oculto');
} else {
  $('#conteudo').classList.remove('oculto');
  $('#impressao').textContent = info.impressao_digital;
  const base = `https://${location.hostname}:${info.porta}`;
  $('#enderecos').innerHTML = [['Painel', '/painel/'], ['TV de chamadas', '/tv/'], ['Totem', '/totem/']]
    .map(([nome, caminho]) => `<li><strong>${nome}:</strong> <a href="${base}${caminho}">${base}${caminho}</a></li>`).join('');
}

// sistema provável deste aparelho já selecionado
const ua = navigator.userAgent;
const inicial = /Android/i.test(ua) ? 'android' : /iPhone|iPad|Macintosh/i.test(ua) ? 'apple' : /Linux/i.test(ua) ? 'linux' : 'windows';
function mostrar(aba) {
  document.querySelectorAll('[role=tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.aba === aba)));
  document.querySelectorAll('[data-painel]').forEach((p) => p.classList.toggle('oculto', p.dataset.painel !== aba));
}
document.querySelectorAll('[role=tab]').forEach((b) => b.addEventListener('click', () => mostrar(b.dataset.aba)));
mostrar(inicial);
