# Ferramentas de empacotamento do SSC (usadas por "npm run empacotar"):
#   makensis      -> instalador .exe do Windows (NSIS)
#   rsvg-convert  -> ícones PNG (PWA) a partir dos SVG da marca
#   convert       -> ícone .ico do Windows
FROM debian:stable-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends nsis librsvg2-bin imagemagick \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /w
