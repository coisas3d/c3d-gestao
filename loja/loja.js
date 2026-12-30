'use strict';
// Vitrine da Coisas 3D: o cliente escolhe, envia o pedido e acompanha. A venda só existe depois que a loja confirma.
const API = String(window.C3D_API || '').replace(/\/+$/, '') + '/loja', ZAP = '5537998553222';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const reais = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const semAcento = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const dataBR = (s) => s.split('-').reverse().join('/');
const zapLink = (t) => `https://wa.me/${ZAP}?text=${encodeURIComponent(t)}`;
const memoria = {
  ler(k, v) { try { return JSON.parse(localStorage.getItem('c3d-loja-' + k)) ?? v; } catch { return v; } },
  por(k, v) { try { localStorage.setItem('c3d-loja-' + k, JSON.stringify(v)); } catch { /* sem armazenamento: vale só enquanto a página estiver aberta */ } },
};
const medidas = (p) => [['Altura', p.altura], ['Largura', p.largura], ['Profundidade', p.espessura]].filter((x) => x[1]).map(([n, v]) => [n, `${String(v).replace('.', ',')} mm`]);

// quem mandou o link: .../loja/?v=teresinha
const indicou = new URLSearchParams(location.search).get('v');
if (indicou && /^[a-z]{2,20}$/i.test(indicou)) memoria.por('v', indicou.toLowerCase());

let produtos = [], categorias = [], filtro = { cat: '', texto: '' };
let itens = new Map(memoria.ler('itens', []).filter((x) => Array.isArray(x) && x[1]?.q > 0)); // id -> { q, detalhe }
let chave = memoria.ler('chave', '');
const porId = (id) => produtos.find((p) => p.id === id);
const lista = () => [...itens].map(([id, i]) => ({ p: porId(id), ...i })).filter((x) => x.p);
const total = () => lista().reduce((a, x) => a + x.p.venda_cent * x.q, 0), pecas = () => lista().reduce((a, x) => a + x.q, 0);

