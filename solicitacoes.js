'use strict';
// Solicitações de orçamento de peças sob medida: a vendedora pede, a gestão orça, o vendedor transforma em pedido.
let abaOrcar = 'calculadora';
let sol = solNova(), solicitacoes = [];
function pecaNova() { return { nome: '', qtd: '1', altura: '', largura: '', espessura: '', cor: '', cor_detalhe: '', necessaria_em: '', observacao: '', fotos: [] }; }
function solNova() { return { vendedor: '', cliente: '', observacao: '', chave: '', pecas: [pecaNova()], catalogo: [] }; }
const CORES = { multicor: 'Multicor', monocromatica: 'Monocromática' };
const SITUACOES = { nova: 'Aguardando análise', respondida: 'Orçamento pronto', convertida: 'Virou pedido', encerrada: 'Encerrada' };
const solVencida = (s) => s.status === 'respondida' && s.validade < hoje();
const situacaoSol = (s) => (solVencida(s) ? 'Validade vencida' : s.status === 'convertida' ? `Virou o pedido nº ${s.venda_id}` : SITUACOES[s.status]);
const classeSol = (s) => (solVencida(s) || s.status === 'nova' ? 'fila' : s.status === 'respondida' || s.status === 'convertida' ? 'pronto' : '');
const totalSol = (s) => soma(s.itens, (i) => (i.venda_cent || 0) * i.qtd);

function telaOrcamentos() { if (E.vendedor || abaOrcar === 'solicitacoes') telaSolicitacoes(); else telaOrcar(); }
const abas = () => (E.vendedor ? '' : `<div class="abas" role="group" aria-label="Tipo de orçamento">${[['calculadora', 'Calculadora'], ['solicitacoes', `Peças sob medida${E.avisos ? ` (${E.avisos})` : ''}`]].map(([v, n]) => `<button type="button" data-aba="${v}" aria-pressed="${abaOrcar === v}">${n}</button>`).join('')}</div>`);
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-aba],[data-fsol]'); if (!b) return;
  if (b.dataset.aba) { abaOrcar = b.dataset.aba; navegar(); } else verFotoSol(+b.dataset.fsol, b.dataset.nome);
});

// ---------- aviso no menu ----------
function mostrarAvisos(n) {
  const a = $('nav a[href="#orcar"]'); if (!a) return;
  $('.bolha', a)?.remove();
  if (n) a.insertAdjacentHTML('beforeend', `<span class="bolha" aria-label="${n} ${E.vendedor ? 'prontos' : 'para analisar'}">${n}</span>`);
}
setInterval(async () => {
  if (!token || document.hidden || $('#app').hidden) return;
  try {
    const av = await api('GET', '/avisos'), n = av.avisos;
    if ((av.loja || 0) > (E.loja || 0)) avisar('Chegou um pedido da vitrine. Veja em Vendas.');
    if (!E.vendedor) { E.loja = av.loja; mostrarLoja(av.loja); }
    if (n > (E.avisos || 0)) avisar(E.vendedor ? 'Um orçamento ficou pronto. Veja em Orçar.' : 'Chegou uma solicitação de orçamento. Veja em Orçar.');
    E.avisos = n; mostrarAvisos(n);
  } catch { /* tenta de novo na próxima */ }
}, 60000);

