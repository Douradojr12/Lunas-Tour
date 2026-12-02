# D&D Black — loja de tênis e roupas

Loja virtual completa com painel de administração e importação de produtos do **Yupoo** e do **Discord**.
Feita em Node.js puro, **sem dependências**: não precisa rodar `npm install`.

```
dd-black/
├── server.js          ← servidor (loja + API + painel)
├── lib/               ← banco de dados, importadores Yupoo/Discord, downloads
├── public/            ← site (loja em index.html, painel em admin.html)
└── data/              ← criada sozinha: db.json (produtos, pedidos, config) + uploads/ (fotos)
```

## Testar só no navegador (sem instalar nada)

Funciona em qualquer computador, até no da empresa, usando o GitHub Codespaces (grátis para contas pessoais, até 60 horas por mês).

1. Entre na sua conta do GitHub e abra: https://codespaces.new/Douradojr12/Lunas-Tour?ref=claude/adoring-clarke-to5u56
2. Clique em **Create codespace** e espere de 1 a 3 minutos.
3. A loja abre sozinha numa nova aba. Se o navegador bloquear, clique na aba **Portas** (Ports), depois no globo 🌐 ao lado da porta 3000.
4. Para o painel, coloque `/admin` no fim do endereço. Senha: **ddblack123**
5. Vá em **Importar → Yupoo** e cole o link do fornecedor.

O codespace desliga sozinho depois de 30 minutos parado. Para voltar, acesse https://github.com/codespaces e abra o mesmo de novo: os produtos importados continuam lá.

## Testar no seu computador

1. Baixe o projeto: https://github.com/Douradojr12/Lunas-Tour/archive/refs/heads/claude/adoring-clarke-to5u56.zip e descompacte.
2. Instale o Node.js (versão LTS) em https://nodejs.org/pt, se ainda não tiver.
3. Abra a pasta `dd-black` e clique duas vezes em **INICIAR-WINDOWS.bat** (no Mac: `iniciar-mac.command`).
4. O painel abre sozinho no navegador e, no primeiro acesso, a senha já vem preenchida. Clique em **Entrar**.
5. Vá em **Importar → Yupoo**, cole o link do fornecedor e clique em **Buscar**.

### Testar online, sem computador ligado (Render, grátis)

1. Crie uma conta em https://render.com e conecte o seu GitHub.
2. **New → Blueprint** → escolha o repositório `Lunas-Tour` e a branch `claude/adoring-clarke-to5u56` → **Apply**.
3. Em alguns minutos o Render te dá um link `https://dd-black-xxxx.onrender.com`. O painel fica em `/admin`.
4. A senha do painel fica em **Environment → ADMIN_PASSWORD** no Render.

No plano grátis o site "dorme" depois de 15 min sem visitas, e os produtos importados se perdem quando ele reinicia. Serve para testar. Para vender de verdade, use um plano com disco (veja "Colocar no ar").

## Rodar no seu computador

