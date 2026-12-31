'use strict';
const API = String(window.C3D_API || '').replace(/\/+$/, '');
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const reais = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const decimal = (c) => (c / 100).toFixed(2).replace('.', ',');
const pct = (x) => (isFinite(x) ? x : 0).toLocaleString('pt-BR', { style: 'percent', maximumFractionDigits: 1 });
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoje = () => iso(new Date());
const dataBR = (s) => s.split('-').reverse().join('/');
const semAcento = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const soma = (l, f) => l.reduce((a, x) => a + f(x), 0);

const guarda = {
  ler() { try { return localStorage.getItem('c3d-token') || ''; } catch { return ''; } },
  por(t) { try { t ? localStorage.setItem('c3d-token', t) : localStorage.removeItem('c3d-token'); } catch { /* navegador sem armazenamento */ } },
};
// Link pessoal: ...#acesso=CÓDIGO. O código fica no endereço para o ícone da tela inicial continuar funcionando.
const codigoLink = (/^#acesso=([0-9a-f]{48})$/.exec(location.hash) || [])[1];
let token = codigoLink ? 'v_' + codigoLink : guarda.ler();
const porLink = token.startsWith('v_');
if (codigoLink && (!guarda.ler() || guarda.ler().startsWith('v_'))) guarda.por(token);
// iPhone: o aplicativo não enxerga o que o navegador guardou, então o ícone precisa levar o endereço com o código.
// Nos outros aparelhos o código guardado vale também para o aplicativo.
const ehIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (/mac/i.test(navigator.platform) && navigator.maxTouchPoints > 1);
if (porLink) { document.documentElement.classList.add('simples'); if (ehIOS) $('link[rel=manifest]').remove(); }
// ---------- menu ----------
const traco = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const MENU = {
  vender: ['Vender', '<path d="M5 8h14l1 12.5H4z"/><path d="M8.5 10.5V7a3.5 3.5 0 0 1 7 0v3.5"/>'],
  orcar: ['Orçar', '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M8.5 7h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16.5h.01M12 16.5h3.5"/>'],
  vendas: ['Vendas', '<path d="M4 20.5h16M7 17v-5M12 17V5M17 17V9"/>'],
  estoque: ['Estoque', '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>'],
  consulta: ['Estoque', '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>'],
  movimentos: ['Movimentos', '<path d="M7.5 20V5M3.5 9l4-4 4 4M16.5 4v15M12.5 15l4 4 4-4"/>'],
};
const montarMenu = (l) => { $('nav').innerHTML = l.map((k) => `<a href="#${k}">${traco(MENU[k][1])}<span>${MENU[k][0]}</span></a>`).join(''); };
montarMenu(['vender', 'orcar', 'vendas', 'estoque', 'movimentos']);
$('#conta').innerHTML = `${traco('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1-4 4-5.5 7.5-5.5s6.500 1.500 7.500 5.500"/>')}<span>Conta</span>`;
/* Entrada: o cubo C3 da marca, impresso camada por camada. Cada camada é um traço branco (C) e um laranja (3). */
(() => {
  const H = 24, X = 34, M = 170, R = 306, D = 78; let s = '';
  const y = (k, x) => 372 - k * 9.6 + D * (1 - Math.abs(x - M) / (M - X));
  const trecho = (k, a, b, cor) => { const n = Math.hypot(b - a, y(k, b) - y(k, a)); return `<path d="M${a} ${y(k, a).toFixed(1)}L${b} ${y(k, b).toFixed(1)}" stroke="${cor}" style="--n:${n.toFixed(0)};--t:${k * 38}ms"/>`; };
  for (let k = 0; k < H; k++) {
    const cheia = k < 6 || k > 17, meio = k > 9 && k < 14;
    s += trecho(k, X, cheia ? M - 5 : X + 56, '#fff') + trecho(k, cheia ? M + 5 : meio ? M + 45 : R - 56, R, '#ff6600');
  }
  for (let j = 0; j < 4; j++) s += `<path d="M${X + 8 + j * 15} ${138 - j * .4}L${M} ${60 + j * 8.6}L${R - 8 - j * 15} ${138 - j * .4}" stroke="#fff" style="--n:330;--t:${(H + j) * 38}ms"/>`;
  $('#cubo').innerHTML = `<svg viewBox="0 0 340 470" fill="none" stroke-width="5.600" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${s}</svg>`;
})();
let E = { produtos: [], clientes: [], vendedores: [], pagamentos: [] };
let pedido = pedidoNovo();
function pedidoNovo() { return { vendedor: '', cliente: '', data: hoje(), pagamento: '', quando: '', vence: '', desconto: '', motivo: '', observacao: '', dataEscolhida: false, itens: new Map(), bonus: new Map(), chave: '' }; }

// Lê "1.234,56", "12,5" ou "12.5" e devolve centavos (NaN se inválido)
function centavos(v) {
  let s = String(v ?? '').replace(/R\$|\s/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^\d+(\.\d+)?$/.test(s) ? Math.round(Number(s) * 100) : NaN;
}

async function api(metodo, rota, corpo, espera = 20000) {
  let r;
  try {
    r = await fetch(API + rota, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', 'X-Modo': E.teste ? 'teste' : 'real', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(espera),
    });
  } catch { throw new Error('Sem conexão com o servidor. Confira a internet e tente de novo.'); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && porLink) { linkInvalido(); throw new Error(d.erro); }
  if (r.status === 401 && rota !== '/entrar') { sair(); throw new Error('Entre de novo com a senha.'); }
  if (r.status === 409 && /modo de teste foi/.test(d.erro)) navegar(); // o modo mudou: atualiza o aviso no alto da tela
  if (!r.ok) throw new Error(d.erro || 'O servidor não respondeu como esperado.');
  return d;
}
let relogio;
function avisar(t) { $('#aviso').textContent = t; clearTimeout(relogio); relogio = setTimeout(() => { $('#aviso').textContent = ''; }, 5000); }
async function recarregar() {
  E = await api('GET', '/inicio');
  mostrarAvisos(E.avisos); mostrarLoja(E.loja); mostrarTeste(); mostrarConvite(); mostrarConviteAvisos(); renovarAvisos();
  // busca as miniaturas só quando alguma foto é nova ou mudou
  if (E.produtos.some((p) => p.imagem_em && minis.get(p.id)?.em !== p.imagem_em)) {
    try { minis = new Map((await api('GET', '/minis')).minis.map((m) => [m.produto_id, { em: m.imagem_em, src: m.mini }])); } catch (e) { if (!token) throw e; }
  }
}
let minis = new Map();
const aVenda = (p, dia = hoje()) => !p.data_fim || dia < p.data_fim;
const foto = (p) => (p.imagem_em && minis.has(p.id) ? `<img class="mini" src="${esc(minis.get(p.id).src)}" alt="">` : '<span class="mini"></span>');
const fotoAbre = (p) => `<button type="button" class="abre" data-det="${p.id}" aria-label="Ver detalhes de ${esc(p.nome)}">${foto(p)}</button>`;
const tamanho = (p) => { // Altura x Largura x Profundidade (a coluna no banco se chama espessura)
  const l = [['A', p.altura], ['L', p.largura], ['P', p.espessura]].filter((x) => x[1]).map(([n, v]) => `${n} ${String(v).replace('.', ',')}`);
  return l.length ? l.join(' × ') + ' mm' : '';
};

// ---------- login e navegação ----------
// apaga só o acesso desta aba: outra pessoa pode ter entrado neste navegador
function esquecer() { if (guarda.ler() === token) guarda.por(''); token = ''; }
function sair() {
  esquecer();
  $$('dialog[open]').reverse().forEach((d) => d.close());
  $('#app').hidden = true; $('#login').hidden = false; $('#tela').innerHTML = '';
}
function linkInvalido() {
  esquecer();
  $$('dialog[open]').reverse().forEach((d) => d.close());
  $('#login').hidden = true; $('#app').hidden = false; $('header').hidden = true;
  $('#tela').innerHTML = '<div class="cartao"><h1>Seu link não vale mais</h1><p>Peça um link novo ao Jellison ou à Jordania.</p></div>';
}
$('#conta').onclick = async () => {
  let lista;
  try { lista = (await api('GET', '/acessos')).acessos; } catch (e) { avisar(e.message); return; }
  const f = janela(`<h2>Acessos</h2>${lista.map((x) => `<div class="pilha"><div><b>${esc(x.vendedor)}</b><br><span class="fraco pequeno">${x.criado_em ? `Link criado em ${new Date(x.criado_em).toLocaleDateString('pt-BR')}` : 'Ainda sem link'}. Vende, pede orçamento, vê as próprias vendas e consulta o estoque.</span></div>
    <div class="acoes" style="justify-content:flex-start"><button type="button" data-criar="${esc(x.vendedor)}">${x.criado_em ? 'Trocar o link' : 'Criar link'}</button>${x.criado_em ? `<button type="button" class="perigo" data-cancelar="${esc(x.vendedor)}">Cancelar acesso</button>` : ''}</div></div>`).join('')}
    <p class="fraco pequeno" style="margin:0">Quem tem o link entra sem senha. Trocar ou cancelar bloqueia o link anterior.</p>
    <div class="pilha"><div><b>Modo de teste</b><br><span class="fraco pequeno">Para treinar sem deixar registro: ao encerrar, tudo é apagado.</span></div>
    <div class="acoes" style="justify-content:flex-start"><button type="button" id="b-teste">${E.teste ? 'Encerrar teste' : 'Ligar modo de teste'}</button>${ehApp ? '' : '<button type="button" id="b-instalar">Instalar como aplicativo</button>'}</div></div>
    ${avisosLigados() ? '<div class="pilha"><div><b>Notificações ligadas neste aparelho</b><br><span class="fraco pequeno">Avisa quando chega solicitação de orçamento ou pedido da vitrine.</span></div><div class="acoes" style="justify-content:flex-start"><button type="button" data-avisos="desligar">Desligar notificações</button></div></div>' : podeLigar() ? `<div class="pilha"><div><b>Notificações</b><br><span class="fraco pequeno">${paraQue()}</span></div><div class="acoes" style="justify-content:flex-start">${botaoAvisos()}</div></div>` : ''}
    <p class="erro" role="alert"></p><div class="acoes"><button type="button" id="sair">Sair deste aparelho</button><button type="button" data-fechar>Fechar</button></div>`, async () => {});
  $('#sair', f).onclick = async () => { try { await desligarAvisos(); } catch { /* sem internet: sai mesmo assim */ } sair(); };
  $('#b-teste', f).onclick = () => { $('#dlg').close(); if (E.teste) encerrarTeste(); else ligarTeste(); };
  if (!ehApp) $('#b-instalar', f).onclick = () => { $('#dlg').close(); instalar(); };
  f.onclick = async (ev) => {
    const b = ev.target.closest('[data-criar],[data-cancelar]'); if (!b) return;
    b.disabled = true;
    try {
      if (b.dataset.cancelar) { await api('POST', '/acessos/cancelar', { vendedor: b.dataset.cancelar }); $('#dlg').close(); avisar('Acesso cancelado.'); return; }
      mostrarLink(b.dataset.criar, (await api('POST', '/acessos', { vendedor: b.dataset.criar })).codigo);
    } catch (e) { $('.erro', f).textContent = e.message; b.disabled = false; }
  };
};
function mostrarLink(nome, codigo) {
  const link = location.origin + location.pathname + '#acesso=' + codigo;
  const msg = `Oi, ${nome}! Este é o seu link para lançar os pedidos da Coisas 3D. É só tocar, não precisa de senha:\n${link}\n\nEle é só seu, não envie para ninguém.`;
  $('#dlg').close();
  const f = janela(`<h2>Link de ${esc(nome)}</h2><p style="margin:0">Mande só para ${esc(nome)}. Ele não aparece de novo: se perder, crie outro.</p><input readonly aria-label="Link" value="${esc(link)}">
    <div class="grade"><a class="botao" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">Enviar no WhatsApp</a><button type="button" id="copiar">Copiar link</button></div>
    <p class="erro" role="alert"></p><div class="acoes"><button type="button" data-fechar>Fechar</button></div>`, async () => {});
  $('#copiar', f).onclick = async () => { try { await navigator.clipboard.writeText(link); $('#copiar', f).textContent = 'Copiado'; } catch { $('input', f).select(); $('.erro', f).textContent = 'Copie o link selecionado acima.'; } };
}
$('#f-login').onsubmit = async (ev) => {
  ev.preventDefault();
  const f = ev.target, b = $('button', f), erro = $('.erro', f);
  erro.textContent = ''; b.disabled = true;
  try {
    token = (await api('POST', '/entrar', { senha: f.senha.value })).token;
    guarda.por(token); f.reset(); await abrir();
  } catch (e) { erro.textContent = e.message; }
  b.disabled = false;
};
async function abrir() {
  await recarregar();
  $('#login').hidden = true; $('#app').hidden = false;
  await navegar();
}
let telaLink = 'vender';
const TELAS = { vender: telaVender, orcar: () => telaOrcamentos(), vendas: telaVendas, estoque: telaEstoque, movimentos: telaMovimentos };
if (porLink) {
  // a navegação não mexe no endereço, que guarda o código do link
  for (const k of ['estoque', 'movimentos']) delete TELAS[k];
  TELAS.consulta = telaConsulta;
  montarMenu(['vender', 'orcar', 'vendas', 'consulta']);
  $('#conta').hidden = true;
  $('nav').onclick = (ev) => { const l = ev.target.closest('a'); if (l) { ev.preventDefault(); telaLink = l.hash.slice(1); navegar(); } };
}
let vez = 0, telaAtual = '';
async function navegar() {
  if (!token) return;
  const pedida = porLink ? telaLink : location.hash.slice(1), nome = TELAS[pedida] ? pedida : 'vender';
  $$('nav a').forEach((a) => (a.hash === '#' + nome ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const minha = ++vez;
  try {
    await recarregar();
    if (minha === vez) { if (nome !== 'vender') { passo = 'produtos'; document.body.classList.remove('no-pedido'); } TELAS[nome](); if (nome !== telaAtual) scrollTo(0, 0); telaAtual = nome; }
  } catch (e) { if (token && minha === vez) $('#tela').innerHTML = `<p class="erro">${esc(e.message)}</p>`; }
}
addEventListener('hashchange', navegar);
// aplicativo que ficou aberto em segundo plano: ao voltar, busca saldos, preços e a data de hoje
let saiuEm = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saiuEm = Date.now();
  else if (token && saiuEm && (Date.now() - saiuEm > 6e5 || iso(new Date(saiuEm)) !== hoje()) && !$('dialog[open]') && !$('#app').hidden) navegar();
});

// ---------- janela de diálogo ----------
function janela(html, aoEnviar) {
  const d = $('#dlg');
  d.innerHTML = `<form method="dialog">${html}</form>`;
  const f = $('form', d), erro = $('.erro', f);
  $$('[data-fechar]', d).forEach((b) => { b.onclick = () => d.close(); });
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    if (f.dataset.ocupado) return;
    f.dataset.ocupado = '1'; erro.textContent = '';
    $$('button', f).forEach((b) => { b.disabled = true; });
    try { await aoEnviar(f); d.close(); } catch (e) { erro.textContent = e.message; }
    delete f.dataset.ocupado;
    $$('button', f).forEach((b) => { b.disabled = false; });
  };
  // não deixa fechar com Esc no meio de uma gravação
  d.oncancel = (ev) => { if (f.dataset.ocupado) ev.preventDefault(); };
  d.showModal();
  return f;
}
const acoes = (sim, nao = 'Voltar') => `<p class="erro" role="alert"></p><div class="acoes"><button type="button" data-fechar>${nao}</button><button class="principal">${sim}</button></div>`;
const opcoesRadio = (nome, lista, atual) => `<div class="opcoes">${lista.map((v) => `<label><input type="radio" name="${nome}" value="${esc(v)}" ${v === atual ? 'checked' : ''}><span>${esc(v)}</span></label>`).join('')}</div>`;
const classeSaldo = (p, s = p.estoque) => (s <= 0 ? 'zero' : s <= p.minimo ? 'baixo' : 'fraco');

