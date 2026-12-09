// Página "sem conexão" do app instalado: volta sozinha quando o servidor responde de novo.
// Fica em arquivo próprio (e não dentro do HTML) porque a CSP não permite scripts embutidos.
const VERIFICAR_A_CADA_MS = 5000;

/** @returns {void} */
const voltarATela = () => location.reload();

document.getElementById('tentar')?.addEventListener('click', voltarATela);
setInterval(() => {
  fetch('/api/config', { cache: 'no-store' }).then((resposta) => { if (resposta.ok) voltarATela(); }).catch(() => {});
}, VERIFICAR_A_CADA_MS);
