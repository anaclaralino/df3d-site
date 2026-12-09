/* DF3D — ponte com o sistema de vendas (Firebase): lê a vitrine e envia os pedidos do carrinho. */
(function () {
  'use strict';

  const LOJA_ID = 'impressao3d';
  const NOME_APP = 'df3d-site';
  const SEPARADOR = '/';
  const VARIACAO_UNICA = 'UN';
  const MAXIMO_ITENS = 30;

  const banco = firebase.initializeApp(window.configuracaoFirebase, NOME_APP).firestore();

  function rotuloDaVariacao(chave) {
    return String(chave).split(SEPARADOR).map((p) => p.trim()).filter((p) => p && p.toLowerCase() !== 'único' && p.toLowerCase() !== 'un').join(' · ');
  }

  function variacoesDoProduto(produto) {
    const controla = produto.controlaEstoque !== false;
    const lista = Object.entries(produto.estoque || {})
      .filter(([, qtd]) => !controla || Number(qtd) > 0)
      .map(([chave, qtd]) => ({ chave, rotulo: rotuloDaVariacao(chave), maximo: controla ? Number(qtd) : Infinity }));
    /* Sob encomenda (sem controle de estoque) e sem variações: fica sempre disponível. */
    if (!controla && !lista.length) lista.push({ chave: VARIACAO_UNICA, rotulo: '', maximo: Infinity });
    return lista;
  }

  function cartaoDoProduto(id, produto) {
    const variacoes = variacoesDoProduto(produto);
    return {
      id, nome: String(produto.nome || ''), categoria: String(produto.categoria || ''),
      preco: Number(produto.preco) || 0, precoAntigo: Number(produto.precoAntigo) || 0,
      imagem: produto.imagem || '', destaque: Boolean(produto.destaque), novo: Boolean(produto.novo),
      variacoes, esgotado: variacoes.length === 0,
    };
  }

  async function listarVitrine() {
    const lista = await banco.collection('vitrine').doc(LOJA_ID).collection('produtos').get();
    return lista.docs.map((d) => cartaoDoProduto(d.id, d.data()))
      .sort((a, b) => Number(b.destaque) - Number(a.destaque) || Number(b.novo) - Number(a.novo));
  }

  async function lerConfigSite() {
    const doc = await banco.collection('vitrine').doc(LOJA_ID).collection('config').doc('site').get();
    return doc.exists ? doc.data() : {};
  }

  async function lerDocumentoConfig(nome) {
    const doc = await banco.collection('vitrine').doc(LOJA_ID).collection('config').doc(nome).get();
    return doc.exists ? doc.data() : {};
  }

  function itemDoPedido(item) {
    return {
      produtoId: item.produtoId || null, variacao: item.variacao, nome: item.nome,
      tamanho: item.variacao, cor: item.rotulo || '', quantidade: item.qtd, precoUnitario: item.preco,
    };
  }

  function enviarPedido({ codigo, itens, cliente, regiao }) {
    const lista = itens.slice(0, MAXIMO_ITENS).map(itemDoPedido);
    const pedido = {
      codigo, itens: lista,
      total: Math.round(lista.reduce((s, i) => s + i.precoUnitario * i.quantidade, 0) * 100) / 100,
      cliente: String(cliente || '').slice(0, 80), regiao: String(regiao || '').slice(0, 40),
      status: 'novo', origem: 'site',
      criadoEm: firebase.firestore.FieldValue.serverTimestamp(),
    };
    return banco.collection('lojas').doc(LOJA_ID).collection('pedidosSite').add(pedido);
  }

  window.Vitrine = { listarVitrine, lerConfigSite, lerTextosSite: () => lerDocumentoConfig('textos'), lerFotosSite: () => lerDocumentoConfig('fotos'), enviarPedido };
})();
