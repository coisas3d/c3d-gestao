'use strict';
// Pedidos que os clientes fazem na vitrine (pasta loja). Usa as funções de app.js.
let pedidosLoja = [];
const foneBR = (f) => `(${f.slice(0, 2)}) ${f.slice(2, -4)}-${f.slice(-4)}`;
const linkVitrine = (v) => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}loja/${v ? `?v=${v.toLowerCase()}` : ''}`;
const linkAcompanhar = (codigo) => `${linkVitrine()}#pedido=${codigo}`;
const zapCliente = (l, texto) => `https://wa.me/55${l.whatsapp}?text=${encodeURIComponent(texto)}`;

function mostrarLoja(n) { // número no menu, em Vendas
  const a = $('nav a[href="#vendas"]'); if (!a || E.vendedor) return;
  $('.bolha', a)?.remove();
  if (n) a.insertAdjacentHTML('beforeend', `<span class="bolha" aria-label="${n} da vitrine para confirmar">${n}</span>`);
}
const blocoLoja = () => (E.vendedor ? `<section class="cartao nao-imprimir vitrine"><div class="topo" style="margin:0"><div style="margin-right:auto"><b>Vitrine para os seus clientes</b><br><span class="fraco pequeno">Eles escolhem, e o pedido chega no seu nome.</span></div><button type="button" id="link-loja">Enviar meu link</button></div></section>`
  : '<section class="cartao nao-imprimir vitrine" id="loja"></section>');