// ---------- consulta de estoque (acesso por link) ----------
function telaConsulta() {
  $('#tela').onclick = null;
  $('#tela').innerHTML = `<div class="topo"><h1>Estoque</h1></div><section class="cartao consulta"><div class="busca-ordem"><label>Buscar <input id="busca" type="search" placeholder="Código ou nome"></label>${campoCatLista()}${campoOrdem()}</div><div id="res"></div></section>`;
  const mostrar = () => {
    const t = semAcento($('#busca').value.trim());
    $('#res').innerHTML = tabela(['', 'Produto', '#Preço', '#Saldo'], ordenar(E.produtos.filter((p) => aVenda(p) && naCategoria(p, catAtual) && (!t || semAcento(p.nome).includes(t) || String(p.codigo).includes(t))))
      .map((p) => `<tr><td class="cf">${fotoAbre(p)}</td><td>${esc(p.nome)}<br><span class="fraco pequeno">Cód. ${p.codigo}${tamanho(p) ? `<br>${tamanho(p)}` : ''}</span><br>${botaoDetalhes(p)}</td><td class="n">${p.venda_cent ? reais(p.venda_cent) : '--'}</td><td class="n">${p.estoque ? `<b>${p.estoque}</b>` : '<span class="baixo">Por encomenda</span>'}</td></tr>`), 'Nenhum produto encontrado.');
  };
  $('#busca').oninput = mostrar; $('[name=ordem]').onchange = (ev) => { mudarOrdem(ev.target.value); mostrar(); }; ligarCategoria(mostrar); mostrar();
}

