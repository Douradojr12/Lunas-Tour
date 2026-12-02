#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null; then
  echo "Falta instalar o Node.js. Vou abrir o site: baixe, instale e abra este arquivo de novo."
  open https://nodejs.org; read -p "Aperte ENTER para sair"; exit
fi
[ -d node_modules ] || { echo "Instalando o jogo, aguarde..."; npm install; }
read -p "Digite seu usuario do TikTok (sem o @) ou aperte ENTER para so testar: " USUARIO
if [ -z "$USUARIO" ]; then (sleep 2; open "http://localhost:8080/?demo") & else (sleep 2; open "http://localhost:8080") & fi
echo "Deixe esta janela ABERTA durante a live."
node server.mjs $USUARIO