async function api(rota, corpo, espera = 25000) {
  let r;
  try { r = await fetch(API + rota, { method: corpo ? 'POST' : 'GET', ...(corpo ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : {}), signal: AbortSignal.timeout(espera) }); } catch { throw new Error('Sem conexão. Confira a internet e tente de novo.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.erro || 'Não consegui carregar agora. Tente de novo.'), { status: r.status });
  return d;
}
let relogio;
function avisar(t) { $('#aviso').textContent = t; clearTimeout(relogio); relogio = setTimeout(() => { $('#aviso').textContent = ''; }, 3500); }
const capa = (p) => `${API}/produtos/${p.id}/capa?v=${encodeURIComponent(p.imagem_em)}`;
const situacao = (p) => (p.pronta ? '<span class="pronta">Pronta entrega</span>' : `<span class="enc">${p.personalizado ? 'Personalizada, sob encomenda' : 'Sob encomenda'}</span>`);

// ---------- pedido em montagem ----------
function mudar(id, q) {
  const antes = itens.get(id);
  if (q < 1) itens.delete(id); else itens.set(id, { detalhe: '', ...antes, q: Math.min(q, 500) });
  guardar(); $$(`[data-mais="${id}"]`).forEach((e) => { e.innerHTML = botoes(id); });
}
function guardar() { chave = ''; memoria.por('chave', ''); memoria.por('itens', [...itens]); mostrarBarra(); }
const botoes = (id) => { const q = itens.get(id)?.q || 0, n = esc(porId(id)?.nome); return q ? `<div class="qtd"><button type="button" data-q="-1" data-id="${id}" aria-label="Tirar uma: ${n}">−</button><b class="num" aria-label="${q} no pedido">${q}</b><button type="button" data-q="1" data-id="${id}" aria-label="Mais uma: ${n}">+</button></div>` : `<button type="button" data-q="1" data-id="${id}">Adicionar</button>`; };
function mostrarBarra() {
  const n = pecas(), b = $('#barra');
  b.hidden = !n || /^#pedido=/.test(location.hash);
  b.innerHTML = `<span>${n} ${n > 1 ? 'peças' : 'peça'}<br><strong class="num">${reais(total())}</strong></span><button type="button" class="principal" id="ver-pedido">Ver pedido</button>`;
}
document.addEventListener('click', (ev) => {
  const q = ev.target.closest('[data-q]'); if (q) { const id = +q.dataset.id; mudar(id, (itens.get(id)?.q || 0) + +q.dataset.q); if (q.closest('.linha-pedido')) desenharPedido(); return; }
  const p = ev.target.closest('[data-produto]'); if (p) { location.hash = 'produto-' + p.dataset.produto; return; }
  if (ev.target.closest('#ver-pedido')) location.hash = 'meu-pedido';
});

// ---------- vitrine ----------
function cubo() { // o cubo C3 da marca, impresso camada por camada
  const H = 24, X = 34, M = 170, R = 306, D = 78; let s = '';
  const y = (k, x) => 372 - k * 9.6 + D * (1 - Math.abs(x - M) / (M - X));
  const t = (k, a, b, cor) => { s += `<path d="M${a} ${y(k, a).toFixed(1)}L${b} ${y(k, b).toFixed(1)}" stroke="${cor}" style="--n:${Math.hypot(b - a, y(k, b) - y(k, a)).toFixed(0)};--t:${k * 38}ms"/>`; };
  for (let k = 0; k < H; k++) { const c = k < 6 || k > 17, m = k > 9 && k < 14; t(k, X, c ? M - 5 : X + 56, '#fff'); t(k, c ? M + 5 : m ? M + 45 : R - 56, R, '#ff6600'); }
  for (let j = 0; j < 4; j++) s += `<path d="M${X + 8 + j * 15} ${138 - j * .4}L${M} ${60 + j * 8.6}L${R - 8 - j * 15} ${138 - j * .4}" stroke="#fff" style="--n:330;--t:${(H + j) * 38}ms"/>`;
  return `<svg viewBox="20 45 300 420" fill="none" stroke-width="5.600" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${s}</svg>`;
}
function telaVitrine() {
  if ($('.grade')) return;
  $('#tela').innerHTML = `<section class="abre"><div><div><h1>Sua ideia. Nossa impressão.</h1><p>Escolha as peças e envie o pedido. Pagamento e entrega a gente combina pelo WhatsApp.</p></div>${cubo()}</div></section>
  <div class="miolo"><div class="filtros"><input type="search" id="busca" placeholder="Buscar uma peça" aria-label="Buscar uma peça" value="${esc(filtro.texto)}">
    ${categorias.length ? `<div class="cats" role="group" aria-label="Categorias">${[{ id: '', nome: 'Tudo' }, ...categorias].map((c) => `<button type="button" data-cat="${c.id}" aria-pressed="${String(c.id) === filtro.cat}">${esc(c.nome)}</button>`).join('')}</div>` : ''}</div>
  <ul class="grade" id="grade"></ul></div>`;
  $('#busca').oninput = (ev) => { filtro.texto = ev.target.value; desenharGrade(); };
  if ($('.cats')) $('.cats').onclick = (ev) => {
    const b = ev.target.closest('[data-cat]'); if (!b) return;
    filtro.cat = b.dataset.cat; $$('.cats button').forEach((x) => x.setAttribute('aria-pressed', x === b)); desenharGrade();
    const y = $('.miolo').offsetTop - 60; if (scrollY > y) scrollTo(0, y);
  };
  desenharGrade();
}
function desenharGrade() {
  const t = semAcento(filtro.texto.trim());
  const l = produtos.filter((p) => (!filtro.cat || String(p.categoria_id) === filtro.cat) && (!t || semAcento(p.nome).includes(t)));
  $('#grade').innerHTML = (l.map((p) => `<li><button type="button" class="cartao" data-produto="${p.codigo}"><span class="quadro">${p.imagem_em ? `<img src="${capa(p)}" alt="" loading="lazy" decoding="async">` : `<span class="sem">${p.personalizado ? 'Feita com a sua foto ou ideia' : 'Foto em breve'}</span>`}${p.video ? '<i class="play" title="Tem vídeo"></i>' : ''}</span><b>${esc(p.nome)}</b><span class="preco num">${reais(p.venda_cent)}</span><span class="pequeno">${situacao(p)}</span></button><div class="mais" data-mais="${p.id}">${botoes(p.id)}</div></li>`).join('') || '<li class="vazio" style="grid-column:1/-1">Nenhuma peça encontrada.</li>')
    + `<li class="sua"><h2>Quer uma peça só sua?</h2><p>Estátua, troféu, lembrança, peça de reposição: mande a ideia e as fotos, e a gente passa o orçamento.</p><a class="botao principal" target="_blank" rel="noopener" href="${esc(zapLink('Olá! Quero um orçamento de uma peça personalizada.'))}">Pedir orçamento no WhatsApp</a></li>`;
}

// ---------- janela ----------
const dlg = $('#dlg');
function janela(html, estreita) { dlg.className = estreita ? 'estreita' : ''; dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); $$('[data-fechar]', dlg).forEach((b) => { b.onclick = voltar; }); }
let interna = false; // já houve navegação dentro da página: o Voltar do aparelho e o da tela fazem a mesma coisa
function voltar() { if (interna) history.back(); else location.hash = ''; }
dlg.oncancel = (ev) => { ev.preventDefault(); voltar(); };
dlg.onclick = (ev) => { if (ev.target === dlg) voltar(); };

// ---------- detalhes do produto ----------
async function telaProduto(p) {
  janela(`<div class="dlg-topo"><button type="button" data-fechar>Voltar</button></div><div class="dlg-corpo"><div class="produto"><div><div class="tira" tabindex="0" aria-label="Fotos e vídeo"></div><div class="minis"></div></div>
    <div class="dados"><h1>${esc(p.nome)}</h1><span class="valor num">${reais(p.venda_cent)}</span><p>${situacao(p)}</p>${!p.pronta ? '<p class="fraco pequeno">Feita para você depois da confirmação. O prazo é combinado no WhatsApp.</p>' : ''}
    ${medidas(p).length ? `<dl>${medidas(p).map(([n, v]) => `<dt>${n}</dt><dd>${v}</dd>`).join('')}</dl>` : ''}
    <a class="botao" target="_blank" rel="noopener" href="${esc(zapLink(`Olá! Tenho uma dúvida sobre a peça ${p.nome} (cód. ${p.codigo}).`))}">Tirar dúvida no WhatsApp</a></div></div></div>
    <div class="dlg-pe"><div data-mais="${p.id}" class="mais">${botoes(p.id)}</div><button type="button" class="principal" data-ir hidden>Ver pedido</button></div>`);
  const ir = $('[data-ir]', dlg), mostraIr = () => { ir.hidden = !itens.has(p.id); };
  ir.onclick = () => { location.replace('#meu-pedido'); };
  new MutationObserver(mostraIr).observe($('[data-mais]', dlg), { childList: true }); mostraIr();
  const tira = $('.tira', dlg), minis = $('.minis', dlg);
  let l = p.imagem_em ? [{ tipo: 'foto', mini: capa(p), src: `${API}/produtos/${p.id}/foto?v=${encodeURIComponent(p.imagem_em)}` }] : [];
  const desenhar = () => {
    tira.innerHTML = l.map((m, i) => (m.tipo === 'video' ? `<div><img src="${m.mini}" alt=""><button type="button" class="tocar" data-tocar="${i}">Tocar vídeo</button></div>` : `<button type="button" data-foto="${i}" aria-label="Ampliar foto ${i + 1}"><img src="${i ? m.src : m.mini}" ${i ? 'loading="lazy"' : ''} alt="${esc(p.nome)}"></button>`)).join('') || `<div><span class="sem">${p.personalizado ? 'Feita com a sua foto ou ideia' : 'Foto em breve'}</span></div>`;
    minis.innerHTML = l.length > 1 ? l.map((m, i) => `<button type="button" data-i="${i}" aria-pressed="${!i}" aria-label="${m.tipo === 'video' ? 'Vídeo' : `Foto ${i + 1}`}"><img src="${m.mini}" alt="">${m.tipo === 'video' ? '<i class="play"></i>' : ''}</button>`).join('') : '';
    if (l[0]?.src) { const g = new Image(); g.onload = () => { const a = $('[data-foto="0"] img', tira); if (a) a.src = g.src; }; g.src = l[0].src; }
  };
  desenhar();
  tira.onscroll = () => { const i = Math.round(tira.scrollLeft / tira.clientWidth); $$('button', minis).forEach((b, k) => b.setAttribute('aria-pressed', k === i)); };
  minis.onclick = (ev) => { const b = ev.target.closest('[data-i]'); if (b) tira.scrollTo({ left: +b.dataset.i * tira.clientWidth, behavior: 'smooth' }); };
  tira.onclick = (ev) => {
    const f = ev.target.closest('[data-foto]'), v = ev.target.closest('[data-tocar]');
    if (f) verFoto(l[+f.dataset.foto].src, p.nome); else if (v) tocar(v, l[+v.dataset.tocar]);
  };
  try {
    const r = await api(`/produtos/${p.id}/midias`);
    if (!dlg.open || !tira.isConnected || !r.midias.length) return;
    l = [...l, ...r.midias.map((m) => ({ ...m, mini: `${API}/midias/${m.id}/mini`, src: `${API}/midias/${m.id}/foto` }))]; desenhar();
  } catch { /* fica com a foto principal */ }
}
function verFoto(src, nome) {
  const d = document.createElement('dialog'); d.className = 'ver-foto';
  d.innerHTML = `<div class="area"><img src="${esc(src)}" alt="${esc(nome)}"></div><button type="button">Fechar</button>`;
  document.body.append(d); d.onclose = () => d.remove(); d.onclick = () => d.close(); d.showModal();
}
const videos = new Map(); // o vídeo só é baixado quando a pessoa toca
async function tocar(b, m) {
  const caixa = b.parentElement; b.disabled = true;
  try {
    if (!videos.has(m.id)) {
      const partes = []; let prox = 0, ok = 0;
      const puxar = async () => { while (prox < m.partes) { const n = prox++; partes[n] = Uint8Array.from(atob((await api(`/midias/${m.id}/partes/${n}`, null, 90000)).dados), (c) => c.charCodeAt(0)); b.textContent = `Carregando: ${Math.round(100 * ++ok / m.partes)}%`; } };
      b.textContent = 'Carregando...'; await Promise.all([puxar(), puxar()]);
      videos.set(m.id, URL.createObjectURL(new Blob(partes, { type: m.mime })));
    }
    if (!caixa.isConnected) return;
    const v = document.createElement('video'); v.controls = v.playsInline = v.loop = true; v.poster = m.mini;
    v.onerror = () => { caixa.innerHTML = `<img src="${m.mini}" alt=""><span class="tocar">Este aparelho não toca o vídeo</span>`; };
    v.src = videos.get(m.id); caixa.replaceChildren(v); v.play().catch(() => {});
  } catch (e) { b.disabled = false; b.textContent = 'Tentar de novo'; avisar(e.message); }
}

// ---------- conferir e enviar ----------
let ficha = { nome: '', whatsapp: '', observacao: '', ...memoria.ler('ficha', {}) };
function telaPedido() {
  if (!lista().length) { location.replace('#'); return; }
  janela(`<div class="dlg-topo"><h2>Seu pedido</h2><button type="button" data-fechar>Continuar escolhendo</button></div><div class="dlg-corpo pilha"><ul class="linha-pedido" id="linhas"></ul>
    <form id="f" class="pilha" novalidate><label>Seu nome <input name="nome" maxlength="80" autocomplete="name" value="${esc(ficha.nome)}"></label><label>Seu WhatsApp com DDD <input name="whatsapp" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="20" placeholder="(37) 99999-9999" value="${esc(ficha.whatsapp)}"></label>
    <label>Observação (opcional) <textarea name="observacao" rows="2" maxlength="600" placeholder="Ex.: é para presente, preciso até sábado">${esc(ficha.observacao)}</textarea></label></form></div>
    <div class="dlg-pe"><div class="total"><span>Total</span><strong class="num" id="tot"></strong></div><p class="fraco pequeno">Nada é cobrado agora. A gente confirma com você pelo WhatsApp.</p><p class="erro" role="alert"></p><button type="submit" form="f" class="principal">Enviar pedido</button></div>`, true);
  desenharPedido();
  $('#f').oninput = (ev) => { ficha[ev.target.name] = ev.target.value; $('.erro', dlg).textContent = ''; };
  $('#f').onsubmit = (ev) => { ev.preventDefault(); enviar(); };
}
function desenharPedido() {
  const l = lista(); if (!l.length) { voltar(); return; }
  $('#linhas').innerHTML = l.map((x) => `<li><span><b>${esc(x.p.nome)}</b><br><span class="fraco pequeno">${reais(x.p.venda_cent)} cada. ${x.p.pronta ? 'Pronta entrega' : 'Sob encomenda'}</span></span><b class="num">${reais(x.p.venda_cent * x.q)}</b>${botoes(x.p.id)}${x.p.personalizado ? `<label>Como você quer esta peça? <textarea rows="2" maxlength="300" data-detalhe="${x.p.id}" placeholder="Ex.: com a foto do meu cachorro. A foto você manda no WhatsApp.">${esc(x.detalhe)}</textarea></label>` : ''}</li>`).join('');
  $('#linhas').oninput = (ev) => { const i = itens.get(+ev.target.dataset.detalhe); if (i) { i.detalhe = ev.target.value; guardar(); } };
  $('#tot').textContent = reais(total());
}
async function enviar() {
  const erro = $('.erro', dlg), b = $('[form=f]', dlg), fone = ficha.whatsapp.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  const falta = !ficha.nome.trim() ? ['nome', 'Informe o seu nome.'] : !/^[1-9]{2}\d{8,9}$/.test(fone) ? ['whatsapp', 'Informe o WhatsApp com DDD, por exemplo (37) 99999-9999.'] : null;
  if (falta) { erro.textContent = falta[1]; $(`#f [name=${falta[0]}]`).focus(); return; }
  if (!chave) { chave = crypto.randomUUID(); memoria.por('chave', chave); } // reenviar depois de uma queda de internet não repete o pedido
  b.disabled = true; b.textContent = 'Enviando...'; erro.textContent = '';
  try {
    const r = await api('/pedidos', { chave, nome: ficha.nome.trim(), whatsapp: fone, observacao: ficha.observacao.trim(), vendedor: memoria.ler('v', ''), total_cent: total(), itens: lista().map((x) => ({ id: x.p.id, qtd: x.q, detalhe: x.detalhe || '' })) });
    memoria.por('ficha', { nome: ficha.nome.trim(), whatsapp: ficha.whatsapp.trim() }); ficha.observacao = '';
    memoria.por('pedidos', [{ codigo: r.codigo, numero: r.id }, ...memoria.ler('pedidos', []).filter((x) => x.codigo !== r.codigo)].slice(0, 20));
    itens = new Map(); guardar(); novo = r.codigo; $$('[data-mais]').forEach((e) => { e.innerHTML = botoes(+e.dataset.mais); });
    location.replace('#pedido=' + r.codigo);
  } catch (e) {
    if (e.status === 409) { try { await carregar(); if (!lista().length) { dlg.close(); location.replace('#'); avisar(e.message); return; } desenharPedido(); if ($('#grade')) desenharGrade(); } catch { /* mantém o que tem */ } }
    erro.textContent = e.message; b.disabled = false; b.textContent = 'Enviar pedido';
  }
}

// ---------- acompanhar ----------
let novo = '';
const ETAPAS = [['recebido', 'Pedido recebido', 'Vamos confirmar com você pelo WhatsApp.'], ['confirmado', 'Confirmado', 'Pagamento e entrega combinados com você.'], ['produzindo', 'Em produção', 'Sua peça está sendo feita.'], ['pronto', 'Pronto', 'Já dá para combinar a entrega.'], ['entregue', 'Entregue', 'Obrigado pela compra!']];
async function telaAcompanhar(codigo) {
  if (dlg.open) dlg.close();
  $('#tela').innerHTML = '<p class="vazio">Carregando o pedido...</p>'; scrollTo(0, 0);
  let r; try { r = await api('/pedidos/' + codigo); } catch (e) { $('#tela').innerHTML = `<div class="acompanha"><h1>${esc(e.message)}</h1><a class="botao" href="#">Ver as peças</a></div>`; return; }
  if (location.hash !== '#pedido=' + codigo) return;
  const link = `${location.origin}${location.pathname}#pedido=${codigo}`, acabou = r.situacao === 'recusado' || r.situacao === 'cancelado', chegou = novo === codigo;
  const onde = { fila: 'confirmado' }[r.situacao] || r.situacao, k = ETAPAS.findIndex((e) => e[0] === onde);
  const msg = chegou || r.situacao === 'recebido' ? `Olá! Aqui é ${r.nome}. Fiz o pedido nº ${r.numero} na vitrine:\n${r.itens.map((i) => `${i.qtd} × ${i.nome}${i.detalhe ? ` (${i.detalhe})` : ''}`).join('\n')}\nTotal: ${reais(r.total_cent)}\n\n${link}` : `Olá! Aqui é ${r.nome}. Quero falar sobre o pedido nº ${r.numero}.\n${link}`;
  $('#tela').innerHTML = `<div class="acompanha"><div><h1>${chegou ? `Pedido enviado, ${esc(r.nome)}!` : `Pedido nº ${r.numero}`}</h1><p class="fraco" style="margin-top:.4rem">${chegou ? `É o nº ${r.numero}. ` : ''}Feito em ${new Date(r.criado_em).toLocaleDateString('pt-BR')}</p></div>
    ${chegou ? '<p class="recado">Para agilizar, avise a gente no WhatsApp. A mensagem já vai pronta.</p>' : ''}
    <a class="botao principal" target="_blank" rel="noopener" href="${esc(zapLink(msg))}">${chegou ? 'Avisar no WhatsApp' : 'Falar sobre o pedido no WhatsApp'}</a>
    ${acabou ? `<p class="recado"><b>${r.situacao === 'recusado' ? 'Não conseguimos atender este pedido.' : 'Este pedido foi cancelado.'}</b>${r.motivo ? `<br>${esc(r.motivo)}` : ''}</p>` : `<ol class="passos">${ETAPAS.map(([, n, t], i) => `<li class="${i < k ? 'feito' : i === k ? 'atual' : ''}">${n}${i === k ? `<br><span class="pequeno" style="font-weight:400">${r.situacao === 'fila' ? 'Está na fila de produção.' : t}${r.entrega_prevista ? ` Entrega prevista: ${dataBR(r.entrega_prevista)}.` : ''}</span>` : ''}</li>`).join('')}</ol>`}
    <div><h2 style="margin-bottom:.8rem">Peças</h2><ul class="linha-pedido">${r.itens.map((i) => `<li><span>${i.qtd} × ${esc(i.nome)}${i.detalhe ? `<br><span class="fraco pequeno">${esc(i.detalhe)}</span>` : ''}</span><b class="num">${reais(i.venda_cent * i.qtd)}</b></li>`).join('')}</ul><div class="total" style="margin-top:.8rem"><span>Total</span><strong class="num">${reais(r.total_cent)}</strong></div></div>
    <p class="fraco pequeno">Guarde este endereço para acompanhar. Neste aparelho, ele também fica em Meus pedidos.</p><a class="botao" href="#">Ver mais peças</a></div>`;
  novo = ''; mostrarMeus();
}
function mostrarMeus() { $('#meus').hidden = !memoria.ler('pedidos', []).length; }
$('#meus').onclick = () => { const l = memoria.ler('pedidos', []); if (l.length === 1) location.hash = 'pedido=' + l[0].codigo; else location.hash = 'meus'; };
function telaMeus() { janela(`<div class="dlg-topo"><h2>Meus pedidos</h2><button type="button" data-fechar>Fechar</button></div><div class="dlg-corpo pilha">${memoria.ler('pedidos', []).map((x) => `<a class="botao" href="#pedido=${esc(x.codigo)}">Pedido nº ${+x.numero}</a>`).join('')}</div>`, true); }

// ---------- navegação ----------
async function carregar() {
  const r = await api('');
  produtos = r.produtos.sort((a, b) => b.pronta - a.pronta || a.nome.localeCompare(b.nome, 'pt-BR')); categorias = r.categorias;
  for (const id of itens.keys()) if (!porId(id)) itens.delete(id); // saiu da vitrine
}
let carregou = false;
async function rotear() {
  const h = location.hash.slice(1), ped = /^pedido=([0-9a-f]{24})$/.exec(h);
  if (ped) { mostrarBarra(); telaAcompanhar(ped[1]); return; }
  if (!carregou) {
    try { await carregar(); carregou = true; } catch (e) { $('#tela').innerHTML = `<div class="acompanha"><h1>${esc(e.message)}</h1><button type="button" class="principal" id="de-novo">Tentar de novo</button><a class="botao" target="_blank" rel="noopener" href="${esc(zapLink('Olá! Quero fazer um pedido.'))}">Pedir pelo WhatsApp</a></div>`; $('#de-novo').onclick = rotear; return; }
  }
  telaVitrine(); mostrarBarra();
  const m = /^produto-(\d+)$/.exec(h), p = m && produtos.find((x) => x.codigo === +m[1]);
  if (p) telaProduto(p); else if (h === 'meu-pedido') telaPedido(); else if (h === 'meus') telaMeus(); else if (dlg.open) dlg.close();
  if (m && !p) avisar('Esta peça não está na vitrine no momento.');
}
addEventListener('hashchange', () => { interna = true; rotear(); });
$('#zap').href = zapLink('Olá! Vim pela vitrine da Coisas 3D.');
$('#tela').innerHTML = '<p class="vazio">Carregando as peças...</p>';
mostrarMeus(); rotear();