// ---------- vender ----------
// a data só fica diferente de hoje se a pessoa escolheu: o aplicativo pode passar a noite aberto
function acertarData() { if (!pedido.dataEscolhida && pedido.data !== hoje()) { pedido.data = hoje(); const c = $('#f-venda [name=data]'); if (c) c.value = pedido.data; } }
// No celular a venda tem dois passos: escolher os produtos e fechar o pedido. No computador os dois ficam lado a lado.
let passo = 'produtos';
function mudarPasso(v, historico = true) {
  if (v === passo) return;
  passo = v;
  document.body.classList.toggle('no-pedido', v === 'pedido');
  const d = $('.venda'); if (d) d.dataset.passo = v;
  // o botão Voltar do aparelho sai do pedido e volta para os produtos
  if (historico) { if (v === 'pedido') history.pushState({ pedido: 1 }, ''); else if (history.state?.pedido) history.back(); }
  scrollTo(0, 0);
}
addEventListener('popstate', () => { if (passo === 'pedido' && !history.state?.pedido) mudarPasso('produtos', false); });
document.addEventListener('click', (ev) => { if (ev.target.closest('nav a[href="#vender"]')) mudarPasso('produtos'); });
function telaVender() {
  acertarData();
  if (E.vendedor) pedido.vendedor = E.vendedor;
  $('#tela').onclick = null;
  $('#tela').innerHTML = `
  <div class="topo"><h1>${E.vendedor ? `Olá, ${esc(E.vendedor)}` : 'Nova venda'}</h1></div>
  <datalist id="clientes">${E.clientes.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
  <div class="venda" data-passo="${passo}">
    <section class="cartao escolher"><h2>Produtos</h2>
      <div class="busca-ordem"><label>Buscar <input id="busca" type="search" placeholder="Código ou nome"></label>${campoCatLista()}${campoOrdem()}</div>
      <ul class="lista" id="lista"></ul></section>
    <form id="f-venda" class="cartao pilha" novalidate>${faixaLoja()}
      <button type="button" class="so-celular" id="mais-produtos">Voltar aos produtos</button>
      <fieldset><legend>Vendedor</legend>${opcoesRadio('vendedor', E.vendedor ? [E.vendedor] : E.vendedores, pedido.vendedor)}</fieldset>
      <label>Cliente <input name="cliente" list="clientes" maxlength="120" autocomplete="off" value="${esc(pedido.cliente)}"></label>
      <label>Data da venda <input type="date" name="data" value="${pedido.data}"></label>
      <div class="itens-pedido"><h2>Itens do pedido</h2><ul class="carrinho" id="carrinho"></ul></div>
      ${E.vendedor ? '' : `<label id="c-desc">Desconto (R$) <input name="desconto" inputmode="decimal" placeholder="0,00" value="${esc(pedido.desconto)}"></label>`}
      <label id="c-motivo" hidden>Motivo da bonificação <input name="motivo" maxlength="200" list="motivos" placeholder="Ex.: presente, brinde, troca" value="${esc(pedido.motivo)}"></label>
      <datalist id="motivos"><option value="Presente"><option value="Brinde na compra"><option value="Divulgação ou parceria"><option value="Compensação por problema"></datalist>
      <fieldset id="c-pag"><legend>Forma de pagamento</legend>${opcoesRadio('pagamento', E.pagamentos, pedido.pagamento)}</fieldset>
      <div class="pilha" id="c-rec">${camposReceber(pedido.quando, pedido.vence)}</div>
      <label>Observação (opcional) <textarea name="observacao" rows="3" maxlength="1000" placeholder="Ex.: cor azul, entregar até 10/01">${esc(pedido.observacao)}</textarea></label>
      <p class="alerta-prod" id="a-prod" hidden></p>
      <div class="fecho pilha"><div class="total"><span>Total do pedido</span><strong class="num" id="total"></strong></div>
      <p class="erro" role="alert"></p>
      <button class="principal">Finalizar pedido</button></div>
    </form>
    <div class="barra-pedido so-celular" id="barra-pedido"></div>
  </div>`;
  ligarFaixaLoja();
  $('#mais-produtos').onclick = () => mudarPasso('produtos');
  $('#barra-pedido').onclick = (ev) => { if (ev.target.closest('button')) mudarPasso('pedido'); };
  const f = $('#f-venda');
  f.oninput = (ev) => {
    $('.erro', f).textContent = '';
    if (['vendedor', 'cliente', 'data', 'pagamento', 'quando', 'vence', 'desconto', 'motivo', 'observacao'].includes(ev.target.name)) pedido[ev.target.name] = ev.target.value;
    if (ev.target.name === 'quando') mostrarVence(f, pedido.quando);
    if (ev.target.name === 'desconto') mostrarTotal();
    if (ev.target.name === 'data') pedido.dataEscolhida = pedido.data !== hoje();
    if (ev.target.name === 'data' && pedido.data) { conferirItens(); listarParaVenda(); mostrarCarrinho(); }
  };
  f.onsubmit = (ev) => { ev.preventDefault(); conferirPedido(); };
  $('#busca').oninput = listarParaVenda;
  ligarCategoria(() => { listarParaVenda(); $('#lista').scrollTop = 0; });
  $('[name=ordem]').onchange = (ev) => { mudarOrdem(ev.target.value); listarParaVenda(); $('#lista').scrollTop = 0; };
  $('#lista').onclick = (ev) => {
    const n = ev.target.closest('[data-n]');
    if (n) { mudarQtd(+n.dataset.p, (pedido.itens.get(+n.dataset.p) || 0) + +n.dataset.n); return; }
    const b = ev.target.closest('button[data-id]'); if (!b) return;
    if (ev.target.closest('.mini')) { verDetalhes(+b.dataset.id); return; } // tocar na foto amplia; no resto da linha, inclui
    mudarQtd(+b.dataset.id, (pedido.itens.get(+b.dataset.id) || 0) + 1);
  };
  $('#carrinho').onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    const id = +b.closest('li').dataset.id;
    if (b.dataset.b) { mudarBonus(id, b.dataset.b === 'tudo' ? pedido.itens.get(id) : 0); return; }
    mudarQtd(id, pedido.itens.get(id) + +b.dataset.d);
  };
  $('#carrinho').onchange = (ev) => (ev.target.dataset.bonus ? mudarBonus : mudarQtd)(+ev.target.closest('li').dataset.id, Math.floor(+ev.target.value) || 0);
  conferirItens();
  listarParaVenda(); mostrarCarrinho();
}
// tira do pedido o que não é vendido na data escolhida, sempre avisando
function conferirItens() {
  const fora = [];
  for (const [id] of pedido.itens) {
    const p = E.produtos.find((x) => x.id === id);
    if (!p || !aVenda(p, pedido.data)) { pedido.itens.delete(id); fora.push(p ? p.nome : 'um produto'); }
  }
  for (const [id, b] of pedido.bonus) { const q = pedido.itens.get(id) || 0; if (!q) pedido.bonus.delete(id); else if (b > q) pedido.bonus.set(id, q); }
  if (fora.length) avisar(`Confira o pedido: mudou a disponibilidade de ${fora.join(', ')}.`);
}
function mudarQtd(id, q) {
  const p = E.produtos.find((x) => x.id === id);
  q = Math.min(q, 9999);
  if (q < 1) pedido.itens.delete(id); else pedido.itens.set(id, q);
  listarParaVenda(); mudarBonus(id, pedido.bonus.get(id) || 0);
}
// peças do item que não há em estoque e entram na fila de produção
const faltam = (p, q) => Math.max(0, q - (p.personalizado ? 0 : p.estoque));
function mudarBonus(id, b) { // quantas peças do item saem de graça
  b = Math.min(Math.max(b, 0), pedido.itens.get(id) || 0);
  if (b) pedido.bonus.set(id, b); else pedido.bonus.delete(id);
  mostrarCarrinho();
}
function listarParaVenda() {
  const t = semAcento($('#busca').value.trim());
  const l = ordenar(E.produtos.filter((p) => aVenda(p, pedido.data || hoje()) && naCategoria(p, catAtual) && (!t || semAcento(p.nome).includes(t) || String(p.codigo).includes(t))));
  $('#lista').innerHTML = l.map((p) => {
    const q = pedido.itens.get(p.id) || 0, s = p.estoque - q;
    return `<li class="${q ? 'escolhido' : ''}"><button type="button" data-id="${p.id}" ${!p.venda_cent ? 'disabled' : ''}>${foto(p)}<b>${esc(p.nome)}</b><b class="num dir">${reais(p.venda_cent)}</b>
      <span class="fraco pequeno">Cód. ${p.codigo}${tamanho(p) ? ` · ${tamanho(p)}` : ''}</span><span class="pequeno dir ${!p.venda_cent ? 'zero' : p.personalizado || s < 1 ? 'baixo' : classeSaldo(p, s)}">${!p.venda_cent ? 'Falta o valor de venda' : p.personalizado ? 'Personalizado: por encomenda' : s < 1 ? 'Por encomenda' : `Saldo: ${s}`}</span></button>${botaoDetalhes(p)}${!p.venda_cent ? '' : `<span class="por-tirar so-celular">${q ? `<button type="button" data-p="${p.id}" data-n="-1" aria-label="Tirar uma peça de ${esc(p.nome)}">−</button><b class="num" aria-label="${q} no pedido">${q}</b><button type="button" data-p="${p.id}" data-n="1" aria-label="Pôr mais uma peça de ${esc(p.nome)}">+</button>` : `<button type="button" class="por" data-p="${p.id}" data-n="1" aria-label="Pôr ${esc(p.nome)} no pedido">Adicionar</button>`}</span>`}</li>`;
  }).join('') || `<li class="vazio">${E.produtos.length ? 'Nenhum produto encontrado.' : 'Cadastre os produtos na tela Estoque.'}</li>`;
}
const itensPedido = () => [...pedido.itens].map(([id, q]) => ({ p: E.produtos.find((x) => x.id === id), q, b: pedido.bonus.get(id) || 0 }));
const AVISO = 'Este pedido entrará na fila de produção. A data de entrega será notificada em breve.';
const aProduzir = () => soma(itensPedido(), (i) => faltam(i.p, i.q));
const soBonus = () => pedido.itens.size > 0 && itensPedido().every((i) => i.b === i.q);
function totais() {
  const sub = soma(itensPedido(), (i) => i.p.venda_cent * (i.q - i.b)), desc = soBonus() ? 0 : centavos(pedido.desconto);
  return { sub, desc, total: sub - (desc || 0) };
}
function mostrarTotal() {
  $('#total').textContent = reais(Math.max(0, totais().total));
  const n = soma(itensPedido(), (i) => i.q);
  $('#barra-pedido').innerHTML = n ? `<span>${n} ${n > 1 ? 'peças' : 'peça'}<br><strong class="num">${reais(Math.max(0, totais().total))}</strong></span><button type="button" class="principal" id="ver-pedido">Ver pedido</button>` : '';
  $('#c-rec').hidden = n > 0 && !(totais().total > 0); // de graça: não há o que receber
  $('#a-prod').hidden = !aProduzir(); $('#a-prod').textContent = AVISO;
  if (E.vendedor) return;
  $('#c-motivo').hidden = !pedido.bonus.size;
  $('#c-desc').hidden = $('#c-pag').hidden = soBonus(); // tudo de graça: não há o que pagar
}
function mostrarCarrinho() {
  $('#carrinho').innerHTML = itensPedido().map(({ p, q, b }) => `<li data-id="${p.id}"><span><b>${esc(p.nome)}</b><br><span class="fraco pequeno">${reais(p.venda_cent)} cada</span></span>
    <b class="num dir">${reais(p.venda_cent * (q - b))}</b>
    <span class="qtd"><button type="button" data-d="-1" aria-label="Diminuir ${esc(p.nome)}">−</button><input type="number" min="0" max="9999" value="${q}" aria-label="Quantidade de ${esc(p.nome)}"><button type="button" data-d="1" aria-label="Aumentar ${esc(p.nome)}">+</button></span>
    <span class="fraco pequeno dir">${p.personalizado ? '' : `${p.estoque} em estoque`}</span>${faltam(p, q) ? `<span class="zero pequeno largo">${faltam(p, q) === q ? (q > 1 ? `As ${q} peças entram` : 'Entra') : `${faltam(p, q)} de ${q} ${faltam(p, q) > 1 ? 'entram' : 'entra'}`} na fila de produção</span>` : ''}${E.vendedor ? '' : b ? `<span class="bonus largo"><label>Bonificadas <input type="number" data-bonus="1" min="0" max="${q}" value="${b}"></label><span class="pequeno">de ${q} ${q > 1 ? 'peças saem' : 'peça sai'} de graça</span><button type="button" class="texto" data-b="nada">Desfazer</button></span>` : `<button type="button" class="texto largo bonificar" data-b="tudo">Bonificar</button>`}</li>`).join('') || '<li class="fraco">Toque em um produto da lista para adicionar.</li>';
  mostrarTotal();
}
function conferirPedido() {
  const erro = $('#f-venda .erro'), t = totais();
  pedido.cliente = pedido.cliente.trim(); acertarData();
  const falta = !pedido.vendedor ? 'Escolha o vendedor.' : !pedido.cliente ? 'Informe o nome do cliente.' : !pedido.data ? 'Informe a data da venda.'
    : !pedido.itens.size ? 'Adicione pelo menos um produto.' : pedido.bonus.size && !pedido.motivo.trim() ? 'Informe o motivo da bonificação.' : !pedido.pagamento && !soBonus() ? 'Escolha a forma de pagamento.'
      : isNaN(t.desc) ? 'Desconto inválido.' : t.total < 0 ? 'O desconto é maior que o pedido.' : t.total ? faltaReceber(pedido.quando, pedido.vence, pedido.data) : '';
  erro.textContent = falta;
  if (falta) { erro.scrollIntoView({ block: 'nearest' }); return; }
  // A mesma chave vale para reenvios do mesmo pedido: evita venda duplicada se a internet cair.
  const corpo = { vendedor: pedido.vendedor, cliente: pedido.cliente, data: pedido.data, pagamento: pedido.pagamento, desconto_cent: t.desc, total_cent: t.total, observacao: pedido.observacao.trim(), a_produzir: aProduzir(), ...(t.total ? corpoReceber(pedido.quando, pedido.vence) : {}),
    itens: itensPedido().map((i) => ({ produto_id: i.p.id, qtd: i.q, bonus: i.b })), ...(pedido.bonus.size ? { motivo_bonificacao: pedido.motivo.trim() } : {}), ...(pedido.loja ? { loja_id: pedido.loja.id } : {}) };
  // saldo e preço ficam fora: eles mudam quando o pedido já foi gravado e só a resposta se perdeu
  const assinatura = JSON.stringify({ ...corpo, a_produzir: 0, total_cent: 0 });
  if (pedido.assinatura !== assinatura) { pedido.assinatura = assinatura; pedido.chave = crypto.randomUUID(); }
  janela(`<h2>${E.teste ? 'Confirmar pedido de teste?' : 'Confirmar este pedido?'}</h2>${E.teste ? '<p class="alerta-prod">Modo de teste: este pedido será apagado depois.</p>' : ''}
    <dl><dt>Vendedor</dt><dd>${esc(pedido.vendedor)}</dd><dt>Cliente</dt><dd>${esc(pedido.cliente)}</dd><dt>Data</dt><dd>${dataBR(pedido.data)}${pedido.data !== hoje() ? '<br><span class="baixo">Atenção: não é a data de hoje</span>' : ''}</dd><dt>Pagamento</dt><dd>${soBonus() ? 'Bonificação' : esc(pedido.pagamento)}</dd>${t.total ? `<dt>Recebimento</dt><dd>${pedido.quando === JA ? 'Já recebido' : `A receber${pedido.vence ? ` em ${dataBR(pedido.vence)}` : ', sem data combinada'}`}</dd>` : ''}${pedido.bonus.size ? `<dt>Motivo da bonificação</dt><dd>${esc(pedido.motivo)}</dd>` : ''}</dl>
    <table><tbody>${itensPedido().map((i) => (i.q > i.b ? `<tr><td>${i.q - i.b} × ${esc(i.p.nome)}</td><td class="n">${reais(i.p.venda_cent * (i.q - i.b))}</td></tr>` : '') + (i.b ? `<tr><td>${i.b} × ${esc(i.p.nome)}</td><td class="n baixo">Bonificação</td></tr>` : '')).join('')}
    ${t.desc ? `<tr><td>Desconto</td><td class="n">− ${reais(t.desc)}</td></tr>` : ''}</tbody></table>
    <div class="total"><span>Total</span><strong class="num">${reais(t.total)}</strong></div>
    ${pedido.observacao.trim() ? `<p class="obs"><b>Observação:</b> ${esc(pedido.observacao.trim())}</p>` : ''}
    ${aProduzir() ? `<div class="alerta-prod">${AVISO}<br><b>Para produzir:</b> ${itensPedido().filter((i) => faltam(i.p, i.q)).map((i) => `${faltam(i.p, i.q)} × ${esc(i.p.nome)}`).join(', ')}</div>` : '<p class="fraco pequeno" style="margin:0">Ao confirmar, os itens saem do estoque.</p>'}${acoes('Sim, confirmar')}`, async () => {
    let r;
    try { r = await api('POST', '/vendas', { ...corpo, chave: pedido.chave }); } catch (e) { navegar(); throw new Error(/^Sem conexão/.test(e.message) ? 'A internet falhou. Toque de novo em "Sim, confirmar": o pedido não sai repetido.' : e.message); } // atualiza os saldos por trás da janela
    const { vendedor, loja } = pedido;
    pedido = pedidoNovo(); if (!loja) pedido.vendedor = vendedor;
    mudarPasso('produtos'); scrollTo(0, 0);
    avisar(`Pedido nº ${r.id} gravado: ${reais(r.total_cent)}.${r.etapa ? ' Entrou na fila de produção.' : ''}`);
    navegar(); if (loja) setTimeout(() => avisarCliente(loja, r)); // abre depois que esta janela fechar
  });
}

