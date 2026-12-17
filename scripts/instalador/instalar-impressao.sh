#!/usr/bin/env bash
# SSC Impressão do Totem - instalação no Linux (chamada pelo .run, como administrador).
# Instala em /opt/ssc-impressao e cria o serviço ssc-impressao (systemd), que acha o servidor do SSC na rede e
# imprime as senhas do totem pelo CUPS. Uso: --local <pasta extraída> para instalar; --desinstalar para remover.
set -euo pipefail

PREFIXO="/opt/ssc-impressao"
SERVICO="/etc/systemd/system/ssc-impressao.service"

mensagem() { printf '==> %s\n' "$*"; }
falhar() {
  printf 'Erro: %s\n' "$*" >&2
  exit 1
}

validar_ambiente() {
  [ "$(id -u)" -eq 0 ] || falhar "rode como administrador (sudo)."
  if [ ! -d /run/systemd/system ] || ! command -v systemctl >/dev/null 2>&1; then
    falhar "este computador não usa o systemd; o programa precisa dele para iniciar sozinho."
  fi
  if ! command -v lp >/dev/null 2>&1; then
    mensagem "Aviso: o CUPS não está instalado. Instale (ex.: sudo apt install cups) e cadastre a impressora antes de usar."
  fi
}

instalar_arquivos() {
  local pasta="$1" arquivo_do_node
  arquivo_do_node="$(find "$pasta" -maxdepth 1 -name 'node-v*-linux-*.tar.gz' -printf '%f\n' | head -n1)"
  [ -n "$arquivo_do_node" ] || falhar "o pacote não traz o Node.js."
  systemctl stop ssc-impressao 2>/dev/null || true
  rm -rf "$PREFIXO.novo"
  mkdir -p "$PREFIXO.novo/node"
  tar -xzf "$pasta/$arquivo_do_node" -C "$PREFIXO.novo/node" --strip-components=1
  cp -R "$pasta/programa" "$PREFIXO.novo/programa"
  rm -rf "$PREFIXO"
  mv "$PREFIXO.novo" "$PREFIXO"
  chown -R root:root "$PREFIXO"
  chmod -R go-w "$PREFIXO"
}

# DynamicUser: o programa roda sem ser root, num usuário criado pelo systemd; o id e o segredo ficam em /var/lib/ssc-impressao
criar_servico() {
  cat >"$SERVICO" <<SERVICO
[Unit]
Description=SSC - Impressão do Totem
After=network-online.target cups.service
Wants=network-online.target

[Service]
ExecStart=$PREFIXO/node/bin/node $PREFIXO/programa/principal.js
DynamicUser=yes
StateDirectory=ssc-impressao
Environment=SSC_IMPRESSAO_DADOS=/var/lib/ssc-impressao
Environment=NODE_ENV=production
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
SERVICO
  systemctl daemon-reload
  systemctl enable --now ssc-impressao >/dev/null 2>&1
}

desinstalar() {
  systemctl disable --now ssc-impressao 2>/dev/null || true
  rm -f "$SERVICO"
  systemctl daemon-reload
  rm -rf "$PREFIXO" /var/lib/ssc-impressao /var/lib/private/ssc-impressao
  mensagem "SSC Impressão do Totem removido."
}

principal() {
  validar_ambiente
  if [ "${1:-}" = "--desinstalar" ]; then
    desinstalar
    return
  fi
  if [ "${1:-}" != "--local" ] || [ -z "${2:-}" ]; then falhar "uso: $0 --local <pasta extraída> | --desinstalar"; fi
  mensagem "Instalando o SSC Impressão do Totem em $PREFIXO…"
  instalar_arquivos "$2"
  criar_servico
  mensagem "Pronto. No painel do SSC, em Configurações › Impressoras do totem › Computadores do totem, o computador"
  mensagem "\"$(hostname)\" aparece em alguns segundos: clique em Aprovar e escolha a impressora e o papel."
}

principal "$@"