function ligarLoja() {
  if (E.vendedor) { $('#link-loja').onclick = linksVitrine; return; }
  const c = $('#loja'); c.innerHTML = '<p class="fraco" style="margin:0">Carregando os pedidos da vitrine...</p>';
  api('GET', '/pedidos-loja').then((r) => { pedidosLoja = r.pedidos; if (c.isConnected) mostrarPedidosLoja(); }).catch((e) => { if (c.isConnected) c.innerHTML = `<p class="erro">${esc(e.message)}</p>`; });
}
const quandoLoja = (l) => new Date(l.criado_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
function mostrarPedidosLoja() {
  const c = $('#loja'), novos = pedidosLoja.filter((l) => l.status === 'novo'), velhos = pedidosLoja.filter((l) => l.status !== 'novo');
  c.innerHTML = `<div class="topo" style="margin-bottom:${novos.length ? '.9rem' : 0}"><h2 style="margin:0 auto 0 0">Pedidos da vitrine</h2>${velhos.length ? '<button type="button" id="velhos-loja">Já respondidos</button>' : ''}<button type="button" id="link-loja">Enviar o link</button></div>
    ${novos.length ? `<ul class="cats">${novos.map((l) => `<li><span><b>${esc(l.nome)}</b> <span class="etapa fila">Aguardando confirmação</span><br><span class="pequeno">${l.itens.map((i) => `${i.qtd} × ${esc(i.nome)}`).join(', ')}</span><br><span class="fraco pequeno">Nº ${l.id} · ${quandoLoja(l)}${l.vendedor ? ` · indicação: ${esc(l.vendedor)}` : ''}</span></span><b class="num">${reais(l.total_cent)}</b><button type="button" class="principal" data-loja="${l.id}">Abrir</button></li>`).join('')}</ul>` : '<p class="fraco" style="margin:.5rem 0 0">Nenhum pedido esperando.</p>'}`;
  $('#link-loja').onclick = linksVitrine;
  if (velhos.length) $('#velhos-loja').onclick = () => {
    const f = janela(`<h2>Pedidos da vitrine já respondidos</h2><ul class="cats">${velhos.map((l) => `<li><span><b>${esc(l.nome)}</b><br><span class="fraco pequeno">Nº ${l.id} · ${quandoLoja(l)} · ${l.status === 'confirmado' ? `virou o pedido nº ${l.venda_id}` : 'recusado'}</span></span><button type="button" data-loja="${l.id}">Ver</button></li>`).join('')}</ul><p class="erro"></p><div class="acoes"><button type="button" data-fechar>Fechar</button></div>`, async () => {});
    f.onclick = (ev) => { const b = ev.target.closest('[data-loja]'); if (b) { $('#dlg').close(); verPedidoLoja(+b.dataset.loja); } };
  };
  c.onclick = (ev) => { const b = ev.target.closest('[data-loja]'); if (b) verPedidoLoja(+b.dataset.loja); };
}
function verPedidoLoja(id) {
  const l = pedidosLoja.find((x) => x.id === id); if (!l) return;
  const novo = l.status === 'novo', saiu = l.itens.filter((i) => !porId(i.id) || !aVenda(porId(i.id))), mudou = l.itens.filter((i) => porId(i.id) && porId(i.id).venda_cent !== i.venda_cent);
  const f = janela(`<h2>Pedido da vitrine nº ${l.id}</h2><dl><dt>Cliente</dt><dd>${esc(l.nome)}</dd><dt>WhatsApp</dt><dd>${foneBR(l.whatsapp)}</dd><dt>Enviado em</dt><dd>${quandoLoja(l)}</dd><dt>Indicação</dt><dd>${esc(l.vendedor || 'Link geral')}</dd></dl>
    <table><tbody>${l.itens.map((i) => { const p = porId(i.id), n = p ? faltam(p, i.qtd) : 0; return `<tr><td>${i.qtd} × ${esc(i.nome)}${i.detalhe ? `<br><span class="pequeno">${esc(i.detalhe)}</span>` : ''}${novo ? `<br><span class="pequeno ${n ? 'baixo' : 'fraco'}">${!p ? 'Produto excluído' : n ? `${n} para produzir` : 'Tem em estoque'}</span>` : ''}</td><td class="n">${reais(i.venda_cent * i.qtd)}</td></tr>`; }).join('')}</tbody></table>
    <div class="total"><span>Total</span><strong class="num">${reais(l.total_cent)}</strong></div>${l.observacao ? `<p class="obs"><b>Observação:</b> ${esc(l.observacao)}</p>` : ''}${l.motivo ? `<p class="obs"><b>Recusado porque:</b> ${esc(l.motivo)}</p>` : ''}
    ${novo && saiu.length ? `<p class="alerta-prod">Não está mais à venda: ${saiu.map((i) => esc(i.nome)).join(', ')}.</p>` : ''}${novo && mudou.length ? `<p class="alerta-prod">O preço mudou depois do pedido: ${mudou.map((i) => `${esc(i.nome)} (o cliente viu ${reais(i.venda_cent)}, hoje ${reais(porId(i.id).venda_cent)})`).join(', ')}. Se for manter o preço antigo, use o desconto.</p>` : ''}
    <a class="botao claro" target="_blank" rel="noopener" href="${esc(zapCliente(l, `Olá, ${l.nome}! Aqui é da Coisas 3D. Recebemos o seu pedido nº ${l.id} da vitrine:\n${l.itens.map((i) => `${i.qtd} × ${i.nome}`).join('\n')}\nTotal: ${reais(l.total_cent)}\n\n`))}">Conversar no WhatsApp</a>
    <label class="motivo" hidden>Por que recusar? O cliente vê este texto. <input name="motivo" maxlength="200" placeholder="Ex.: não conseguimos produzir no prazo"></label>
    <p class="erro" role="alert"></p><div class="acoes"><button type="button" data-fechar>Fechar</button>${novo ? '<button type="button" class="perigo" id="recusar">Recusar</button><button class="principal">Confirmar pedido</button>' : l.status === 'recusado' ? '<button type="button" class="perigo" id="apagar-loja">Apagar da lista</button>' : ''}</div>`,
  async () => { if (E.teste) throw new Error('Encerre o modo de teste para confirmar: este pedido é de um cliente de verdade.');
    if (pedido.itens.size && pedido.loja?.id !== l.id && !f.dataset.ciente) { f.dataset.ciente = '1'; throw new Error('Há um pedido começado em Vender, e ele será descartado. Clique de novo para continuar.'); }
    levarParaVenda(l);
  });
  if (!novo) f.onsubmit = (ev) => ev.preventDefault();
  const tentar = (sel, fn) => { const b = $(sel, f); if (b) b.onclick = async () => { b.disabled = true; $('.erro', f).textContent = ''; try { await fn(b); } catch (e) { $('.erro', f).textContent = e.message; } b.disabled = false; }; };
  tentar('#recusar', async (b) => {
    const m = $('.motivo', f);
    if (m.hidden) { m.hidden = false; b.textContent = 'Confirmar recusa'; f.motivo.focus(); return; }
    if (!f.motivo.value.trim()) throw new Error('Informe o motivo.');
    await api('POST', `/pedidos-loja/${l.id}/recusar`, { motivo: f.motivo.value }); $('#dlg').close(); avisar('Pedido recusado.'); navegar();
  });
  tentar('#apagar-loja', async (b) => {
    if (!b.dataset.ciente) { b.dataset.ciente = '1'; b.textContent = 'Apagar de vez'; return; }
    await api('POST', `/pedidos-loja/${l.id}/apagar`, {}); $('#dlg').close(); avisar('Apagado.'); navegar();
  });
}
// Confirmar leva tudo preenchido para Vender: ali se escolhe o pagamento, o desconto e se ajusta o que foi combinado.
function levarParaVenda(l) {
  pedido = pedidoNovo();
  Object.assign(pedido, { vendedor: l.vendedor || '', cliente: l.nome, loja: { id: l.id, nome: l.nome, whatsapp: l.whatsapp, codigo: l.codigo },
    observacao: [l.observacao, ...l.itens.filter((i) => i.detalhe).map((i) => `${i.nome}: ${i.detalhe}`), `WhatsApp: ${foneBR(l.whatsapp)}`].filter(Boolean).join('\n').slice(0, 1000) });
  for (const i of l.itens) pedido.itens.set(i.id, i.qtd);
  // depois que a janela fechar: vai para Vender e, no celular, abre direto o passo do pedido
  addEventListener('hashchange', () => mudarPasso('pedido'), { once: true });
  setTimeout(() => { location.hash = 'vender'; });
}
const faixaLoja = () => (pedido.loja ? `<div class="da-loja"><span><b>Pedido da vitrine nº ${pedido.loja.id}</b><br><span class="pequeno">Confira, escolha o pagamento e finalize.</span></span><button type="button" id="largar-loja">Deixar para depois</button></div>` : '');
function ligarFaixaLoja() { const b = $('#largar-loja'); if (b) b.onclick = () => { pedido = pedidoNovo(); mudarPasso('produtos'); location.hash = 'vendas'; }; }
function avisarCliente(loja, r) {
  const msg = `Olá, ${loja.nome}! Seu pedido da vitrine nº ${loja.id} foi confirmado.\nTotal: ${reais(r.total_cent)}${r.etapa ? '\nEle entrou na fila de produção, e eu te aviso a data de entrega.' : ''}\n\nAcompanhe por aqui:\n${linkAcompanhar(loja.codigo)}`;
  janela(`<h2>Pedido nº ${r.id} confirmado</h2><p style="margin:0">Avise ${esc(loja.nome)}. A mensagem já leva o link para acompanhar.</p><a class="botao principal" target="_blank" rel="noopener" href="${esc(zapCliente(loja, msg))}">Avisar no WhatsApp</a><p class="erro"></p><div class="acoes"><button type="button" data-fechar>Fechar</button></div>`, async () => {});
}
function linksVitrine() {
  const l = E.vendedor ? [E.vendedor] : ['', ...E.vendedores];
  const f = janela(`<h2>${E.vendedor ? 'Meu link da vitrine' : 'Links da vitrine'}</h2><p style="margin:0">${E.vendedor ? 'Mande para os seus clientes. Os pedidos chegam para a gestão com o seu nome.' : 'Pode mandar para qualquer cliente. No link de um vendedor, o pedido já chega com o nome dele.'}</p>
    ${l.map((v) => `<div class="pilha" style="gap:.4rem"><b>${v ? esc(v) : 'Link geral'}</b><input readonly aria-label="Link ${esc(v || 'geral')}" value="${esc(linkVitrine(v))}"><div class="grade"><a class="botao claro" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Conheça as peças da Coisas 3D e faça o seu pedido por aqui:\n${linkVitrine(v)}`)}">Enviar no WhatsApp</a><button type="button" data-copia>Copiar</button></div></div>`).join('')}
    <p class="erro" role="alert"></p><div class="acoes"><button type="button" data-fechar>Fechar</button></div>`, async () => {});
  f.onclick = async (ev) => { const b = ev.target.closest('[data-copia]'); if (!b) return; const i = $('input', b.closest('.pilha')); try { await navigator.clipboard.writeText(i.value); b.textContent = 'Copiado'; } catch { i.select(); $('.erro', f).textContent = 'Copie o link selecionado.'; } };
}
