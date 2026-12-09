# Projeto-DF3D

Site da DF3D (Defher Impressão 3D): catálogo de pronta entrega com carrinho, e orçamento de peças sob medida e modelagem 3D pelo WhatsApp. Sem frete no site: entrega/retirada é combinada na conversa.

## Estrutura
- `index.html`, `privacidade.html`
- `assets/css/style.css`, `assets/js/` (`config.js`, `firebase-config.js`, `vitrine.js`, `main.js`), `assets/images/`

## Publicar
1. Crie um repositório público no GitHub e suba todo o conteúdo desta pasta.
2. Netlify > Add new site > Import from Git (sem comando de build, publish `.`). Não precisa de variáveis.

## Configurações pendentes
- [ ] `assets/js/config.js`: WhatsApp, Instagram, e-mail
- [ ] `index.html`: trocar `canonical` e `og:image` pelo domínio real
- [ ] Sistema de vendas: marcar produtos da impressão 3D para aparecerem no catálogo (`vitrine/impressao3d/produtos`)
- [ ] Regras do Firestore publicadas (`lojas/impressao3d/pedidosSite`)

Catálogo vazio mostra uma mensagem "em montagem" com link para orçamento.
