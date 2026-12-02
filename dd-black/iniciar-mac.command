#!/bin/bash
# Clique duas vezes para iniciar a loja D&D Black no Mac.
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "O Node.js não está instalado. Baixe a versão LTS em https://nodejs.org/pt, instale e abra este arquivo de novo."
  open "https://nodejs.org/pt"
  read -r -p "Pressione Enter para fechar."
  exit 1
fi
echo "Iniciando a D&D Black..."
echo "Loja:   http://localhost:3000"
echo "Painel: http://localhost:3000/admin"
(sleep 2 && open "http://localhost:3000/admin") &
node server.js