1. Instale o Node.js 18 ou mais novo (https://nodejs.org).
2. Na pasta `dd-black`, rode:

```bash
npm start
```

3. Abra **http://localhost:3000** para ver a loja e **http://localhost:3000/admin** para o painel.
   A senha inicial do painel aparece no terminal (ex.: `ddblack1234`). Troque em **Configurações → Segurança**.

Para definir a senha você mesmo, inicie com a variável `ADMIN_PASSWORD`:

```bash
ADMIN_PASSWORD="minhaSenhaForte" npm start
```

## Primeiros passos no painel

1. **Configurações → Contato**: coloque o seu WhatsApp (só números, com 55 e DDD).
2. **Configurações → Pagamento**: cadastre a chave Pix (o site gera QR Code e copia e cola com o valor exato do pedido), defina o desconto no Pix, as parcelas do cartão e, se quiser, um link de pagamento (Mercado Pago, InfinitePay, PagSeguro…).
3. **Configurações → Entrega e prazos**: ajuste as modalidades, prazos, preços e o valor para frete grátis.
4. **Configurações → Precificação**: cotação do yuan/dólar, sua margem e o acréscimo fixo. É isso que calcula o preço automático na importação.
5. Apague ou oculte os produtos de exemplo em **Produtos** (selecione todos → Excluir).

## Importar do Yupoo

**Importar → Yupoo** e cole um link, que pode ser:

- da loja inteira: `https://fornecedor.x.yupoo.com/albums`
- de uma categoria: `https://fornecedor.x.yupoo.com/categories/123456`
- de um álbum: `https://fornecedor.x.yupoo.com/albums/987654?uid=1`

Escolha os álbuns, revise (nome, preço, tamanhos, fotos) e clique em **Publicar**.
O painel lê o preço que o fornecedor escreveu no título ou na descrição do álbum (`¥280`, `280￥`, `280元`, `💰280`, `P:280`, `价格：280`, `$40`, `R$ 299`), a marca (inclusive pelo modelo: Air Max → Nike, Samba → Adidas, 9060 → New Balance) e a categoria, e calcula seu preço de venda.
Na tela de revisão você muda a cotação, a margem e o acréscimo e recalcula tudo na hora. Para usar o preço do Yupoo só convertido para reais, coloque margem 0 e acréscimo 0.
Álbuns sem preço escrito (quando o preço só aparece dentro da foto) vêm em branco. Use o campo **Preço p/ os sem preço** para preencher todos de uma vez.
Você também pode colar vários links de álbuns de uma vez, um por linha.
As fotos são **baixadas para o seu servidor**, então continuam no ar mesmo se o fornecedor apagar o álbum.
Álbuns já importados são marcados e pulados para não duplicar.

## Importar do Discord

1. Acesse https://discord.com/developers/applications → **New Application**.
2. Menu **Bot** → **Reset Token** → copie o token. Ative **Message Content Intent**.
3. Menu **OAuth2 → URL Generator** → marque `bot` + permissões **View Channels** e **Read Message History** → abra o link e adicione o bot ao seu servidor.
4. No painel: **Configurações → Integrações** → cole o token e salve.
5. **Importar → Discord** → cole o link do canal (botão direito no canal → *Copiar link*).

Cada mensagem com fotos vira um produto. Texto e fotos que a mesma pessoa manda em sequência (em até 4 minutos) são juntados.
Em **canais de fórum**, cada post vira um produto (o título do post vira o nome).
Exemplo de mensagem que é lida perfeitamente:

```
Jordan 4 Black Cat
¥ 320
Size 39-45
[fotos]
```

## Como funciona a venda

- O cliente escolhe o produto e o tamanho, preenche os dados (o CEP completa o endereço) e escolhe entrega e pagamento.
- **Pix**: o site mostra o QR Code e o copia e cola com o valor, e o cliente envia o comprovante pelo WhatsApp com a mensagem do pedido já pronta.
- **Cartão**: abre o seu link de pagamento, ou você manda o link pelo WhatsApp.
- O pedido aparece em **Pedidos**. Lá você muda o status, coloca o código de rastreio e avisa o cliente no WhatsApp com mensagens prontas.
- O cliente acompanha o pedido no site (ícone do caminhão) usando o número do pedido + telefone.

## Colocar no ar (hospedagem)

O site precisa de um servidor Node.js **com disco persistente**, porque os produtos e as fotos ficam na pasta `data/`.

- **Railway / Render / Fly.io**: crie um serviço a partir deste repositório, defina a pasta raiz como `dd-black`, o comando de start como `npm start` e as variáveis `ADMIN_PASSWORD` e `DATA_DIR=/data`. Monte um **volume/disco** em `/data`, senão os produtos somem a cada deploy.
- **VPS** (Hostinger, Contabo, DigitalOcean…): `git clone`, `cd dd-black`, `ADMIN_PASSWORD=... DATA_DIR=/var/ddblack PORT=3000 node server.js` (use `pm2` para manter rodando) e um proxy com HTTPS (Caddy ou Nginx).
- Faça backup em **Configurações → Segurança e backup** de vez em quando.

## Modo demonstração

Se o `index.html` for aberto sem o servidor (por exemplo pelo GitHub Pages), a loja funciona em **modo demonstração**: os produtos de exemplo aparecem, dá para testar o carrinho, o checkout e o painel (qualquer senha), mas tudo fica salvo só no navegador e a importação fica desativada.

## Observação importante

Venda apenas produtos que você pode revender legalmente. A venda de réplicas de marcas registradas é crime no Brasil (Lei 9.279/96) e também viola as regras dos meios de pagamento e do Instagram, o que pode bloquear sua conta.