// ---------- tela ----------
async function telaSolicitacoes() {
  const tela = $('#tela');
  tela.onclick = (ev) => { const b = ev.target.closest('[data-sol]'); if (b) verSolicitacao(+b.dataset.sol); };
  if (!sol.vendedor) sol.vendedor = pedido.vendedor;
  if (E.vendedor) sol.vendedor = E.vendedor;
  tela.innerHTML = `<div class="topo"><h1>${E.vendedor ? 'Orçar peça sob medida' : 'Orçar'}</h1></div>${abas()}
  <datalist id="clientes">${E.clientes.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
  ${E.vendedor ? '' : '<section class="cartao" id="lista-sol"></section>'}
  <details class="cartao" id="nova-sol" ${E.vendedor ? 'open' : ''} style="margin:1rem 0"><summary>Nova solicitação de orçamento</summary>
  <form id="f-sol" class="pilha" novalidate>
    <p class="fraco pequeno" style="margin:0">Para estátuas e outras peças feitas sob medida. ${E.vendedor ? 'O Jellison analisa e devolve com o preço.' : 'Vai para a lista de análise.'}</p>
    <fieldset><legend>Vendedor</legend>${opcoesRadio('vendedor', E.vendedores, sol.vendedor)}</fieldset>
    <label>Nome do cliente <input name="cliente" list="clientes" maxlength="120" autocomplete="off" value="${esc(sol.cliente)}"></label>
    <div id="pecas" class="pilha"></div>
    <button type="button" id="mais-peca">+ Outra peça sob medida</button>
    <div><b class="pequeno">Produtos do catálogo no mesmo pedido (opcional)</b><div id="catalogo"></div><button type="button" id="mais-cat" class="texto">+ Incluir produto do catálogo</button></div>
    <label>Observação geral (opcional) <textarea name="observacao" rows="2" maxlength="1000">${esc(sol.observacao)}</textarea></label>
    <p class="erro" role="alert"></p><button class="principal">Enviar para análise</button></form></details>
  ${E.vendedor ? '<section class="cartao" id="lista-sol"></section>' : ''}`;
  const f = $('#f-sol');
  desenharPecas(); desenharCatalogo();
  f.oninput = (ev) => {
    const t = ev.target, p = t.closest('[data-p]'), c = t.closest('[data-cat]');
    if (t.type === 'file') return;
    if (p) sol.pecas[+p.dataset.p][t.dataset.c] = t.value; else if (c) sol.catalogo[+c.dataset.cat][t.dataset.c] = t.value; else if (t.name) sol[t.name] = t.value;
  };
  f.onchange = async (ev) => {
    const t = ev.target; if (t.type !== 'file' || !t.files.length) return;
    const p = sol.pecas[+t.closest('[data-p]').dataset.p], erro = $('.erro', f); erro.textContent = '';
    const arqs = [...t.files].slice(0, 3 - p.fotos.length);
    if (t.files.length > arqs.length) erro.textContent = 'O limite é de 3 fotos por peça.';
    for (const a of arqs) { try { const r = await prepararFoto(a); if (p.fotos.length < 3) p.fotos.push(r); } catch (e) { erro.textContent = e.message; } }
    if (f.isConnected) desenharPecas();
  };
  f.onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    const p = b.closest('[data-p]'), c = b.closest('[data-cat]');
    if (b.dataset.tirafoto) { sol.pecas[+p.dataset.p].fotos.splice(+b.dataset.tirafoto, 1); desenharPecas(); }
    else if (b.dataset.tirapeca) { sol.pecas.splice(+p.dataset.p, 1); desenharPecas(); }
    else if (c) { sol.catalogo.splice(+c.dataset.cat, 1); desenharCatalogo(); }
  };
  $('#mais-peca').onclick = () => { sol.pecas.push(pecaNova()); desenharPecas(); };
  $('#mais-cat').onclick = () => {
    const l = ordenar(E.produtos.filter((p) => aVenda(p) && p.venda_cent));
    if (!l.length) { avisar('Não há produtos no catálogo.'); return; }
    if (sol.catalogo.length < 10) { sol.catalogo.push({ id: String(l[0].id), qtd: '1' }); desenharCatalogo(); }
  };
  f.onsubmit = (ev) => { ev.preventDefault(); enviarSolicitacao(f); };
  const alvo = $('#lista-sol'); alvo.innerHTML = '<p class="fraco">Carregando...</p>';
  try { solicitacoes = (await api('GET', '/solicitacoes')).solicitacoes; if (alvo.isConnected) desenharLista(); } catch (e) { if (alvo.isConnected) alvo.innerHTML = `<p class="erro">${esc(e.message)}</p>`; }
}
function desenharPecas() {
  $('#pecas').innerHTML = sol.pecas.map((p, k) => `<div class="peca pilha" data-p="${k}"><div class="topo" style="margin:0"><h3 style="margin:0 auto 0 0">Peça ${sol.pecas.length > 1 ? k + 1 : 'sob medida'}</h3>${sol.pecas.length > 1 ? '<button type="button" class="texto" data-tirapeca="1">Remover peça</button>' : ''}</div>
    <div class="nome-qtd"><label>Nome da peça <input data-c="nome" maxlength="120" placeholder="Ex.: Estátua do avô com chapéu" value="${esc(p.nome)}"></label><label>Quantidade <input data-c="qtd" inputmode="numeric" value="${esc(p.qtd)}"></label></div>
    <fieldset><legend>Tamanho aproximado em milímetros</legend><div class="grade tres"><label>Altura <input data-c="altura" inputmode="decimal" value="${esc(p.altura)}"></label><label>Largura <input data-c="largura" inputmode="decimal" value="${esc(p.largura)}"></label><label>Profundidade <input data-c="espessura" inputmode="decimal" value="${esc(p.espessura)}"></label></div>
    <p class="fraco pequeno" style="margin:.35rem 0 0">10 cm são 100 mm. Se não souber todas, preencha pelo menos uma.</p></fieldset>
    <fieldset><legend>Cor da peça</legend><div class="opcoes">${Object.entries(CORES).map(([v, n]) => `<label><input type="radio" name="cor${k}" data-c="cor" value="${v}" ${p.cor === v ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div></fieldset>
    <label>Quais cores? (opcional) <input data-c="cor_detalhe" maxlength="120" placeholder="Ex.: branca, ou terno preto e camisa azul" value="${esc(p.cor_detalhe)}"></label>
    <label>Data em que o cliente precisa <input type="date" data-c="necessaria_em" min="${hoje()}" value="${esc(p.necessaria_em)}"></label>
    <div><b class="pequeno">Fotos de referência (até 3)</b><div class="fotos">${p.fotos.map((x, i) => `<span><img class="mini" src="${x.mini}" alt="Foto ${i + 1}"><button type="button" data-tirafoto="${i}" aria-label="Tirar foto ${i + 1}">×</button></span>`).join('')}</div>
    ${p.fotos.length < 3 ? `<input type="file" accept="image/*" multiple aria-label="Escolher fotos da peça ${k + 1}">` : ''}</div>
    <label>Detalhes da peça (opcional) <textarea data-c="observacao" rows="2" maxlength="1000" placeholder="Ex.: pose, roupa, base com nome gravado">${esc(p.observacao)}</textarea></label></div>`).join('');
  $('#mais-peca').hidden = sol.pecas.length >= 5;
}
function desenharCatalogo() {
  const l = ordenar(E.produtos.filter((p) => aVenda(p) && p.venda_cent));
  $('#catalogo').innerHTML = sol.catalogo.map((c, k) => `<div class="linha" data-cat="${k}"><select data-c="id" aria-label="Produto do catálogo">${l.map((p) => `<option value="${p.id}" ${String(p.id) === c.id ? 'selected' : ''}>${esc(p.nome)} (${reais(p.venda_cent)})</option>`).join('')}</select><input data-c="qtd" inputmode="numeric" aria-label="Quantidade" value="${esc(c.qtd)}"><button type="button" aria-label="Remover produto">×</button></div>`).join('');
}
async function enviarSolicitacao(f) {
  const erro = $('.erro', f), b = $('.principal', f); erro.textContent = '';
  try {
    if (!sol.vendedor) throw new Error('Escolha o vendedor.');
    if (!sol.cliente.trim()) throw new Error('Informe o nome do cliente.');
    const pecas = sol.pecas.map((p, k) => {
      const n = sol.pecas.length > 1 ? `Peça ${k + 1}: ` : '';
      if (!p.nome.trim()) throw new Error(`${n}informe o nome da peça.`);
      const m = { altura: lerMedida(p.altura, `${n}altura`), largura: lerMedida(p.largura, `${n}largura`), espessura: lerMedida(p.espessura, `${n}profundidade`) };
      if (!m.altura && !m.largura && !m.espessura) throw new Error(`${n}informe pelo menos uma medida aproximada.`);
      if (!p.cor) throw new Error(`${n}escolha multicor ou monocromática.`);
      if (!p.necessaria_em) throw new Error(`${n}informe a data em que o cliente precisa.`);
      return { ...p, ...m, qtd: lerInteiro(p.qtd, `${n}quantidade`) };
    });
    // a chave evita solicitação repetida se a internet cair no envio
    if (!sol.chave) sol.chave = crypto.randomUUID();
    b.disabled = true; b.textContent = 'Enviando...';
    const r = await api('POST', '/solicitacoes', { chave: sol.chave, data: hoje(), vendedor: sol.vendedor, cliente: sol.cliente.trim(), observacao: sol.observacao, pecas, catalogo: sol.catalogo.map((c) => ({ produto_id: +c.id, qtd: lerInteiro(c.qtd, 'Quantidade') })) }, 90000);
    const msg = `Oi, Jellison! Enviei a solicitação de orçamento nº ${r.id} para ${sol.cliente.trim()}: ${pecas.map((p) => `${p.qtd} × ${p.nome.trim()}`).join(', ')}.`;
    sol = solNova(); scrollTo(0, 0);
    await navegar();
    janela(`<h2>Solicitação nº ${r.id} enviada</h2><p style="margin:0">${E.vendedor ? 'Quando o preço estiver pronto, aparece um número ao lado de Orçar, no menu.' : 'Ela já está na lista de análise.'}</p>
      ${E.vendedor ? `<a class="botao claro" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">Avisar o Jellison no WhatsApp</a>` : ''}<p class="erro"></p><div class="acoes"><button type="button" class="principal" data-fechar>Fechar</button></div>`, async () => {});
  } catch (e) { erro.textContent = e.message[0].toUpperCase() + e.message.slice(1); if (b.isConnected) { b.disabled = false; b.textContent = 'Enviar para análise'; } }
}
function desenharLista() {
  const peso = (s) => (E.vendedor ? { respondida: 0, nova: 1 } : { nova: 0, respondida: 1 })[s.status] ?? 2;
  const l = [...solicitacoes].sort((x, y) => peso(x) - peso(y) || y.id - x.id);
  $('#lista-sol').innerHTML = `<h2>${E.vendedor ? 'Minhas solicitações' : 'Solicitações recebidas'}</h2>` + tabela(['', 'Solicitação', 'Situação', ''], l.map((s) => {
    const ft = s.itens.flatMap((i) => i.fotos), c = ft.find((x) => x.tipo === 'estimada') || ft[0], prazo = s.itens.map((i) => i.necessaria_em).filter(Boolean).sort()[0];
    return `<tr><td class="cf">${c ? `<img class="mini" src="${esc(c.mini)}" alt="">` : '<span class="mini"></span>'}</td><td><b>${esc(s.cliente)}</b><br><span class="pequeno">${s.itens.map((i) => `${i.qtd} × ${esc(i.nome)}`).join(', ')}</span><br><span class="fraco pequeno">Nº ${s.id} · ${dataBR(s.data)}${E.vendedor ? '' : ` · ${esc(s.vendedor)}`}</span></td>
      <td><span class="etapa ${classeSol(s)}">${situacaoSol(s)}</span>${s.status === 'respondida' ? `<br><b class="num">${reais(totalSol(s))}</b>` : s.status === 'nova' && prazo ? `<br><span class="pequeno">Precisa até ${dataBR(prazo)}</span>` : ''}</td><td class="n"><button data-sol="${s.id}">${!E.vendedor && s.status === 'nova' ? 'Analisar' : 'Ver'}</button></td></tr>`;
  }), 'Nenhuma solicitação ainda.');
}

// ---------- fotos ----------
async function verFotoSol(id, nome) {
  let imagem; try { imagem = (await api('GET', `/fotos/${id}`)).imagem; } catch (e) { avisar(e.message); return; }
  const v = document.createElement('dialog'); v.className = 'visor';
  v.innerHTML = `<img class="grande" src="${esc(imagem)}" alt="${esc(nome)}"><div class="acoes" style="margin-top:.8rem"><button type="button" id="enviar-foto">Compartilhar foto</button><button type="button" class="principal" id="fechar-foto">Fechar</button></div>`;
  document.body.append(v); v.onclose = () => v.remove(); $('#fechar-foto', v).onclick = () => v.close();
  $('#enviar-foto', v).onclick = async () => {
    const bin = atob(imagem.split(',')[1]), arq = new File([Uint8Array.from(bin, (c) => c.charCodeAt(0))], `coisas3d-${id}.jpg`, { type: 'image/jpeg' });
    if (navigator.canShare?.({ files: [arq] })) { try { await navigator.share({ files: [arq], text: nome }); } catch { /* a pessoa desistiu */ } return; }
    const a = document.createElement('a'); a.href = imagem; a.download = arq.name; a.click(); // no computador, baixa
  };
  v.showModal();
}
const tiraFotos = (i, tipo, tit) => { const l = i.fotos.filter((x) => x.tipo === tipo); return l.length ? `<div><b class="pequeno">${tit}</b><div class="fotos">${l.map((x) => `<button type="button" class="abre" data-fsol="${x.id}" data-nome="${esc(i.nome)}" aria-label="Ampliar foto de ${esc(i.nome)}"><img class="mini" src="${esc(x.mini)}" alt=""></button>`).join('')}</div></div>` : ''; };

// ---------- ver, responder e transformar em pedido ----------
async function verSolicitacao(id) {
  let s; try { s = await api('GET', `/solicitacoes/${id}`); } catch (e) { avisar(e.message); return; }
  const pecas = s.itens.filter((i) => !i.produto_id), cat = s.itens.filter((i) => i.produto_id), aberta = s.status === 'nova' || s.status === 'respondida', analisar = aberta && !E.vendedor;
  const val = new Date(); val.setDate(val.getDate() + configAtual().validade_dias);
  const bloco = (i) => `<div class="peca pilha" data-item="${i.id}"><h3 style="margin:0">${i.qtd} × ${esc(i.nome)}</h3>
    <dl><dt>${analisar ? 'Tamanho pedido' : 'Tamanho'}</dt><dd>${tamanho(i)}</dd><dt>Cor</dt><dd>${CORES[i.cor]}${i.cor_detalhe ? `: ${esc(i.cor_detalhe)}` : ''}</dd><dt>Cliente precisa em</dt><dd>${dataBR(i.necessaria_em)}</dd>
    ${!analisar && i.venda_cent ? `<dt>Preço por peça</dt><dd><b>${reais(i.venda_cent)}</b></dd>` : ''}${!analisar && !E.vendedor && i.custo_cent !== null ? `<dt>Custo por peça</dt><dd>${reais(i.custo_cent)}</dd>` : ''}</dl>
    ${i.observacao ? `<p class="obs"><b>Detalhes:</b> ${esc(i.observacao)}</p>` : ''}${tiraFotos(i, 'referencia', 'Fotos de referência')}${tiraFotos(i, 'estimada', 'Imagem estimada da peça')}
    ${analisar ? `<fieldset><legend>Tamanho final (mm)</legend><div class="grade tres"><label>Altura <input data-r="altura" inputmode="decimal" value="${medida(i.altura)}"></label><label>Largura <input data-r="largura" inputmode="decimal" value="${medida(i.largura)}"></label><label>Profundidade <input data-r="espessura" inputmode="decimal" value="${medida(i.espessura)}"></label></div></fieldset>
      <div class="grade"><label>Custo por peça (R$) <input data-r="custo" inputmode="decimal" value="${i.custo_cent === null ? '' : decimal(i.custo_cent)}"></label><label>Preço por peça (R$) <input data-r="venda" inputmode="decimal" value="${i.venda_cent === null ? '' : decimal(i.venda_cent)}"></label></div>
      <button type="button" data-calc="${i.id}">Calcular na calculadora</button><label>Imagem estimada (opcional) <input type="file" accept="image/*" data-r="imagem"></label>` : ''}</div>`;
  const msg = `Olá, ${s.cliente}! Aqui é ${s.vendedor}, da Coisas 3D.\n\nSeu orçamento ficou pronto:\n${s.itens.map((i) => `${i.qtd} × ${i.nome}${tamanho(i) ? ` (${tamanhoExtenso(i)})` : ''}: ${reais((i.venda_cent || 0) * i.qtd)}`).join('\n')}\nTotal: ${reais(totalSol(s))}\n${s.entrega_prevista ? `Entrega prevista: ${dataBR(s.entrega_prevista)}\n` : ''}\nVálido até ${s.validade ? dataBR(s.validade) : ''}. Posso confirmar?`;
  const pronta = s.status === 'respondida' && !solVencida(s);
  const f = janela(`<h2>Solicitação nº ${s.id}</h2><p style="margin:0"><span class="etapa ${classeSol(s)}">${situacaoSol(s)}</span></p>
    <dl><dt>Cliente</dt><dd>${esc(s.cliente)}</dd><dt>Vendedor</dt><dd>${esc(s.vendedor)}</dd><dt>Pedida em</dt><dd>${dataBR(s.data)}</dd>${!analisar && s.entrega_prevista ? `<dt>Entrega prevista</dt><dd>${dataBR(s.entrega_prevista)}</dd>` : ''}${!analisar && s.validade ? `<dt>Válido até</dt><dd>${dataBR(s.validade)}</dd>` : ''}</dl>
    ${s.observacao ? `<p class="obs"><b>Observação:</b> ${esc(s.observacao)}</p>` : ''}${s.motivo ? `<p class="obs"><b>Encerrada porque:</b> ${esc(s.motivo)}</p>` : ''}${!analisar && s.recado ? `<p class="obs"><b>Recado do Jellison:</b> ${esc(s.recado)}</p>` : ''}
    ${pecas.map(bloco).join('')}
    ${cat.length ? `<div><b class="pequeno">Produtos do catálogo</b><table><tbody>${cat.map((i) => `<tr><td>${i.qtd} × ${esc(i.nome)}</td><td class="n">${i.venda_cent ? reais(i.venda_cent * i.qtd) : 'Indisponível'}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${s.status === 'respondida' ? `<div class="total"><span>Total</span><strong class="num">${reais(totalSol(s))}</strong></div>` : ''}
    ${analisar ? `<div class="grade"><label>Entrega prevista <input type="date" name="entrega" value="${s.entrega_prevista || ''}"></label><label>Orçamento vale até <input type="date" name="validade" min="${hoje()}" value="${s.validade && s.validade >= hoje() ? s.validade : iso(val)}"></label></div>
      <label>Recado para o vendedor (opcional) <textarea name="recado" rows="2" maxlength="1000">${esc(s.recado)}</textarea></label>` : ''}
    ${pronta ? `<div class="grade"><a class="botao claro" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">Enviar ao cliente no WhatsApp</a><button type="button" class="principal" id="converter">Transformar em pedido</button></div>` : ''}
    ${solVencida(s) && E.vendedor ? '<p class="alerta-prod">A validade passou. Peça ao Jellison para atualizar o orçamento.</p>' : ''}
    <label class="motivo" hidden>Por que encerrar? <input name="motivo" maxlength="200" placeholder="Ex.: cliente desistiu"></label>
    <p class="erro" role="alert"></p><div class="acoes"><button type="button" data-fechar>Fechar</button>${aberta ? '<button type="button" class="perigo" id="encerrar">Encerrar</button>' : s.status === 'encerrada' && !E.vendedor ? '<button type="button" class="perigo" id="apagar">Era teste: apagar</button>' : ''}${analisar ? `<button type="button" id="rascunho">Guardar rascunho</button><button class="${pronta ? '' : 'principal'}">${s.status === 'respondida' ? 'Atualizar orçamento' : 'Enviar ao vendedor'}</button>` : ''}</div>`,
  async (f) => { await responder(f, s.id, true); avisar(`Orçamento da solicitação nº ${s.id} enviado para ${s.vendedor}.`); navegar(); });
  if (!analisar) f.onsubmit = (ev) => ev.preventDefault();
  const tentar = (id, fn) => { const b = $(id, f); if (b) b.onclick = async () => { b.disabled = true; $('.erro', f).textContent = ''; try { await fn(b); } catch (e) { $('.erro', f).textContent = e.message; } b.disabled = false; }; };
  tentar('#rascunho', async () => { await responder(f, s.id, false); $('#dlg').close(); avisar('Rascunho guardado. O vendedor ainda não vê os valores.'); navegar(); });
  tentar('#encerrar', async (b) => {
    const l = $('.motivo', f);
    if (l.hidden) { l.hidden = false; b.textContent = 'Confirmar encerramento'; f.motivo.focus(); return; }
    if (!f.motivo.value.trim()) throw new Error('Informe o motivo.');
    await api('POST', `/solicitacoes/${s.id}/encerrar`, { motivo: f.motivo.value }); $('#dlg').close(); avisar('Solicitação encerrada.'); navegar();
  });
  if ($('#apagar', f)) $('#apagar', f).onclick = () => { $('#dlg').close(); apagarRegistro('solicitacoes', s.id, 'a solicitação'); };
  if (pronta) $('#converter', f).onclick = () => { $('#dlg').close(); converter(s); };
  $$('[data-calc]', f).forEach((b) => tentar(`[data-calc="${b.dataset.calc}"]`, async () => {
    await responder(f, s.id, false); // guarda o que já foi digitado
    const i = pecas.find((x) => x.id === +b.dataset.calc);
    orc = { ...orcNovo(), cliente: s.cliente, vendedor: s.vendedor, descricao: i.nome, qtd: String(i.qtd), ...Object.fromEntries(['altura', 'largura', 'espessura'].map((k) => [k, $(`[data-item="${i.id}"] [data-r=${k}]`, f).value])), sol: { id: s.id, item: i.id } };
    abaOrcar = 'calculadora'; $('#dlg').close(); scrollTo(0, 0); navegar();
  }));
}
async function responder(f, id, pronto) {
  const itens = [];
  for (const d of $$('[data-item]', f)) {
    const v = (k) => $(`[data-r=${k}]`, d).value, dinheiro = (k, n) => (v(k).trim() ? lerDinheiro(v(k), n) : null), arq = $('[data-r=imagem]', d).files[0];
    itens.push({ id: +d.dataset.item, custo_cent: dinheiro('custo', 'Custo'), venda_cent: dinheiro('venda', 'Preço'), altura: lerMedida(v('altura'), 'Altura'), largura: lerMedida(v('largura'), 'Largura'), espessura: lerMedida(v('espessura'), 'Profundidade'), ...(arq ? { imagem: await prepararFoto(arq) } : {}) });
  }
  if (pronto && itens.some((i) => i.venda_cent < i.custo_cent) && !f.dataset.ciente) { f.dataset.ciente = '1'; throw new Error('Atenção: há preço menor que o custo. Se é isso mesmo, clique de novo.'); }
  await api('PUT', `/solicitacoes/${id}/resposta`, { itens, pronto, entrega_prevista: f.entrega.value || null, validade: f.validade.value || null, recado: f.recado.value }, 90000);
}
// chamado pela calculadora: leva custo e preço de volta para a solicitação
async function usarNaSolicitacao(custo_cent, venda_cent) {
  const { id, item } = orc.sol;
  await api('PUT', `/solicitacoes/${id}/resposta`, { itens: [{ id: item, custo_cent, venda_cent }], pronto: false });
  orc = orcNovo(); abaOrcar = 'solicitacoes'; scrollTo(0, 0);
  await navegar(); verSolicitacao(id);
}
function converter(s) {
  const pecas = s.itens.filter((i) => !i.produto_id), cat = new Map();
  for (const i of s.itens) if (i.produto_id) cat.set(i.produto_id, (cat.get(i.produto_id) || 0) + i.qtd);
  const falta = () => [...cat].map(([id, q]) => { const p = E.produtos.find((x) => x.id === id); return p ? faltam(p, q) : 0; });
  const f = janela(`<h2>Transformar em pedido?</h2><dl><dt>Cliente</dt><dd>${esc(s.cliente)}</dd><dt>Vendedor</dt><dd>${esc(s.vendedor)}</dd><dt>Entrega prevista</dt><dd>${s.entrega_prevista ? dataBR(s.entrega_prevista) : 'A definir'}</dd></dl>
    <table><tbody>${s.itens.map((i) => `<tr><td>${i.qtd} × ${esc(i.nome)}</td><td class="n">${reais((i.venda_cent || 0) * i.qtd)}</td></tr>`).join('')}</tbody></table><div class="total"><span>Total</span><strong class="num" id="tot-sol">${reais(totalSol(s))}</strong></div>
    <fieldset><legend>Forma de pagamento</legend>${opcoesRadio('pagamento', E.pagamentos, '')}</fieldset>${camposReceber()}<label>Observação (opcional) <textarea name="observacao" rows="2" maxlength="1000">${esc(s.observacao)}</textarea></label>
    <div class="alerta-prod">${AVISO}</div>${acoes('Sim, confirmar')}`, async (f) => {
    const pagamento = $('[name=pagamento]:checked', f)?.value; if (!pagamento) throw new Error('Escolha a forma de pagamento.');
    const quando = $('[name=quando]:checked', f)?.value, semRec = faltaReceber(quando, f.vence.value, hoje()); if (semRec) throw new Error(semRec);
    let r;
    try { r = await api('POST', `/solicitacoes/${s.id}/converter`, { data: hoje(), pagamento, ...corpoReceber(quando, f.vence.value), observacao: f.observacao.value, total_cent: totalSol(s), a_produzir: soma(pecas, (i) => i.qtd) + soma(falta(), (x) => x) }); } catch (e) {
      // saldo ou preço mudou: atualiza, para a pessoa conferir e confirmar de novo
      try { await recarregar(); s = await api('GET', `/solicitacoes/${s.id}`); $('#tot-sol', f).textContent = reais(totalSol(s)); } catch { /* sem internet: tenta de novo com o que tem */ }
      throw e;
    }
    avisar(`Pedido nº ${r.id} gravado e na fila de produção.`); navegar();
  });
  $$('[name=quando]', f).forEach((r) => { r.onchange = () => mostrarVence(f, r.value); });
}
