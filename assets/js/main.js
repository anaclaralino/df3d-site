/* DF3D — catálogo de pronta entrega, carrinho e orçamento por WhatsApp. */
(function () {
  'use strict';

  /* ---------- Constantes ---------- */
  const CHAVE_CARRINHO = 'df3d_carrinho';
    const CHAVE_COOKIES = 'df3d_cookies';
  const MAX_QTD = 99;
  const TODAS = 'Todas';
  const CONFIG_PADRAO = { whatsapp: '', instagram: '', email: '', descontoPix: 0, parcelas: 3, aviso: { ativo: false, texto: '' } };

  const estado = { produtos: [], categoria: TODAS, busca: '', carrinho: [], config: Object.assign({}, CONFIG_PADRAO, window.DF3D_CONFIG || {}) };

  /* ---------- Utilitários ---------- */
  const $ = (id) => document.getElementById(id);
  const formatarPreco = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const escaparHtml = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const urlSegura = (u) => (/^(https:\/\/|data:image\/)/i.test(u || '') ? u : '');

  function lerJson(chave, padrao) {
    try { const b = localStorage.getItem(chave); return b ? JSON.parse(b) : padrao; } catch (e) { return padrao; }
  }
  function gravar(chave, valor) {
    try { localStorage.setItem(chave, typeof valor === 'string' ? valor : JSON.stringify(valor)); } catch (e) { /* sem armazenamento */ }
  }
  function mostrarToast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('visivel');
    clearTimeout(mostrarToast.id);
    mostrarToast.id = setTimeout(() => t.classList.remove('visivel'), 2400);
  }
  function linkWhatsapp(mensagem) {
    return 'https://wa.me/' + String(estado.config.whatsapp).replace(/\D/g, '') + '?text=' + encodeURIComponent(mensagem);
  }
  function gerarCodigo() {
    return 'DF3D-' + Date.now().toString(36).toUpperCase().slice(-5) + Math.random().toString(36).toUpperCase().slice(2, 4);
  }

  /* ---------- Catálogo ---------- */
  const CHAVE_FAVORITOS = 'df3d_favoritos';
  const filtros = { setor: '', cats: new Set(), opcoes: new Set(), min: 0, max: 0, favoritos: false };
  const ehAirsoft = (p) => /airsoft/i.test(p.categoria + ' ' + p.nome);
  const contar = (lista, extrair) => lista.reduce((mapa, p) => { [].concat(extrair(p)).filter(Boolean).forEach((v) => mapa.set(v, (mapa.get(v) || 0) + 1)); return mapa; }, new Map());
  const opcoesDe = (p) => [...new Set(p.variacoes.map((v) => v.rotulo).filter(Boolean))];
  const favoritos = () => new Set(lerJson(CHAVE_FAVORITOS, []));

  function htmlGrupoFiltro(titulo, nome, mapa, ativos) {
    if (!mapa.size) return '';
    return '<fieldset class="filtro-grupo"><legend>' + titulo + '</legend>' + [...mapa.entries()].sort((x, y) => String(x[0]).localeCompare(String(y[0]))).map(([valor, qtd]) =>
      '<label class="filtro-opcao"><input type="checkbox" data-filtro="' + nome + '" value="' + escaparHtml(valor) + '"' + (ativos.has(valor) ? ' checked' : '') + '>' +
      '<span>' + escaparHtml(valor) + '</span><small>' + qtd + '</small></label>').join('') + '</fieldset>';
  }
  function renderizarFiltros() {
    $('filtros-loja').innerHTML =
      htmlGrupoFiltro('Categoria', 'cats', contar(estado.produtos, (p) => p.categoria), filtros.cats) +
      htmlGrupoFiltro('Cor / opção', 'opcoes', contar(estado.produtos, opcoesDe), filtros.opcoes) +
      '<fieldset class="filtro-grupo"><legend>Favoritos</legend><label class="filtro-opcao"><input type="checkbox" data-filtro="favoritos"' + (filtros.favoritos ? ' checked' : '') + '><span>Só favoritos</span></label></fieldset>';
  }
  function filtrarCatalogo() {
    const termo = estado.busca.trim().toLowerCase();
    const fav = favoritos();
    return estado.produtos.filter((p) =>
      (!filtros.setor || ehAirsoft(p) === (filtros.setor === 'airsoft')) &&
      (!filtros.cats.size || filtros.cats.has(p.categoria)) &&
      (!filtros.opcoes.size || opcoesDe(p).some((o) => filtros.opcoes.has(o))) &&
      (!filtros.min || p.preco >= filtros.min) && (!filtros.max || p.preco <= filtros.max) &&
      (!filtros.favoritos || fav.has(p.id)) &&
      (!termo || (p.nome + ' ' + p.categoria).toLowerCase().includes(termo)));
  }
  function ordenarCatalogo(lista) {
    const ordem = $('ordem-catalogo').value;
    const copia = lista.slice();
    if (ordem === 'menor') copia.sort((x, y) => x.preco - y.preco);
    else if (ordem === 'maior') copia.sort((x, y) => y.preco - x.preco);
    else if (ordem === 'nome') copia.sort((x, y) => x.nome.localeCompare(y.nome));
    return copia;
  }
  function htmlPrecos(p) {
    const parcelas = Math.max(0, parseInt(estado.config.parcelas, 10) || 0);
    const desconto = Number(estado.config.descontoPix) || 0;
    const linhas = [];
    if (parcelas > 1 && p.preco > 0) linhas.push(parcelas + 'x de ' + formatarPreco(p.preco / parcelas));
    if (desconto > 0) linhas.push('<b class="produto__pix">' + formatarPreco(p.preco * (1 - desconto / 100)) + '</b> no Pix');
    return '<div class="produto__precos"><span class="produto__preco">' + formatarPreco(p.preco) + '</span>' +
      (p.precoAntigo > p.preco ? '<span class="produto__antigo">' + formatarPreco(p.precoAntigo) + '</span>' : '') + '</div>' +
      (linhas.length ? '<p class="produto__parcelas">' + linhas.join(' ou ') + '</p>' : '');
  }
  function cartaoProduto(p, indice, fav) {
    const img = urlSegura(p.imagem);
    const selo = p.esgotado ? 'Esgotado' : (p.novo ? 'Novo' : '');
    const opcoes = p.variacoes.length > 1
      ? '<div class="produto__opcoes" role="group" aria-label="Opção">' + p.variacoes.map((v, i) =>
          '<button type="button" class="opcao' + (i === 0 ? ' ativa' : '') + '" data-opcao="' + i + '">' + escaparHtml(v.rotulo || 'Padrão') + '</button>').join('') + '</div>' : '<div class="produto__opcoes produto__opcoes--vazia"></div>';
    return '<article class="produto' + (p.esgotado ? ' produto--esgotado' : '') + (estado.renderizado ? ' reveal visivel' : ' reveal') + '" data-id="' + escaparHtml(p.id) + '">' +
      '<div class="produto__imagem">' + (img ? '<img src="' + escaparHtml(img) + '" alt="' + escaparHtml(p.nome) + '" loading="lazy">' : '<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/></svg>') +
      '<span class="produto__numero">Nº ' + String(indice + 1).padStart(2, '0') + '</span>' +
      (selo ? '<span class="produto__selo">' + selo + '</span>' : '') +
      '<button type="button" class="produto__fav' + (fav ? ' ativo' : '') + '" data-fav="' + escaparHtml(p.id) + '" aria-label="Favoritar" aria-pressed="' + fav + '">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="' + (fav ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s-7-4.6-9.3-9A5.3 5.3 0 0 1 12 6.200 5.300 5.300 0 0 1 21.300 12C19 16.400 12 21 12 21z"/></svg></button></div>' +
      '<div class="produto__corpo">' + (p.categoria ? '<span class="produto__categoria">' + escaparHtml(p.categoria) + '</span>' : '') +
      '<h3 class="produto__nome">' + escaparHtml(p.nome) + '</h3>' + opcoes + htmlPrecos(p) +
      '<button class="botao botao--primario produto__comprar" data-comprar="' + escaparHtml(p.id) + '"' + (p.esgotado ? ' disabled' : '') + '>' +
      (p.esgotado ? 'Indisponível' : 'Adicionar ao carrinho') + '</button></div></article>';
  }
  function renderizarLoja() {
    const lista = ordenarCatalogo(filtrarCatalogo());
    const fav = favoritos();
    $('abrir-carrinho').hidden = false;
    $('painel-filtros').hidden = estado.produtos.length === 0;
    document.querySelector('.catalogo__ordem').hidden = estado.produtos.length === 0;
    const nAir = estado.produtos.filter(ehAirsoft).length;
    $('qtd-todos').textContent = estado.produtos.length; $('qtd-airsoft').textContent = nAir; $('qtd-outros').textContent = estado.produtos.length - nAir;
    $('setores').hidden = estado.produtos.length === 0;
    document.querySelectorAll('.setor').forEach((b) => b.classList.toggle('ativo', b.dataset.setor === filtros.setor));
    $('contagem-catalogo').textContent = estado.produtos.length ? lista.length + (lista.length === 1 ? ' peça' : ' peças') : '';
    $('grade-loja').innerHTML = lista.map((p, i) => cartaoProduto(p, i, fav.has(p.id))).join('');
    const destaques = estado.produtos.slice().sort((x, y) => Number(y.destaque) - Number(x.destaque) || Number(y.novo) - Number(x.novo)).slice(0, 4);
    $('grade-destaques').innerHTML = destaques.map((p, i) => cartaoProduto(p, i, fav.has(p.id))).join('');
    $('destaques-vazio').hidden = estado.produtos.length > 0;
    document.querySelector('.destaques__acao').hidden = estado.produtos.length === 0;
    const vazio = $('catalogo-vazio');
    vazio.hidden = lista.length > 0;
    vazio.innerHTML = estado.produtos.length ? 'Nenhuma peça encontrada com esses filtros.' : 'Nosso catálogo está sendo montado. Enquanto isso, <a href="#orcamento">peça um orçamento</a> ou chame no WhatsApp.';
    estado.renderizado = estado.produtos.length > 0;
    montarSubmenu();
    observarReveal();
  }
  function atualizarCatalogo() { renderizarFiltros(); renderizarLoja(); }
  function alternarFavorito(id) {
    const fav = favoritos();
    if (fav.has(id)) fav.delete(id); else fav.add(id);
    gravar(CHAVE_FAVORITOS, [...fav]);
    renderizarLoja();
  }
  /* ---------- Submenu do catálogo (categorias com contagem) ---------- */
  function montarSubmenu() {
    const cats = [...contar(estado.produtos, (p) => p.categoria).entries()].sort((x, y) => String(x[0]).localeCompare(String(y[0])));
    $('submenu-cats').innerHTML = cats.length
      ? cats.map(([nome, qtd]) => '<button type="button" class="submenu__cat" data-cat="' + escaparHtml(nome) + '"><b>' + escaparHtml(nome) + '</b><small>' + qtd + (qtd === 1 ? ' peça' : ' peças') + '</small></button>').join('')
      : '<p class="submenu__vazio">Catálogo em montagem.</p>';
  }
  function fecharSubmenu() {
    $('menu-catalogo').classList.remove('aberto');
    $('gatilho-catalogo').setAttribute('aria-expanded', 'false');
  }
  function irParaCategoria(cat) {
    filtros.setor = ''; filtros.cats.clear(); filtros.opcoes.clear(); filtros.favoritos = false;
    if (cat) filtros.cats.add(cat);
    atualizarCatalogo();
    fecharSubmenu();
    const menu = $('menu'); menu.classList.remove('aberto'); $('botao-menu').setAttribute('aria-expanded', 'false');
    if (location.hash === '#catalogo') window.scrollTo(0, 0); else location.hash = '#catalogo';
  }
  function iniciarSubmenu() {
    const grupo = $('menu-catalogo'); const gatilho = $('gatilho-catalogo');
    gatilho.addEventListener('click', () => {
      const aberto = grupo.classList.toggle('aberto');
      gatilho.setAttribute('aria-expanded', String(aberto));
    });
    grupo.addEventListener('click', (e) => {
      const alvo = e.target.closest('[data-cat]');
      if (alvo) irParaCategoria(alvo.dataset.cat);
    });
    document.addEventListener('click', (e) => { if (!grupo.contains(e.target)) fecharSubmenu(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharSubmenu(); });
  }
  let noCatalogo = false;
  function aplicarVista() {
    const catalogo = location.hash === '#catalogo';
    document.body.classList.toggle('ver-catalogo', catalogo);
    if (catalogo) window.scrollTo(0, 0);
    else if (noCatalogo) { const alvo = document.getElementById(location.hash.slice(1)); if (alvo) alvo.scrollIntoView(); else window.scrollTo(0, 0); }
    noCatalogo = catalogo;
  }
  function iniciarCatalogo() {
    window.addEventListener('hashchange', aplicarVista);
    aplicarVista();
    $('painel-filtros').addEventListener('change', (e) => {
      const nome = e.target.dataset.filtro;
      if (!nome) return;
      if (nome === 'favoritos') filtros.favoritos = e.target.checked;
      else if (e.target.checked) filtros[nome].add(e.target.value); else filtros[nome].delete(e.target.value);
      renderizarLoja();
    });
    const preco = () => { filtros.min = Number($('preco-min').value) || 0; filtros.max = Number($('preco-max').value) || 0; renderizarLoja(); };
    $('preco-min').addEventListener('input', preco);
    $('preco-max').addEventListener('input', preco);
    $('ordem-catalogo').addEventListener('change', renderizarLoja);
    $('setores').addEventListener('click', (e) => {
      const b = e.target.closest('.setor');
      if (!b) return;
      filtros.setor = b.dataset.setor;
      renderizarLoja();
    });
    $('limpar-filtros').addEventListener('click', () => {
      filtros.setor = ''; filtros.cats.clear(); filtros.opcoes.clear(); filtros.min = filtros.max = 0; filtros.favoritos = false; estado.busca = '';
      $('preco-min').value = ''; $('preco-max').value = ''; $('busca-catalogo').value = '';
      atualizarCatalogo();
    });
  }

  /* ---------- Carrinho ---------- */
  const totalCarrinho = () => estado.carrinho.reduce((s, i) => s + i.preco * i.qtd, 0);
  const quantidadeTotal = () => estado.carrinho.reduce((s, i) => s + i.qtd, 0);
    const salvarCarrinho = () => gravar(CHAVE_CARRINHO, estado.carrinho);

  function adicionarAoCarrinho(id, botao) {
    const produto = estado.produtos.find((p) => p.id === id);
    if (!produto || produto.esgotado) return;
    const ativa = botao.closest('.produto').querySelector('.opcao.ativa');
    const variacao = produto.variacoes[ativa ? Number(ativa.dataset.opcao) : 0];
    const existente = estado.carrinho.find((i) => i.id === id && i.variacao === variacao.chave);
    const atual = existente ? existente.qtd : 0;
    if (atual >= Math.min(variacao.maximo, MAX_QTD)) { mostrarToast('Quantidade máxima disponível'); return; }
    if (existente) existente.qtd += 1;
    else estado.carrinho.push({ id, produtoId: id, nome: produto.nome, preco: produto.preco, imagem: urlSegura(produto.imagem), variacao: variacao.chave, rotulo: variacao.rotulo, maximo: variacao.maximo, qtd: 1 });
    salvarCarrinho();
    renderizarCarrinho();
    mostrarToast('Adicionado ao carrinho');
  }
  function alterarQuantidade(indice, delta) {
    const item = estado.carrinho[indice];
    if (!item) return;
    item.qtd = Math.min(item.qtd + delta, Math.min(item.maximo, MAX_QTD));
    if (item.qtd <= 0) estado.carrinho.splice(indice, 1);
    salvarCarrinho();
    renderizarCarrinho();
  }
  function renderizarCarrinho() {
    $('contador-carrinho').textContent = quantidadeTotal();
    $('lista-carrinho').innerHTML = estado.carrinho.length ? estado.carrinho.map((item, i) =>
      '<div class="item">' + (item.imagem ? '<img class="item__img" src="' + escaparHtml(item.imagem) + '" alt="">' : '<span class="item__img"></span>') +
      '<div><p class="item__nome">' + escaparHtml(item.nome) + '</p>' + (item.rotulo ? '<p class="item__sub">' + escaparHtml(item.rotulo) + '</p>' : '') +
      '<div class="item__qtd"><button data-menos="' + i + '" aria-label="Diminuir">−</button><span>' + item.qtd + '</span><button data-mais="' + i + '" aria-label="Aumentar">+</button></div></div>' +
      '<div><p class="item__preco">' + formatarPreco(item.preco * item.qtd) + '</p><button class="item__remover" data-remover="' + i + '">Remover</button></div></div>').join('')
      : '<p class="carrinho__vazio">Seu carrinho está vazio.</p>';
    $('finalizar-whatsapp').disabled = quantidadeTotal() === 0;
    renderizarTotais();
  }

  function renderizarTotais() {
    $('subtotal-carrinho').textContent = formatarPreco(totalCarrinho());
    $('total-carrinho').textContent = formatarPreco(totalCarrinho());
  }

  /* ---------- Finalizar pelo WhatsApp ---------- */
  function mensagemPedido(codigo, nome) {
    const linhas = estado.carrinho.map((i) => '• ' + i.qtd + 'x ' + i.nome + (i.rotulo ? ' (' + i.rotulo + ')' : '') + ' — ' + formatarPreco(i.preco * i.qtd));
    const desconto = Number(estado.config.descontoPix) || 0;
    return ['Olá! Quero fazer um pedido na DF3D 🖨️', 'Pedido ' + codigo + (nome ? ' — ' + nome : ''), '', ...linhas, '',
      'Total: ' + formatarPreco(totalCarrinho()) + (desconto ? ' (' + desconto + '% de desconto no Pix)' : ''),
      'Entrega/retirada: a combinar'].join('\n');
  }
  async function finalizarPeloWhatsapp() {
    if (!estado.carrinho.length) return;
    if (!String(estado.config.whatsapp).replace(/\D/g, '')) { mostrarToast('WhatsApp ainda não configurado'); return; }
    const codigo = gerarCodigo();
    const nome = $('nome-carrinho').value.trim().slice(0, 80);
    const janela = window.open('', '_blank');
    try {
      if (window.Vitrine) await window.Vitrine.enviarPedido({ codigo, itens: estado.carrinho, cliente: nome, regiao: '' });
    } catch (e) { /* o pedido segue pelo WhatsApp mesmo se o registro falhar */ }
    const url = linkWhatsapp(mensagemPedido(codigo, nome));
    if (janela) janela.location.href = url; else window.location.href = url;
    estado.carrinho = []; salvarCarrinho();
    renderizarCarrinho();
    fecharCarrinho();
  }

  /* ---------- Orçamento ---------- */
  function enviarOrcamento(e) {
    e.preventDefault();
    const f = e.target;
    const erro = $('erro-orcamento');
    const v = (n) => f.elements[n].value.trim();
    erro.hidden = true;
    if (!v('nome') || !v('tipo') || !v('descricao')) { erro.textContent = 'Preencha nome, tipo de peça e a descrição.'; erro.hidden = false; return; }
    if (!f.elements.lgpd.checked) { erro.textContent = 'Marque a concordância com a Política de Privacidade.'; erro.hidden = false; return; }
    if (!String(estado.config.whatsapp).replace(/\D/g, '')) { erro.textContent = 'WhatsApp ainda não configurado.'; erro.hidden = false; return; }
    const msg = ['Olá! Quero um orçamento de peça 3D (DF3D) 🖨️', 'Código: ' + gerarCodigo(), '',
      'Nome: ' + v('nome'), 'Tipo: ' + v('tipo'), v('replica') ? 'Réplica: ' + v('replica') : null, 'Possíveis danos: ' + v('danos'),
      'Cor: ' + (v('cor') || 'a definir'), 'Quantidade: ' + (v('quantidade') || 1), 'Medidas: ' + (v('medidas') || 'a definir'),
      '', 'Descrição: ' + v('descricao'), v('link') ? 'Referência: ' + v('link') : null].filter((l) => l !== null).join('\n');
    window.open(linkWhatsapp(msg), '_blank', 'noopener');
    f.reset();
  }

  /* ---------- Modal do carrinho ---------- */
  function abrirCarrinho() {
    $('carrinho').classList.add('aberto'); $('carrinho').setAttribute('aria-hidden', 'false'); $('sobreposicao').classList.add('ativa');
    document.body.style.overflow = 'hidden';
  }
  function fecharCarrinho() {
    $('carrinho').classList.remove('aberto'); $('carrinho').setAttribute('aria-hidden', 'true'); $('sobreposicao').classList.remove('ativa');
    document.body.style.overflow = '';
  }

  /* ---------- Interface ---------- */
  function iniciarEventos() {
    $('abrir-carrinho').addEventListener('click', abrirCarrinho);
    $('sobreposicao').addEventListener('click', fecharCarrinho);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharCarrinho(); });
    $('carrinho').addEventListener('click', (e) => {
      const alvo = e.target.closest('button');
      if (!alvo) return;
      if (alvo.hasAttribute('data-fechar')) fecharCarrinho();
      else if (alvo.dataset.menos !== undefined) alterarQuantidade(Number(alvo.dataset.menos), -1);
      else if (alvo.dataset.mais !== undefined) alterarQuantidade(Number(alvo.dataset.mais), 1);
      else if (alvo.dataset.remover !== undefined) alterarQuantidade(Number(alvo.dataset.remover), -MAX_QTD);
    });
    $('limpar-carrinho').addEventListener('click', () => { estado.carrinho = []; salvarCarrinho(); renderizarCarrinho(); });
    $('finalizar-whatsapp').addEventListener('click', finalizarPeloWhatsapp);
    const aoClicarGrade = (e) => {
      const op = e.target.closest('.opcao');
      if (op) { op.parentElement.querySelectorAll('.opcao').forEach((o) => o.classList.toggle('ativa', o === op)); return; }
      const fav = e.target.closest('[data-fav]');
      if (fav) { alternarFavorito(fav.dataset.fav); return; }
      const b = e.target.closest('[data-comprar]');
      if (b) adicionarAoCarrinho(b.dataset.comprar, b);
    };
    $('grade-loja').addEventListener('click', aoClicarGrade);
    $('grade-destaques').addEventListener('click', aoClicarGrade);
    iniciarCatalogo();
    iniciarSubmenu();
    $('busca-catalogo').addEventListener('input', (e) => { estado.busca = e.target.value; renderizarLoja(); });
    $('form-orcamento').addEventListener('submit', enviarOrcamento);
    $('form-orcamento').elements.tipo.addEventListener('change', (e) => {
      const airsoft = /airsoft/i.test(e.target.value);
      $('campo-replica').hidden = !airsoft;
      if (!airsoft) $('form-orcamento').elements.replica.value = '';
    });
    const menu = $('menu'); const botao = $('botao-menu');
    botao.addEventListener('click', () => {
      const aberto = menu.classList.toggle('aberto');
      botao.setAttribute('aria-expanded', String(aberto));
    });
    menu.addEventListener('click', (e) => {
      if (e.target.closest('a')) { menu.classList.remove('aberto'); botao.setAttribute('aria-expanded', 'false'); }
    });
  }

  function observarReveal() {
    const itens = document.querySelectorAll('.reveal:not(.visivel)');
    if (!('IntersectionObserver' in window)) { itens.forEach((el) => el.classList.add('visivel')); return; }
    const obs = new IntersectionObserver((entradas) => entradas.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add('visivel'); obs.unobserve(en.target); }
    }), { threshold: 0.12 });
    itens.forEach((el) => obs.observe(el));
  }

  function iniciarCookies() {
    const banner = $('banner-cookies');
    if (lerJson(CHAVE_COOKIES, null)) return;
    banner.hidden = false;
    const decidir = (valor) => { gravar(CHAVE_COOKIES, valor); banner.hidden = true; };
    $('aceitar-cookies').addEventListener('click', () => decidir('aceito'));
    $('recusar-cookies').addEventListener('click', () => decidir('recusado'));
  }

  /** Formato do quadro das fotos (escolhido no sistema). Valor desconhecido ou "auto" mantém o visual de fábrica. */
  function aplicarProporcaoFotos(proporcao) {
    const raiz = document.documentElement;
    const valido = /^\d{1,2}:\d{1,2}$/.test(String(proporcao || ''));
    if (!valido) { raiz.removeAttribute('data-foto-proporcao'); raiz.style.removeProperty('--foto-proporcao'); return; }
    raiz.style.setProperty('--foto-proporcao', String(proporcao).replace(':', ' / '));
    raiz.setAttribute('data-foto-proporcao', proporcao);
  }

  function aplicarConfig() {
    const c = estado.config;
    aplicarProporcaoFotos(c.fotoProporcao);
    const numero = String(c.whatsapp).replace(/\D/g, '');
    const wa = numero ? 'https://wa.me/' + numero + '?text=' + encodeURIComponent('Olá! Vim pelo site da DF3D.') : '#';
    $('whatsapp-flutuante').href = wa;
    document.querySelectorAll('[data-whatsapp]').forEach((a) => { a.href = wa; a.target = '_blank'; a.rel = 'noopener noreferrer'; });
    $('link-whatsapp-rodape').href = wa;
    const painelOk = /^https?:\/\//.test(String(c.painel || ''));
    document.querySelectorAll('[data-painel]').forEach((a) => { if (painelOk) a.href = c.painel; else a.hidden = true; });
    if (c.instagram && /^https:\/\//.test(c.instagram)) { $('link-instagram').href = c.instagram; document.querySelector('[data-so-instagram]').hidden = false; }
    if (c.email) { $('link-email').href = 'mailto:' + c.email; document.querySelector('[data-so-email]').hidden = false; }
    const aviso = $('aviso-topo');
    if (c.aviso && c.aviso.ativo && c.aviso.texto) { aviso.textContent = String(c.aviso.texto).slice(0, 160); aviso.hidden = false; } else aviso.hidden = true;
  }

  /* ---------- Conteúdo editável pelo sistema (textos, materiais, cores, perguntas, fotos) ---------- */
  const PADRAO_HEX = /^#[0-9a-f]{6}$/i;
  const PADRAO_FOTO = /^data:image\/(jpeg|png|webp);base64,/;
  const texto = (v, max) => String(v == null ? '' : v).slice(0, max);

  function negritoSeguro(elemento, frase) {
    elemento.textContent = '';
    texto(frase, 240).split('**').forEach((parte, i) => {
      if (!parte) return;
      if (i % 2) { const negrito = document.createElement('b'); negrito.textContent = parte; elemento.appendChild(negrito); } else elemento.appendChild(document.createTextNode(parte));
    });
  }

  function aplicarInicio(t) {
    const selo = document.querySelector('.selo-topo');
    if (t.heroSelo && selo) { const bolinha = selo.querySelector('i'); selo.textContent = ' ' + texto(t.heroSelo, 60); selo.prepend(bolinha); }
    const titulo = document.querySelector('.hero__titulo');
    if (titulo && t.heroLinha1) titulo.querySelector('span').textContent = texto(t.heroLinha1, 30);
    if (titulo && t.heroLinha2) titulo.querySelector('em').textContent = texto(t.heroLinha2, 30);
    if (t.heroSubtitulo) negritoSeguro(document.querySelector('.hero__subtitulo'), t.heroSubtitulo);
  }

  function aplicarMateriais(lista, fotos) {
    document.querySelectorAll('.filamento').forEach((cartao, i) => {
      const m = (lista || []).find((x) => x && x.slug === cartao.dataset.material) || {};
      const campo = (sel, v, max) => { const el = cartao.querySelector(sel); if (el && v) el.textContent = texto(v, max); };
      campo('h3', m.nome, 20); campo('.material__tag', m.tag, 20);
      campo('.filamento__corpo > p:not(.filamento__linha)', m.texto, 140);
      const bom = cartao.querySelector('.filamento__linha--bom'); const evite = cartao.querySelector('.filamento__linha--evite');
      [[bom, m.bom], [evite, m.evite]].forEach(([el, v]) => { if (el && v) el.lastChild.textContent = ' ' + texto(v, 120); });
      const foto = fotos && fotos[cartao.dataset.material];
      if (foto && PADRAO_FOTO.test(foto)) {
        const caixa = cartao.querySelector('.carretel');
        let img = caixa.querySelector('img');
        if (!img) { img = document.createElement('img'); img.width = 140; img.height = 140; caixa.appendChild(img); }
        img.src = foto; img.alt = 'Peça impressa em ' + texto(m.nome || cartao.dataset.material, 20);
        caixa.classList.add('carretel--foto');
      }
    });
  }

  function aplicarCores(t) {
    const caixa = document.querySelector('.cores-materiais');
    if (!caixa || !Array.isArray(t.cores) || !t.cores.length) return;
    caixa.querySelectorAll('i').forEach((i) => i.remove());
    const nota = caixa.querySelector('small');
    t.cores.slice(0, 8).filter((c) => c && PADRAO_HEX.test(c.hex)).forEach((c) => {
      const i = document.createElement('i'); i.style.setProperty('--c', c.hex); i.title = texto(c.nome, 20); caixa.insertBefore(i, nota);
    });
    if (t.coresNota) nota.textContent = texto(t.coresNota, 100);
  }

  function aplicarFaq(lista) {
    const faq = document.querySelector('.faq');
    const itens = (Array.isArray(lista) ? lista : []).filter((x) => x && x.p && x.r).slice(0, 12);
    if (!faq || !itens.length) return;
    faq.textContent = '';
    const metade = Math.ceil(itens.length / 2);
    [itens.slice(0, metade), itens.slice(metade)].filter((c) => c.length).forEach((coluna) => {
      const div = document.createElement('div'); div.className = 'faq__col';
      coluna.forEach((x) => {
        const d = document.createElement('details'); d.className = 'faq__item';
        const s = document.createElement('summary'); s.textContent = texto(x.p, 120);
        const p = document.createElement('p'); p.textContent = texto(x.r, 400);
        d.append(s, p); div.appendChild(d);
      });
      faq.appendChild(div);
    });
  }

  async function carregarConteudo() {
    if (!window.Vitrine || !window.Vitrine.lerTextosSite) return;
    try {
      const [t, fotos] = await Promise.all([window.Vitrine.lerTextosSite().catch(() => ({})), window.Vitrine.lerFotosSite().catch(() => ({}))]);
      aplicarInicio(t); aplicarMateriais(t.materiais, fotos); aplicarCores(t); aplicarFaq(t.faq);
    } catch (e) { /* mantém os textos que já estão na página */ }
  }

  async function carregarVitrine() {
    if (!window.Vitrine) return;
    try {
      const [config, produtos] = await Promise.all([window.Vitrine.lerConfigSite().catch(() => ({})), window.Vitrine.listarVitrine()]);
      const permitidas = ['whatsapp', 'instagram', 'email', 'descontoPix', 'parcelas', 'aviso', 'fotoProporcao'];
      permitidas.forEach((k) => { if (config && config[k] !== undefined && config[k] !== '') estado.config[k] = config[k]; });
      estado.produtos = produtos;
    } catch (e) { estado.produtos = []; }
  }

  /* ---------- Barquinho nas ondas ---------- */
  /* O barco sobe e desce seguindo a onda laranja/vermelha: lê a posição dela a cada quadro e calcula a altura da crista. */
  const CURVA_ONDA = [[[0, 50], [150, 0], [300, 100], [450, 50]], [[450, 50], [600, 0], [750, 0], [900, 50]], [[900, 50], [1050, 100], [1050, 100], [1200, 50]]];
  const TILE_ONDA = 900;
  const CICLO_BARCO = 38000;
  const VIAGEM_BARCO = 14000;
  const ATRASO_BARCO = 3000;
  function tabelaDaOnda() {
    const tabela = [];
    CURVA_ONDA.forEach(([p0, p1, p2, p3]) => {
      for (let i = 0; i <= 40; i++) {
        const t = i / 40, u = 1 - t;
        tabela.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
          u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
      }
    });
    return tabela;
  }
  function iniciarBarco() {
    const barco = document.querySelector('.barco');
    const caixa = document.querySelector('.onda--solta');
    const onda = caixa && caixa.querySelector('i:nth-child(2)');
    if (!barco || !onda) return;
    const tabela = tabelaDaOnda();
    const alturaOnda = (xTile) => {
      const x = ((xTile % TILE_ONDA) + TILE_ONDA) % TILE_ONDA * (1200 / TILE_ONDA);
      let i = 1;
      while (i < tabela.length - 1 && tabela[i][0] < x) i++;
      const [x0, y0] = tabela[i - 1], [x1, y1] = tabela[i];
      return (y0 + (y1 - y0) * ((x - x0) / ((x1 - x0) || 1))) / 100;
    };
    const inicio = performance.now();
    function quadro(agora) {
      const largura = caixa.clientWidth, altura = onda.offsetHeight, topo = onda.offsetTop;
      const larguraBarco = barco.offsetWidth, alturaBarco = barco.offsetHeight;
      const tempo = (agora - inicio - ATRASO_BARCO + CICLO_BARCO) % CICLO_BARCO;
      const progresso = Math.min(tempo / VIAGEM_BARCO, 1);
      const x = -larguraBarco - 20 + progresso * (largura + larguraBarco * 2 + 40);
      const deslocaOnda = new DOMMatrixReadOnly(getComputedStyle(onda).transform).m41;
      const yEm = (px) => topo + alturaOnda(px - deslocaOnda) * altura;
      const proa = yEm(x + larguraBarco * 0.85), popa = yEm(x + larguraBarco * 0.15);
      const angulo = Math.max(-18, Math.min(18, Math.atan2(proa - popa, larguraBarco * 0.7) * 180 / Math.PI * 0.55));
      const centroY = (proa + popa) / 2;
      const casco = alturaBarco * 0.86;
      barco.style.transform = 'translate(' + x.toFixed(1) + 'px,' + (centroY - casco + 6).toFixed(1) + 'px) rotate(' + angulo.toFixed(1) + 'deg)';
      requestAnimationFrame(quadro);
    }
    requestAnimationFrame(quadro);
  }

  async function iniciar() {
    $('ano-atual').textContent = new Date().getFullYear();
    estado.carrinho = (lerJson(CHAVE_CARRINHO, []) || []).filter((i) => i && i.id && i.qtd > 0).slice(0, 30);
    iniciarEventos();
    iniciarBarco();
    iniciarCookies();
    observarReveal();
    aplicarConfig();
    renderizarCarrinho();
    await Promise.all([carregarVitrine(), carregarConteudo()]);
    aplicarConfig();
    atualizarCatalogo();
    renderizarCarrinho();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