// ---------- filtros de período ----------
const periodo = { de: iso(new Date(new Date().getFullYear(), new Date().getMonth(), 1)), ate: hoje(), atalho: 'mes' };
function atalho(v) {
  periodo.atalho = v;
  const d = new Date(), a = d.getFullYear(), m = d.getMonth();
  const p = { hoje: [d, d], semana: [new Date(a, m, d.getDate() - 6), d], mes: [new Date(a, m, 1), d], passado: [new Date(a, m - 1, 1), new Date(a, m, 0)], ano: [new Date(a, 0, 1), d] }[v];
  if (p) { periodo.de = iso(p[0]); periodo.ate = iso(p[1]); }
}
const ATALHOS = [['', 'Personalizado'], ['hoje', 'Hoje'], ['semana', 'Últimos 7 dias'], ['mes', 'Este mês'], ['passado', 'Mês passado'], ['ano', 'Este ano']];
const camposPeriodo = () => { if (periodo.atalho) atalho(periodo.atalho); return `<label>Período <select name="atalho">${ATALHOS.map(([v, n]) => `<option value="${v}" ${v === periodo.atalho ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <label>De <input type="date" name="de" value="${periodo.de}" required></label><label>Até <input type="date" name="ate" value="${periodo.ate}" required></label>`; };
const opcoes = (l, todos) => `<option value="">${todos}</option>` + l.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join('');
const produtosOpc = () => opcoes(E.produtos.map((p) => [p.id, `${p.codigo} - ${p.nome}`]), 'Todos');
function ligarFiltros(f, buscar, mostrar) {
  const recarga = async () => {
    if (!periodo.de || !periodo.ate) return;
    if (periodo.de > periodo.ate) { $('#res').innerHTML = '<p class="erro">A data inicial é maior que a final.</p>'; return; }
    const alvo = $('#res'), pedidoDe = periodo.de + periodo.ate;
    try { await buscar(); if (alvo.isConnected && pedidoDe === periodo.de + periodo.ate) mostrar(); } catch (e) { if (alvo.isConnected) alvo.innerHTML = `<p class="erro">${esc(e.message)}</p>`; }
  };
  f.onsubmit = (ev) => ev.preventDefault();
  f.oninput = (ev) => {
    const n = ev.target.name;
    if (n === 'atalho') { atalho(ev.target.value); f.de.value = periodo.de; f.ate.value = periodo.ate; recarga(); }
    else if (n === 'de' || n === 'ate') { periodo[n] = ev.target.value; f.atalho.value = periodo.atalho = ''; recarga(); }
    else mostrar();
  };
  return recarga();
}

// ---------- CSV (abre direto no Excel) ----------
function baixarCSV(nome, linhas) {
  const cel = (v) => {
    let s = String(v ?? '');
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s) && !/^-?[\d.,]+$/.test(s)) s = "'" + s;
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + linhas.map((l) => l.map(cel).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const botoesRelatorio = '<button id="csv" class="nao-imprimir">Baixar para Excel</button><button id="imprimir" class="nao-imprimir">Imprimir ou PDF</button>';
const kpi = (l) => `<div class="kpis">${l.map(([n, v]) => `<div><span>${n}</span><strong class="num">${v}</strong></div>`).join('')}</div>`;
// cls: como a tabela vira cartões no celular, para nada ficar escondido de lado
// 'cartoes' mostra o nome de cada coluna; 'cartao-simples' empilha tudo, com o botão largo embaixo
const rotular = (cab, l) => { let k = 0; return l.replace(/<td/g, () => `<td data-l="${(cab[k++] || '').replace('#', '')}"`); };
const tabela = (cab, linhas, vazio, cls = '') => (linhas.length ? `<div class="rolar ${cls}"><table><thead><tr>${cab.map((c) => `<th class="${c[0] === '#' ? 'n' : ''}">${c.replace('#', '')}</th>`).join('')}</tr></thead><tbody>${(cls === 'cartoes' ? linhas.map((l) => rotular(cab, l)) : linhas).join('')}</tbody></table></div>` : `<p class="vazio">${vazio}</p>`);

// ---------- relatório de vendas ----------
let vendas = [], producao = [];
const ETAPAS = { fila: 'Na fila de produção', produzindo: 'Em produção', pronto: 'Pronto para entregar', entregue: 'Entregue' };
const semEstoque = (v) => v.status === 'ok' && (v.etapa === 'fila' || v.etapa === 'produzindo');
const atrasado = (v) => v.status === 'ok' && v.etapa && v.etapa !== 'entregue' && v.entrega_prevista && v.entrega_prevista < hoje();
const etapaHTML = (v) => (!v.etapa || v.status !== 'ok' ? '' : `<span class="etapa ${v.etapa}">${ETAPAS[v.etapa]}</span>${v.entrega_prevista && v.etapa !== 'entregue' ? `<br><span class="pequeno">${atrasado(v) ? 'Atrasado: era' : 'Entrega'} ${dataBR(v.entrega_prevista)}</span>` : ''}`);
const classeLinha = (v) => (v.status !== 'ok' ? 'cancelada' : semEstoque(v) ? 'sem-estoque' : '');
function mostrarProducao() {
  const L = [...producao].sort((x, y) => (x.entrega_prevista || '9999').localeCompare(y.entrega_prevista || '9999') || x.id - y.id);
  if (!L.length) { $('#prod').innerHTML = '<h2>Encomendas em andamento</h2><p class="fraco" style="margin:0">Nenhuma encomenda no momento.</p>'; return; }
  const n = (e) => L.filter((v) => v.etapa === e).length, max = Math.max(n('fila'), n('produzindo'), n('pronto')), atr = L.filter(atrasado).length;
  const pecas = new Map(); for (const v of L) for (const i of v.itens) if (i.a_produzir) pecas.set(i.nome, (pecas.get(i.nome) || 0) + i.a_produzir);
  const P = [...pecas].sort((x, y) => y[1] - x[1]), maxP = P.length ? P[0][1] : 1, top = P.slice(0, 8);
  const barra = (nome, q, m, cls) => `<div class="hb"><span>${esc(nome)}</span><i><b class="${cls}" style="width:${100 * q / m}%"></b></i><strong class="num">${q}</strong></div>`;
  $('#prod').innerHTML = `<h2>Encomendas em andamento <span class="fraco pequeno">(todas as datas)</span></h2>
    ${atr ? `<p class="zero" style="margin:0 0 .75rem">${atr > 1 ? `${atr} pedidos passaram` : '1 pedido passou'} da data de entrega.</p>` : ''}
    <div class="duas" style="margin:0 0 1rem"><div><h3>Pedidos por etapa</h3>${['fila', 'produzindo', 'pronto'].map((e) => barra(ETAPAS[e], n(e), max, e)).join('')}</div>
    <div><h3>Peças para produzir</h3>${top.map(([nome, q]) => barra(nome, q, maxP, 'peca')).join('') || '<p class="fraco">Tudo produzido.</p>'}${P.length > 8 ? `<p class="fraco pequeno">E mais ${P.length - 8} produtos.</p>` : ''}</div></div>
    ${tabela(['Pedido', 'Situação', ''], L.map((v) => `<tr class="${classeLinha(v)}"><td><b>${esc(v.cliente)}</b><br><span class="pequeno">Nº ${v.id} · ${dataBR(v.data)}${E.vendedor ? '' : ` · ${esc(v.vendedor)}`}</span></td><td>${etapaHTML(v)}${v.itens.filter((i) => i.a_produzir).map((i) => `<br>${i.a_produzir} × ${esc(i.nome)}`).join('')}${v.observacao ? `<br><span class="pequeno">Obs.: ${esc(v.observacao.length > 80 ? v.observacao.slice(0, 80) + '...' : v.observacao)}</span>` : ''}</td><td class="n"><button data-venda="${v.id}">Ver</button></td></tr>`), '', 'cartao-simples')}`;
}
function telaVendas() {
  $('#tela').innerHTML = `<div class="topo"><h1>${E.vendedor ? 'Minhas vendas' : 'Relatório de vendas'}</h1>${botoesRelatorio}</div>
  ${blocoLoja()}<section id="prod" class="cartao" style="margin-bottom:1rem"><p class="fraco" style="margin:0">Carregando...</p></section>
  <section id="receber" class="cartao" style="margin-bottom:1rem"><p class="fraco" style="margin:0">Carregando...</p></section>
  <form id="filtros" class="cartao grade nao-imprimir">${camposPeriodo()}
    <label ${E.vendedor ? 'hidden' : ''}>Vendedor <select name="vendedor">${opcoes(E.vendedores.map((v) => [v, v]), 'Todos')}</select></label>
    ${campoCategoria()}<label>Produto <select name="produto">${produtosOpc()}</select></label>
    <label>Pagamento <select name="pagamento">${opcoes([...E.pagamentos, 'Bonificação'].map((v) => [v, v]), 'Todos')}</select></label>${campoRecebimento()}
    <label>Cliente <input name="cliente" type="search" placeholder="Parte do nome"></label>
    <label ${E.vendedor ? 'hidden' : ''}>Bonificação <select name="bonus"><option value="">Mostrar tudo</option><option value="1">Só bonificações</option><option value="0">Sem bonificações</option></select></label>
    <label>Situação <select name="status"><option value="ok">Confirmadas</option><option value="cancelada">Canceladas</option><option value="">Todas</option></select></label>
    ${E.vendedor ? '<button type="button" id="mais">Mais filtros</button>' : ''}
  </form><div id="res"><p class="vazio">Carregando...</p></div>`;
  $('#imprimir').onclick = () => print();
  $('#csv').onclick = () => baixarCSV(`vendas_${periodo.de}_a_${periodo.ate}.csv`, [
    ['Pedido', 'Data', 'Vendedor', 'Cliente', 'Pagamento', 'Situação', 'Código', 'Produto', 'Categoria', 'Quantidade', 'Preço unitário', 'Desconto', 'Total líquido', ...(E.vendedor ? [] : ['Custo', 'Lucro']), 'Bonificação', 'Preço normal', 'Motivo da bonificação', 'Etapa', 'Falta produzir', 'Entrega prevista', 'Observação', 'Recebimento', 'Data combinada', 'Recebido em'],
    ...linhasFiltradas().map(({ v, i, liq }) => [v.id, dataBR(v.data), v.vendedor, v.cliente, v.pagamento, v.status === 'ok' ? 'Confirmada' : 'Cancelada', i.codigo || 'Sob medida', i.nome, categoriaDaLinha({ i }), i.qtd,
      decimal(i.venda_cent), decimal(i.venda_cent * i.qtd - liq), decimal(liq), ...(E.vendedor ? [] : [decimal(i.custo_cent * i.qtd), decimal(liq - i.custo_cent * i.qtd)]), i.bonificado ? 'Sim' : 'Não', decimal(cheio(i)), i.bonificado ? v.motivo_bonificacao : '', ETAPAS[v.etapa] || 'Pronta entrega', i.a_produzir, v.entrega_prevista ? dataBR(v.entrega_prevista) : '', v.observacao || '', recebTexto(v), v.vence ? dataBR(v.vence) : '', recebida(v) ? dataBR(v.recebido_em) : ''])]);
  $('#tela').onclick = (ev) => {
    const b = ev.target.closest('[data-venda],[data-recebi]'); if (!b) return;
    if (b.dataset.recebi) marcarRecebido(receber.find((v) => v.id === +b.dataset.recebi)); else verVenda([...vendas, ...producao, ...receber].find((v) => v.id === +b.dataset.venda));
  };
  carregarReceber();
  ligarLoja();
  const caixa = $('#prod');
  api('GET', '/producao').then((r) => { producao = r.vendas; if (caixa.isConnected) mostrarProducao(); }).catch((e) => { if (caixa.isConnected) caixa.innerHTML = `<p class="erro">${esc(e.message)}</p>`; });
  if (E.vendedor) $('#mais').onclick = (ev) => { ev.target.textContent = $('#filtros').classList.toggle('tudo') ? 'Menos filtros' : 'Mais filtros'; };
  ligarFiltros($('#filtros'), async () => { vendas = (await api('GET', `/vendas?de=${periodo.de}&ate=${periodo.ate}`)).vendas; }, mostrarVendas);
}
const cheio = (i) => i.tabela_cent ?? i.venda_cent;
// Uma linha por item, com o desconto do pedido dividido proporcionalmente (sem perder centavos)
function linhasDaVenda(v) {
  let resto = v.desconto_cent;
  const ultimo = v.itens.findLastIndex((i) => i.venda_cent > 0); // bonificado não recebe desconto
  return v.itens.map((i, n) => {
    const bruto = i.venda_cent * i.qtd;
    const d = n === ultimo ? resto : Math.min(resto, Math.round(v.subtotal_cent ? v.desconto_cent * bruto / v.subtotal_cent : 0));
    resto -= d;
    return { v, i, liq: bruto - d };
  });
}
const porId = (id) => E.produtos.find((p) => p.id === id);
function linhasFiltradas() {
  const f = $('#filtros'), cli = semAcento(f.cliente.value.trim());
  return vendas.filter((v) => (!f.vendedor.value || v.vendedor === f.vendedor.value) && (!f.pagamento.value || v.pagamento === f.pagamento.value) && FILTRO_REC[f.recebimento.value](v) &&
    (!f.status.value || v.status === f.status.value) && (!cli || semAcento(v.cliente).includes(cli)))
    .flatMap(linhasDaVenda).filter((l) => (!f.produto.value || l.i.produto_id === +f.produto.value) && naCategoria(porId(l.i.produto_id), f.categoria?.value) && (!f.bonus.value || l.i.bonificado === +f.bonus.value));
}
const categoriaDaLinha = (l) => (l.i.produto_id ? nomeCategoria(porId(l.i.produto_id)) || 'Sem categoria' : 'Peças sob medida');
function agrupar(linhas, chave, nome) {
  const g = new Map();
  for (const l of linhas) {
    const k = chave(l), x = g.get(k) || { nome: nome(l), ped: new Set(), qtd: 0, liq: 0, custo: 0 };
    x.ped.add(l.v.id); x.qtd += l.i.qtd; x.liq += l.liq; x.custo += l.i.custo_cent * l.i.qtd; g.set(k, x);
  }
  return [...g.values()].sort((a, b) => b.liq - a.liq);
}
function mostrarVendas() {
  const f = $('#filtros'), todas = linhasFiltradas(), ped = new Set(todas.map((l) => l.v.id));
  const L = f.status.value ? todas : todas.filter((l) => l.v.status === 'ok'); // canceladas aparecem na lista, mas não somam
  const B = L.filter((l) => l.i.bonificado), pagos = new Set(L.filter((l) => !l.i.bonificado).map((l) => l.v.id));
  const fat = soma(L, (l) => l.liq), custo = soma(L, (l) => l.i.custo_cent * l.i.qtd);
  const grupo = (tit, col, g) => `<section class="cartao"><h2>${tit}</h2>${tabela([col, '#Itens', '#Vendido', ...(E.vendedor ? [] : ['#Lucro'])], g.map((x) => `<tr><td>${esc(x.nome)}<div class="barra" style="width:${g[0].liq > 0 ? 100 * x.liq / g[0].liq : 0}%"></div></td><td class="n">${x.qtd}</td><td class="n">${reais(x.liq)}</td>${E.vendedor ? '' : `<td class="n">${reais(x.liq - x.custo)}</td>`}</tr>`), 'Sem dados.')}</section>`;
  const texto = (n) => f[n].selectedOptions[0].textContent;
  // no acesso por link, a lista é mais curta e vem antes dos gráficos
  const dela = () => `<section class="cartao" style="margin:1rem 0"><h2>Pedidos</h2>${tabela(['Pedido', '#Total', ''], vendas.filter((v) => ped.has(v.id)).map((v) => `<tr class="${classeLinha(v)}"><td><b>${esc(v.cliente)}</b><br><span class="fraco pequeno">Nº ${v.id} · ${dataBR(v.data)}</span>${v.etapa ? `<br>${etapaHTML(v)}` : ''}${recebHTML(v) ? `<br>${recebHTML(v)}` : ''}</td><td class="n">${reais(v.total_cent)}</td><td class="n"><button data-venda="${v.id}">Ver</button></td></tr>`), 'Nenhuma venda neste período.', 'cartao-simples')}</section>`;
  const pedidos = `<section class="cartao"><h2>Pedidos</h2>${tabela(['Nº', 'Data', 'Cliente', ...(E.vendedor ? [] : ['Vendedor']), 'Pagamento', 'Entrega', '#Total', ''], vendas.filter((v) => ped.has(v.id)).map((v) => `<tr class="${classeLinha(v)}"><td>${v.id}</td><td>${dataBR(v.data)}</td><td>${esc(v.cliente)}</td>${E.vendedor ? '' : `<td>${esc(v.vendedor)}</td>`}<td>${esc(v.pagamento)}${recebHTML(v) ? `<br>${recebHTML(v)}` : ''}</td><td>${etapaHTML(v) || (v.status === 'ok' ? 'Pronta entrega' : '')}</td><td class="n">${reais(v.total_cent)}</td><td class="n"><button data-venda="${v.id}">Ver</button></td></tr>`), 'Nenhuma venda com estes filtros.', 'cartoes')}</section>`;
  $('#res').innerHTML = `<p class="so-impressao">Período: ${dataBR(periodo.de)} a ${dataBR(periodo.ate)}. Vendedor: ${esc(texto('vendedor'))}. Categoria: ${f.categoria ? esc(texto('categoria')) : 'Todas'}. Produto: ${esc(texto('produto'))}. Pagamento: ${esc(texto('pagamento'))}. Recebimento: ${esc(texto('recebimento'))}. Cliente: ${esc(f.cliente.value || 'Todos')}. Bonificação: ${esc(texto('bonus'))}. Situação: ${esc(texto('status'))}.</p>` +
    (L.length ? kpi([['Total vendido', reais(fat)], ['Recebido', reais(soma(L, (l) => (recebida(l.v) ? l.liq : 0)))], ['A receber', reais(soma(L, (l) => (aReceber(l.v) ? l.liq : 0)))], ...(E.vendedor ? [] : [['Lucro', reais(fat - custo)], ['Margem de lucro', pct((fat - custo) / fat)]]), ['Pedidos', new Set(L.map((l) => l.v.id)).size], ['Valor médio por pedido', reais(pagos.size ? Math.round(fat / pagos.size) : 0)], ['Itens vendidos', soma(L, (l) => (l.i.bonificado ? 0 : l.i.qtd))],
      ...(B.length ? [['Itens bonificados', soma(B, (l) => l.i.qtd)], ...(E.vendedor ? [] : [['Custo das bonificações', reais(soma(B, (l) => l.i.custo_cent * l.i.qtd))]])] : [])]) +
    (E.vendedor ? dela() : '') + `<section class="cartao">${grafico(L)}</section><div class="duas">
     ${grupo('Por produto', 'Produto', agrupar(L, (l) => l.i.produto_id || l.i.nome, (l) => l.i.nome))}${categorias().length ? grupo('Por categoria', 'Categoria', agrupar(L, categoriaDaLinha, categoriaDaLinha)) : ''}${E.vendedor ? '' : grupo('Por vendedor', 'Vendedor', agrupar(L, (l) => l.v.vendedor, (l) => l.v.vendedor))}
     ${grupo('Por forma de pagamento', 'Pagamento', agrupar(L, (l) => l.v.pagamento, (l) => l.v.pagamento))}${grupo('Clientes que mais compraram', 'Cliente', agrupar(L, (l) => semAcento(l.v.cliente), (l) => l.v.cliente).slice(0, 10))}</div>` : '') +
    (B.length && !E.vendedor ? `<section class="cartao" style="margin-bottom:1rem"><h2>Bonificações</h2><p class="fraco pequeno" style="margin:-.4rem 0 .6rem">O custo delas já está descontado do lucro. Pelo preço normal, valeriam ${reais(soma(B, (l) => cheio(l.i) * l.i.qtd))}.</p>
      ${tabela(['Data', 'Pedido', 'Quem recebeu', 'Produto', '#Qtd.', '#Custo', '#Preço normal', 'Motivo', 'Vendedor'], B.map(({ v, i }) => `<tr><td>${dataBR(v.data)}</td><td>${v.id}</td><td>${esc(v.cliente)}</td><td>${esc(i.nome)}</td><td class="n">${i.qtd}</td><td class="n">${reais(i.custo_cent * i.qtd)}</td><td class="n">${reais(cheio(i) * i.qtd)}</td><td>${esc(v.motivo_bonificacao)}</td><td>${esc(v.vendedor)}</td></tr>`), '', 'cartoes')}</section>` : '') +
    (!E.vendedor ? pedidos : L.length ? '' : dela());
}
function grafico(L) {
  const d0 = new Date(periodo.de + 'T12:00'), d1 = new Date(periodo.ate + 'T12:00');
  const porMes = (d1 - d0) / 864e5 > 45, g = new Map();
  for (const d = new Date(d0), fim = iso(d1); iso(d) <= fim && g.size < 400;) {
    g.set(porMes ? iso(d).slice(0, 7) : iso(d), 0);
    if (porMes) { d.setDate(1); d.setMonth(d.getMonth() + 1); } else d.setDate(d.getDate() + 1);
  }
  for (const l of L) { const k = porMes ? l.v.data.slice(0, 7) : l.v.data; g.set(k, (g.get(k) || 0) + l.liq); }
  const dados = [...g], max = Math.max(...dados.map((x) => x[1]), 1), r = (k) => (porMes ? dataBR(k) : dataBR(k).slice(0, 5));
  return `<h2>Vendido por ${porMes ? 'mês' : 'dia'} <span class="fraco pequeno">(maior: ${reais(max)})</span></h2><div class="colunas">${dados.map(([k, v]) => `<div class="col" tabindex="0" aria-label="${r(k)}: ${reais(v)}"><i style="height:${100 * v / max}%"></i><em>${r(k)}: ${reais(v)}</em></div>`).join('')}</div>
    <div class="eixo"><span>${r(dados[0][0])}</span>${dados.length > 1 ? `<span>${r(dados.at(-1)[0])}</span>` : ''}</div>`;
}
function mensagemPedido(v) {
  const itens = v.itens.map((i) => `${i.qtd} × ${i.nome}${i.bonificado ? ' (brinde)' : ''}`).join('\n');
  const fim = v.etapa === 'pronto' ? 'Seu pedido está pronto!' : semEstoque(v) ? (v.entrega_prevista ? `Entrega prevista: ${dataBR(v.entrega_prevista)}` : 'Seu pedido entrou na fila de produção. Em breve informo a data de entrega.') : '';
  return `Olá, ${v.cliente}! Aqui é ${v.vendedor}, da Coisas 3D.\n\nSeu pedido nº ${v.id}:\n${itens}\nTotal: ${reais(v.total_cent)}${fim ? `\n\n${fim}` : ''}`;
}
// andamento da encomenda: só a gestão altera
function blocoProducao(v) {
  if (!v.etapa || v.status !== 'ok') return '';
  if (E.vendedor) return `<div>${etapaHTML(v)}</div>`;
  const pend = v.itens.filter((i) => i.a_produzir);
  const etapas = Object.entries(ETAPAS).filter(([k]) => pend.length || k === 'pronto' || k === 'entregue');
  return `<div class="cartao pilha" id="andamento"><div class="grade"><label>Etapa <select name="etapa">${etapas.map(([k, n]) => `<option value="${k}" ${k === v.etapa ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label>Entrega prevista <input type="date" name="entrega" value="${v.entrega_prevista || ''}"></label></div>
    <div id="origem" hidden><b class="pequeno">De onde saíram as peças?</b>${pend.map((i) => { const e = E.produtos.find((p) => p.id === i.produto_id)?.estoque || 0;
    return `<label style="margin-top:.4rem">${i.a_produzir} × ${esc(i.nome)}${i.bonificado ? ' (bonificação)' : ''} <select data-item="${i.id}"><option value="produzido">Produzi para este pedido</option>${!i.personalizado && e >= i.a_produzir ? `<option value="estoque">Separei do estoque (saldo ${e})</option>` : ''}</select></label>`; }).join('')}</div>
    <button type="button" id="salvar-prod">Salvar andamento</button></div>`;
}
function ligarProducao(f, v) {
  const b = $('#salvar-prod', f); if (!b) return;
  const acabou = () => f.etapa.value === 'pronto' || f.etapa.value === 'entregue';
  f.etapa.onchange = () => { $('#origem', f).hidden = !acabou() || !$('[data-item]', f); };
  b.onclick = async () => {
    b.disabled = true; $('.erro', f).textContent = '';
    try {
      await api('PUT', `/vendas/${v.id}/producao`, { etapa: f.etapa.value, entrega_prevista: f.entrega.value || null, data: hoje(), origem: Object.fromEntries($$('[data-item]', f).map((s) => [s.dataset.item, s.value])) });
      $('#dlg').close(); avisar(`Pedido nº ${v.id}: ${ETAPAS[f.etapa.value].toLowerCase()}.`); navegar();
    } catch (e) { $('.erro', f).textContent = e.message; b.disabled = false; }
  };
}
function verVenda(v) {
  const ok = v.status === 'ok', podeCancelar = ok && !E.vendedor; // cancelar é só da gestão
  const f = janela(`<h2>Pedido nº ${v.id}${ok ? '' : ' (cancelado)'}</h2>
    <dl><dt>Data</dt><dd>${dataBR(v.data)}</dd><dt>Cliente</dt><dd>${esc(v.cliente)}</dd><dt>Vendedor</dt><dd>${esc(v.vendedor)}</dd><dt>Pagamento</dt><dd>${esc(v.pagamento)}</dd>${v.orcamento_id && !E.vendedor ? `<dt>Orçamento</dt><dd>Nº ${v.orcamento_id}</dd>` : ''}
    ${v.motivo_bonificacao ? `<dt>Motivo da bonificação</dt><dd>${esc(v.motivo_bonificacao)}</dd>` : ''}${ok ? '' : `<dt>Cancelado porque</dt><dd>${esc(v.motivo_cancelamento)}</dd>`}</dl>
    <table><tbody>${v.itens.map((i) => `<tr><td>${i.qtd} × ${esc(i.nome)}${i.a_produzir && ok ? `<br><span class="zero pequeno">${i.a_produzir} para produzir</span>` : ''}</td>${i.bonificado ? '<td class="n baixo">Bonificação</td>' : `<td class="n">${reais(i.venda_cent * i.qtd)}</td>`}</tr>`).join('')}${v.desconto_cent ? `<tr><td>Desconto</td><td class="n">− ${reais(v.desconto_cent)}</td></tr>` : ''}</tbody></table>
    <div class="total"><span>Total</span><strong class="num">${reais(v.total_cent)}</strong></div>
    ${v.observacao ? `<p class="obs"><b>Observação:</b> ${esc(v.observacao)}</p>` : ''}${v.aviso && semEstoque(v) && !v.entrega_prevista ? `<p class="alerta-prod">${esc(v.aviso)}</p>` : ''}${blocoReceber(v)}${blocoProducao(v)}${v.solicitacao_id ? '<button type="button" id="ver-sol">Ver fotos e medidas da peça</button>' : ''}
    ${ok ? `<a class="botao claro" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(mensagemPedido(v))}">Enviar ao cliente no WhatsApp</a>` : ''}
    ${podeCancelar ? '<label class="motivo" hidden>Motivo do cancelamento <input name="motivo" maxlength="200"></label>' : ''}
    <p class="erro" role="alert"></p><div class="acoes"><button type="button" data-fechar>Fechar</button>${podeCancelar ? '<button type="button" id="corrigir">Corrigir dados</button><button class="perigo">Cancelar pedido</button>' : !ok && !E.vendedor ? '<button type="button" class="perigo" id="apagar">Era teste: apagar</button>' : ''}</div>`, async (f) => {
    const l = $('.motivo', f);
    if (l.hidden) { l.hidden = false; $('.perigo', f).textContent = 'Confirmar cancelamento'; setTimeout(() => f.motivo.focus()); throw new Error('As peças que saíram do estoque voltam para ele.'); }
    if (!f.motivo.value.trim()) throw new Error('Informe o motivo.');
    await api('POST', `/vendas/${v.id}/cancelar`, { motivo: f.motivo.value, data: hoje() });
    avisar(`Pedido nº ${v.id} cancelado.`); navegar();
  });
  ligarReceber(f, v); ligarProducao(f, v);
  if (podeCancelar) $('#corrigir', f).onclick = () => { $('#dlg').close(); corrigirVenda(v); };
  if (!ok && !E.vendedor) $('#apagar', f).onclick = () => { $('#dlg').close(); apagarRegistro('vendas', v.id, 'o pedido'); };
  if (v.solicitacao_id) $('#ver-sol', f).onclick = () => { $('#dlg').close(); verSolicitacao(v.solicitacao_id); };
  if (!podeCancelar) f.onsubmit = (ev) => { ev.preventDefault(); $('#dlg').close(); };
}

// conserta o que foi lançado errado; produtos e quantidades mexem no estoque, então ficam de fora
function corrigirVenda(v) {
  const paga = v.subtotal_cent > 0;
  const f = janela(`<h2>Corrigir o pedido nº ${v.id}</h2>
    <label>Cliente <input name="cliente" maxlength="120" list="clientes" autocomplete="off" required value="${esc(v.cliente)}"></label><datalist id="clientes">${E.clientes.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
    <fieldset><legend>Vendedor</legend>${opcoesRadio('vendedor', E.vendedores, v.vendedor)}</fieldset>
    <label>Data da venda <input type="date" name="data" required value="${v.data}"></label>
    ${paga ? `<fieldset><legend>Forma de pagamento</legend>${opcoesRadio('pagamento', E.pagamentos, v.pagamento)}</fieldset><label>Desconto (R$) <input name="desconto" inputmode="decimal" placeholder="0,00" value="${v.desconto_cent ? decimal(v.desconto_cent) : ''}"></label>
    <div class="total"><span>Total</span><strong class="num" id="novo-total">${reais(v.total_cent)}</strong></div>` : ''}
    <label>Observação (opcional) <textarea name="observacao" rows="2" maxlength="1000">${esc(v.observacao)}</textarea></label>
    <p class="fraco pequeno" style="margin:0">Se já foi pago ou não, corrija em Recebimento, dentro do pedido. Para trocar produtos ou quantidades, cancele o pedido e lance de novo: as peças voltam para o estoque.</p>${acoes('Salvar correção')}`, async (f) => {
    const desconto_cent = paga ? centavos(f.desconto.value) : 0;
    if (isNaN(desconto_cent)) throw new Error('Desconto inválido.');
    if (desconto_cent > v.subtotal_cent) throw new Error('O desconto é maior que o pedido.');
    if (!f.cliente.value.trim()) throw new Error('Informe o nome do cliente.');
    if (!f.data.value) throw new Error('Informe a data da venda.');
    await api('PUT', `/vendas/${v.id}`, { cliente: f.cliente.value.trim(), vendedor: $('[name=vendedor]:checked', f).value, data: f.data.value, pagamento: $('[name=pagamento]:checked', f)?.value, desconto_cent, observacao: f.observacao.value.trim() });
    avisar(`Pedido nº ${v.id} corrigido.`); navegar();
  });
  if (paga) f.desconto.oninput = () => { const d = centavos(f.desconto.value); $('#novo-total', f).textContent = isNaN(d) || d > v.subtotal_cent ? 'R$ --' : reais(v.subtotal_cent - d); };
}

// ---------- estoque ----------
function telaEstoque() {
  $('#tela').innerHTML = `<div class="topo"><h1>Estoque</h1><button id="novo" class="principal nao-imprimir">Cadastrar produto</button><button id="mov" class="nao-imprimir">Entrada ou saída</button><button id="cats" class="nao-imprimir">Categorias</button><button id="importar" class="nao-imprimir">Importar planilha</button>${botoesRelatorio}</div>
  <form id="filtros" class="cartao grade nao-imprimir"><label>Buscar <input type="search" name="busca" placeholder="Código ou nome"></label>
  <label>Mostrar <select name="ver"><option value="ativos">À venda</option><option value="baixo">Estoque baixo ou zerado</option><option value="fim">Com data fim</option><option value="">Todos</option></select></label>${campoCatLista()}${campoOrdem()}</form><div id="res"></div>`;
  $('#filtros').oninput = (ev) => { if (ev.target.name === 'ordem') mudarOrdem(ev.target.value); if (ev.target.name === 'categoria') catAtual = ev.target.value; mostrarEstoque(); }; $('#filtros').onsubmit = (ev) => ev.preventDefault();
  $('#novo').onclick = () => editarProduto(); $('#mov').onclick = () => movimentar(); $('#importar').onclick = importar; $('#cats').onclick = gerirCategorias;
  $('#imprimir').onclick = () => print();
  $('#csv').onclick = () => baixarCSV(`estoque_${hoje()}.csv`, [['Código', 'Nome', 'Categoria', 'Custo', 'Venda', 'Quantidade', 'Mínimo', 'Altura (mm)', 'Largura (mm)', 'Profundidade (mm)', 'Data fim', 'Personalizado', 'Para produzir', 'Total em custo', 'Total em venda'],
    ...estoqueFiltrado().map((p) => [p.codigo, p.nome, nomeCategoria(p), decimal(p.custo_cent), decimal(p.venda_cent), p.estoque, p.minimo, medida(p.altura), medida(p.largura), medida(p.espessura), p.data_fim ? dataBR(p.data_fim) : '', p.personalizado ? 'Sim' : 'Não', p.encomendadas, decimal(p.custo_cent * p.estoque), decimal(p.venda_cent * p.estoque)])]);
  $('#tela').onclick = (ev) => {
    const b = ev.target.closest('[data-ed],[data-mv],[data-ex],[data-fim]'); if (!b) return;
    const p = E.produtos.find((x) => x.id === +(b.dataset.ex || b.dataset.fim));
    if (b.dataset.ex) excluir(p); else if (b.dataset.fim) dataFim(p); else if (b.dataset.ed) editarProduto(E.produtos.find((p) => p.id === +b.dataset.ed)); else movimentar(+b.dataset.mv);
  };
  mostrarEstoque();
}
// fotos extras e vídeos têm um limite no banco gratuito
function medidorEspaco() {
  if (!E.espaco) return '';
  const { usado, limite } = E.espaco, x = usado / limite, mb = (n) => (n / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: n < 10485760 ? 1 : 0 });
  return `<div class="espaco nao-imprimir ${x >= 0.95 ? 'cheio' : x >= 0.8 ? 'quase' : ''}"><span><b>Fotos e vídeos:</b> ${mb(usado)} de ${mb(limite)} MB</span><i role="img" aria-label="${pct(x)} do espaço usado"><b style="width:${Math.min(100, 100 * x)}%"></b></i><span class="fraco">${x >= 0.95 ? 'Espaço no fim: apague vídeos que não usa mais.' : `Restam ${mb(Math.max(0, limite - usado))} MB`}</span></div>`;
}
const baixo = (p) => !p.personalizado && p.estoque <= p.minimo;
function estoqueFiltrado() {
  const f = $('#filtros'), t = semAcento(f.busca.value.trim()), ver = f.ver.value;
  return ordenar(E.produtos.filter((p) => (ver === 'fim' ? p.data_fim : !ver || aVenda(p)) && naCategoria(p, catAtual) && (ver !== 'baixo' || baixo(p)) && (!t || semAcento(p.nome).includes(t) || String(p.codigo).includes(t))));
}
function mostrarEstoque() {
  const l = estoqueFiltrado(), c = soma(l, (p) => p.custo_cent * p.estoque), v = soma(l, (p) => p.venda_cent * p.estoque);
  $('#res').innerHTML = `<p class="so-impressao">Posição em ${dataBR(hoje())}${catAtual ? `. Categoria: ${esc($('#filtros').categoria.selectedOptions[0].textContent)}` : ''}</p>` + kpi([['Produtos', l.length], ['Peças em estoque', soma(l, (p) => p.estoque)], ['Valor em custo', reais(c)], ['Valor em venda', reais(v)], ['Baixo ou zerado', l.filter(baixo).length], ['Peças encomendadas', soma(l, (p) => p.encomendadas)]]) + medidorEspaco() +
    `<section class="cartao fichas">${tabela(['', 'Código', 'Produto', '#Custo', '#Venda', '#Margem', '#Saldo', ''], l.map((p) => `<tr><td class="cf">${fotoAbre(p)}</td><td>${p.codigo}</td><td>${esc(p.nome)}${nomeCategoria(p) ? `<br><span class="etiqueta">${esc(nomeCategoria(p))}</span>` : ''}${tamanho(p) ? `<br><span class="fraco pequeno">${tamanho(p)}</span>` : ''}${p.data_fim ? `<br><span class="zero pequeno">${aVenda(p) ? 'Sai de venda em' : 'Fora de venda desde'} ${dataBR(p.data_fim)}</span>` : ''}<br>${botaoDetalhes(p)}</td><td class="n">${reais(p.custo_cent)}</td><td class="n">${reais(p.venda_cent)}</td><td class="n">${pct((p.venda_cent - p.custo_cent) / p.venda_cent)}</td><td class="n">${p.personalizado ? 'Por<br>encomenda' : `<b>${p.estoque}</b>`}${p.encomendadas ? `<br><span class="pequeno zero">${p.encomendadas} para produzir</span>` : ''}${baixo(p) ? `<br><span class="pequeno ${classeSaldo(p)}">${p.estoque ? 'Baixo' : 'Zerado'}</span>` : ''}</td><td class="n">${p.personalizado ? '' : `<button data-mv="${p.id}">Movimentar</button> `}<button data-ed="${p.id}">Editar</button> ${p.tem_venda || p.data_fim ? `<button data-fim="${p.id}">Data fim</button>` : ''}${p.tem_venda ? '' : ` <button class="perigo" data-ex="${p.id}">Excluir</button>`}</td></tr>`), 'Nenhum produto aqui.')}</section>`;
}
// ordem da lista de produtos: a mesma em Vender e Estoque, lembrada em cada aparelho
const ORDENS = { az: 'Nome: A a Z', za: 'Nome: Z a A', cres: 'Código: crescente', decr: 'Código: decrescente' };
let ordem = 'az';
try { const o = localStorage.getItem('c3d-ordem'); if (ORDENS[o]) ordem = o; } catch { /* navegador sem armazenamento */ }
const campoOrdem = () => `<label>Ordenar por <select name="ordem">${Object.entries(ORDENS).map(([v, n]) => `<option value="${v}" ${v === ordem ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
function mudarOrdem(v) { ordem = v; try { localStorage.setItem('c3d-ordem', v); } catch { /* idem */ } }
const ordenar = (l) => {
  const nome = (x, y) => x.nome.localeCompare(y.nome, 'pt-BR', { numeric: true, sensitivity: 'base' }) || x.codigo - y.codigo;
  return [...l].sort({ az: nome, za: (x, y) => nome(y, x), cres: (x, y) => x.codigo - y.codigo, decr: (x, y) => y.codigo - x.codigo }[ordem]);
};
const medida = (v) => (v ? String(v).replace('.', ',') : '');
function lerMedida(v, nome) {
  const n = Number(String(v ?? '').trim().replace(',', '.'));
  if (!String(v ?? '').trim()) return null;
  if (!(n > 0)) throw new Error(`${nome}: valor inválido.`);
  return n;
}
function excluir(p) {
  janela(`<h2>Excluir este produto?</h2><p style="margin:0"><b>${esc(p.nome)}</b> (código ${p.codigo}) será apagado, junto com as fotos, os vídeos e as entradas e saídas dele${p.estoque ? `, inclusive as ${p.estoque} peças em estoque` : ''}. Não dá para desfazer.</p>
    <p class="fraco pequeno" style="margin:0">Só é possível porque ele nunca foi vendido nem bonificado.</p><p class="erro" role="alert"></p><div class="acoes"><button type="button" data-fechar>Voltar</button><button class="perigo">Sim, excluir</button></div>`, async () => {
    await api('POST', `/produtos/${p.id}/excluir`, {});
    avisar(`${p.nome} foi excluído.`); navegar();
  });
}
function dataFim(p) {
  const f = janela(`<h2>Data fim</h2><p style="margin:0"><b>${esc(p.nome)}</b> (código ${p.codigo})</p>
    <label>Não vender mais a partir de <input type="date" name="fim" value="${p.data_fim || hoje()}" required></label>
    <p class="fraco pequeno" style="margin:0">O produto sai da tela de venda nesse dia. O saldo, o histórico e os relatórios continuam guardados.</p>
    <p class="erro" role="alert"></p><div class="acoes"><button type="button" data-fechar>Voltar</button>${p.data_fim ? '<button type="button" id="voltar">Tirar data fim e voltar a vender</button>' : ''}<button class="principal">Salvar data fim</button></div>`, async (f) => {
    await api('PUT', `/produtos/${p.id}/data-fim`, { data_fim: f.fim.value }); avisar('Data fim salva.'); navegar();
  });
  if (p.data_fim) $('#voltar', f).onclick = async () => {
    try { await api('PUT', `/produtos/${p.id}/data-fim`, { data_fim: null }); $('#dlg').close(); avisar(`${p.nome} voltou a ser vendido.`); navegar(); } catch (e) { $('.erro', f).textContent = e.message; }
  };
}
// Reduz a foto no aparelho antes de enviar, para ficar leve
async function prepararFoto(arq, lado = 900, ladoMini = 0, comCapa = false) { // ladoMini: miniatura inteira, sem cortar
  let b; try { b = await createImageBitmap(arq); } catch { throw new Error('Não consegui abrir esta imagem. Use JPG ou PNG.'); }
  const gerar = (w, h, sx, sy, sw, sh, q) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(b, sx, sy, sw, sh, 0, 0, w, h);
    return c.toDataURL('image/jpeg', q);
  };
  const k = Math.min(1, lado / Math.max(b.width, b.height)), l = Math.min(b.width, b.height);
  const inteira = (k, q) => gerar(Math.max(1, Math.round(b.width * k)), Math.max(1, Math.round(b.height * k)), 0, 0, b.width, b.height, q);
  let imagem, mini, q = 0.82; do { imagem = inteira(k, q); q -= 0.12; } while (imagem.length > 890000 && q > 0.2);
  if (!ladoMini) mini = gerar(144, 144, (b.width - l) / 2, (b.height - l) / 2, l, l, 0.75);
  else { q = 0.75; do { mini = inteira(Math.min(1, ladoMini / Math.max(b.width, b.height)), q); q -= 0.15; } while (mini.length > 60000 && q > 0.1); }
  if (!comCapa) return { imagem, mini };
  let capa; q = 0.75; do { capa = inteira(Math.min(1, 600 / Math.max(b.width, b.height)), q); q -= 0.12; } while (capa.length > 110000 && q > 0.1); // para a vitrine
  return { imagem, mini, capa };
}
function lerInteiro(v, nome) { const s = String(v).trim(); if (!/^\d+$/.test(s)) throw new Error(`${nome}: use só números inteiros.`); return Number(s); }
function lerDinheiro(v, nome) { const c = centavos(v); if (!String(v).trim() || isNaN(c)) throw new Error(`${nome}: valor inválido.`); return c; }
function editarProduto(p, ini = {}) { // ini: valores sugeridos pela calculadora
  const base = p || ini;
  let salvo = p?.id, midias; // salvo: se um vídeo falhar depois de gravar o produto, Salvar de novo só continua o envio
  let nova; // undefined: não mexe; null: tira; objeto: foto nova
  const f = janela(`<h2>${p ? 'Editar produto' : 'Cadastrar produto'}</h2>
    <label>Código (só números) <input name="codigo" inputmode="numeric" required value="${base.codigo ?? ''}"></label>
    <label>Nome <input name="nome" maxlength="120" required value="${esc(base.nome)}"></label>
    <div class="grade"><label>Custo de produção (R$) <input name="custo" inputmode="decimal" required value="${base.nome ? decimal(base.custo_cent) : ''}"></label>
    <label>Valor de venda (R$) <input name="venda" inputmode="decimal" required value="${base.nome ? decimal(base.venda_cent) : ''}"></label></div>
    <label>Categoria <select name="categoria"><option value="">Sem categoria</option>${categorias().map((c) => `<option value="${c.id}" ${(p ? p.categoria_id === c.id : String(c.id) === catAtual) ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></label>
    ${categorias().length ? '' : '<p class="fraco pequeno" style="margin:0">Para criar categorias, use o botão Categorias na tela Estoque.</p>'}
    <label>Como é vendido <select name="personalizado"><option value="">Normal: usa o estoque; se faltar, entra na produção</option><option value="1" ${p?.personalizado ? 'selected' : ''}>Personalizado: sempre feito por encomenda</option></select></label>
    <label class="caixa"><input type="checkbox" name="loja" ${p && !p.loja ? '' : 'checked'}> Mostrar na vitrine dos clientes</label>
    <div class="grade" id="c-saldo" ${p?.personalizado ? 'hidden' : ''}>${p ? '' : '<label>Quantidade em estoque <input name="estoque" inputmode="numeric" value="0"></label>'}
    <label>Avisar quando chegar a <input name="minimo" inputmode="numeric" value="${p ? p.minimo : 0}"></label></div>
    <fieldset><legend>Tamanho em milímetros (opcional)</legend><div class="grade tres"><label>Altura <input name="altura" inputmode="decimal" value="${medida(base.altura)}"></label><label>Largura <input name="largura" inputmode="decimal" value="${medida(base.largura)}"></label><label>Profundidade <input name="espessura" inputmode="decimal" value="${medida(base.espessura)}"></label></div></fieldset>
    <div class="campo-foto"><span id="previa">${p ? foto(p) : '<span class="mini"></span>'}</span><div><label>Foto principal (opcional) <input type="file" name="foto" accept="image/*"></label><button type="button" class="texto" id="tirar" ${p?.imagem_em ? '' : 'hidden'}>Tirar foto do cadastro</button></div></div>
    ${campoMidias}
    ${p ? `${p.personalizado ? '' : `<p class="fraco pequeno" style="margin:0">Saldo atual: ${p.estoque}. Para mudar, use Movimentar.</p>`}<label>Data fim: não vender a partir de (vazio = sem data fim) <input type="date" name="fim" value="${p.data_fim || ''}"></label>` : ''}${acoes('Salvar')}`, async (f) => {
    if (nova instanceof Promise) nova = await nova;
    await midias.pronto();
    const c = { codigo: lerInteiro(f.codigo.value, 'Código'), nome: f.nome.value, custo_cent: lerDinheiro(f.custo.value, 'Custo'), venda_cent: lerDinheiro(f.venda.value, 'Venda'), minimo: lerInteiro(f.minimo.value, 'Aviso'),
      altura: lerMedida(f.altura.value, 'Altura'), largura: lerMedida(f.largura.value, 'Largura'), espessura: lerMedida(f.espessura.value, 'Profundidade'), personalizado: !!f.personalizado.value, loja: f.loja.checked, categoria_id: f.categoria.value ? +f.categoria.value : null, imagem: nova };
    if (salvo) await api('PUT', `/produtos/${salvo}`, { ...c, data_fim: (p && f.fim.value) || null }, 90000); // a foto pode demorar em internet fraca
    else salvo = (await api('POST', '/produtos', { ...c, estoque: lerInteiro(f.estoque.value, 'Quantidade'), data: hoje() }, 90000)).id;
    try { await midias.salvar(salvo); } catch (e) { navegar(); throw new Error(`O produto foi salvo, mas o envio das fotos e vídeos parou. ${e.message} Toque em Salvar para continuar.`); }
    avisar('Produto salvo.'); navegar();
  });
  midias = ligarMidias(f, p);
  f.personalizado.onchange = () => { $('#c-saldo', f).hidden = !!f.personalizado.value; };
  const previa = (src) => { $('#previa', f).innerHTML = src ? `<img class="mini" src="${src}" alt="Prévia da foto">` : '<span class="mini"></span>'; $('#tirar', f).hidden = !src; };
  f.foto.onchange = async () => {
    const arq = f.foto.files[0]; if (!arq) return;
    $('.erro', f).textContent = '';
    const minha = prepararFoto(arq, 1400, 0, true); minha.catch(() => {}); nova = minha;
    try { const r = await minha; if (nova === minha) nova = r; previa(r.mini); } catch (e) { nova = undefined; f.foto.value = ''; $('.erro', f).textContent = e.message; }
  };
  $('#tirar', f).onclick = () => { nova = p?.imagem_em ? null : undefined; f.foto.value = ''; previa(''); };
}
function movimentar(id) {
  const lista = E.produtos.filter((p) => !p.personalizado && (aVenda(p) || p.id === id));
  if (!lista.length) { avisar('Cadastre um produto primeiro.'); return; }
  let chave = '', envio = ''; // o mesmo lançamento reenviado não soma de novo
  const f = janela(`<h2>Movimentar estoque</h2>
    <label>Produto <select name="produto">${lista.map((p) => `<option value="${p.id}" ${p.id === id ? 'selected' : ''}>${p.codigo} - ${esc(p.nome)} (saldo ${p.estoque})</option>`).join('')}</select></label>
    <label>O que aconteceu <select name="tipo"><option value="entrada">Entrada: produzi ou recebi peças</option><option value="saida">Saída sem venda: perda, uso próprio</option><option value="contagem">Contagem: corrigir o saldo</option></select></label>
    <label><span id="rot">Quantidade que entrou</span> <input name="qtd" inputmode="numeric" required></label>
    <label>Data <input type="date" name="data" value="${hoje()}" required></label>
    <label>Observação (opcional) <input name="motivo" maxlength="200"></label>${acoes('Gravar')}`, async (f) => {
    const c = { produto_id: +f.produto.value, tipo: f.tipo.value, qtd: lerInteiro(f.qtd.value, 'Quantidade'), data: f.data.value, motivo: f.motivo.value };
    if (JSON.stringify(c) !== envio) { envio = JSON.stringify(c); chave = crypto.randomUUID(); }
    await api('POST', '/movimentos', { ...c, chave });
    const enc = f.tipo.value === 'entrada' && lista.find((p) => p.id === +f.produto.value)?.encomendadas;
    avisar(enc ? `Estoque atualizado. Há ${enc} ${enc > 1 ? 'peças encomendadas' : 'peça encomendada'} deste produto: veja em Vendas.` : 'Estoque atualizado.'); navegar();
  });
  f.tipo.onchange = () => { $('#rot').textContent = { entrada: 'Quantidade que entrou', saida: 'Quantidade que saiu', contagem: 'Quantidade contada agora' }[f.tipo.value]; };
}
function lerCSV(t) {
  t = t.replace(/^\ufeff/, '');
  const sep = (t.split('\n')[0].match(/;/g) || []).length ? ';' : ',';
  const linhas = [[]]; let c = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const x = t[i];
    if (q) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; }
    else if (x === '"') q = true;
    else if (x === sep) { linhas.at(-1).push(c); c = ''; }
    else if (x === '\n') { linhas.at(-1).push(c); c = ''; linhas.push([]); }
    else if (x !== '\r') c += x;
  }
  linhas.at(-1).push(c);
  return linhas.filter((l) => l.some((v) => v.trim()));
}
function importar() {
  janela(`<h2>Importar produtos</h2><p style="margin:0">Arquivo CSV com as colunas, nesta ordem: Código; Nome; Custo; Venda; Quantidade; Mínimo; Altura; Largura; Profundidade. As quatro últimas podem faltar. A primeira linha é o título.</p>
    <p class="fraco pequeno" style="margin:0">Só cadastra produtos novos. Códigos que já existem não são alterados.</p>
    <label>Arquivo <input type="file" name="arq" accept=".csv,text/csv" required></label>${acoes('Importar')}`, async (f) => {
    const buf = await f.arq.files[0].arrayBuffer(); let t;
    try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { t = new TextDecoder('windows-1252').decode(buf); }
    const erros = []; let n = 0;
    for (const [i, l] of lerCSV(t).slice(1).entries()) {
      try {
        await api('POST', '/produtos', { codigo: lerInteiro(l[0], 'Código'), nome: l[1], custo_cent: lerDinheiro(l[2], 'Custo'), venda_cent: lerDinheiro(l[3], 'Venda'), estoque: lerInteiro(l[4] || '0', 'Quantidade'), minimo: lerInteiro(l[5] || '0', 'Mínimo'), altura: lerMedida(l[6], 'Altura'), largura: lerMedida(l[7], 'Largura'), espessura: lerMedida(l[8], 'Profundidade'), data: hoje() });
        n++;
      } catch (e) { if (!token) throw e; erros.push(`Linha ${i + 2}: ${e.message}`); }
    }
    navegar();
    if (erros.length) throw new Error(`${n} cadastrados. ${erros.slice(0, 5).join(' ')}${erros.length > 5 ? ` E mais ${erros.length - 5}.` : ''}`);
    avisar(`${n} produtos cadastrados.`);
  });
}

// ---------- movimentos ----------
let movs = [];
const TIPOS = { entrada: 'Entrada', saida: 'Saída', ajuste: 'Contagem', venda: 'Venda', bonificacao: 'Bonificação', producao: 'Produção', cancelamento: 'Venda cancelada' };
function telaMovimentos() {
  $('#tela').innerHTML = `<div class="topo"><h1>Entradas e saídas</h1>${botoesRelatorio}</div>
  <form id="filtros" class="cartao grade nao-imprimir">${camposPeriodo()}${campoCategoria()}<label>Produto <select name="produto">${produtosOpc()}</select></label>
  <label>Tipo <select name="tipo">${opcoes(Object.entries(TIPOS), 'Todos')}</select></label></form><div id="res"><p class="vazio">Carregando...</p></div>`;
  $('#tela').onclick = null;
  $('#imprimir').onclick = () => print();
  $('#csv').onclick = () => baixarCSV(`movimentos_${periodo.de}_a_${periodo.ate}.csv`, [['Data', 'Código', 'Produto', 'Tipo', 'Quantidade', 'Saldo após', 'Pedido', 'Observação'],
    ...movsFiltrados().map((m) => [dataBR(m.data), m.codigo, m.nome, TIPOS[m.tipo], m.qtd, m.saldo, m.venda_id || '', m.motivo])]);
  ligarFiltros($('#filtros'), async () => { movs = (await api('GET', `/movimentos?de=${periodo.de}&ate=${periodo.ate}`)).movimentos; }, mostrarMovs);
}
const movsFiltrados = () => { const f = $('#filtros'); return movs.filter((m) => (!f.produto.value || m.produto_id === +f.produto.value) && naCategoria(porId(m.produto_id), f.categoria?.value) && (!f.tipo.value || m.tipo === f.tipo.value)); };
function mostrarMovs() {
  const l = movsFiltrados(), ent = soma(l, (m) => Math.max(m.qtd, 0)), sai = -soma(l, (m) => Math.min(m.qtd, 0));
  $('#res').innerHTML = `<p class="so-impressao">Período: ${dataBR(periodo.de)} a ${dataBR(periodo.ate)}</p>` + kpi([['Peças que entraram', ent], ['Peças que saíram', sai], ['Entradas menos saídas', ent - sai], ['Movimentos', l.length]]) +
    `<section class="cartao">${tabela(['Data', 'Produto', 'Tipo', '#Quantidade', '#Saldo após', 'Observação'], l.map((m) => `<tr><td>${dataBR(m.data)}</td><td>${esc(m.nome)}<br><span class="fraco pequeno">Cód. ${m.codigo}</span></td><td>${TIPOS[m.tipo]}${m.venda_id ? ` <span class="fraco">nº ${m.venda_id}</span>` : ''}</td><td class="n">${m.qtd > 0 ? '+' : '−'}${Math.abs(m.qtd)}</td><td class="n">${m.saldo}</td><td>${esc(m.motivo)}</td></tr>`), 'Nenhum movimento neste período.', 'cartoes')}</section>`;
}

// ---------- início (chamado pelo index.html depois de carregar tudo) ----------
function iniciar() {
  if (typeof mostrarConvite === 'function') mostrarConvite();
  // página antiga guardada no aparelho, sem os arquivos novos: busca a página atual
  if (typeof telaOrcamentos === 'undefined' || typeof mostrarTeste === 'undefined' || typeof gerirCategorias === 'undefined' || typeof verDetalhes === 'undefined' || typeof renovarAvisos === 'undefined' || typeof mostrarLoja === 'undefined') { location.replace(`${location.pathname}?v=${Date.now()}${location.hash}`); return; }
  if (!token) { sair(); return; }
  abrir().catch((e) => { if (token) { $('#app').hidden = false; $('#tela').innerHTML = `<p class="erro">${esc(e.message)}</p><button onclick="location.reload()">Tentar de novo</button>`; } });
}
