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
const noOrcamento = (s) => s.itens.filter((i) => !i.fora); // as deixadas de fora continuam guardadas
const totalSol = (s) => soma(noOrcamento(s), (i) => (i.venda_cent || 0) * i.qtd);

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
async function conferirAvisos() {
  if (!token || document.hidden || $('#app').hidden) return;
  try {
    const av = await api('GET', '/avisos'), n = av.avisos;
    if ((av.loja || 0) > (E.loja || 0)) avisar('Chegou um pedido da vitrine. Veja em Vendas.');
    if (!E.vendedor) { E.loja = av.loja; mostrarLoja(av.loja); }
    if (n > (E.avisos || 0)) avisar(E.vendedor ? 'Um orçamento ficou pronto. Veja em Orçar.' : 'Chegou uma solicitação de orçamento. Veja em Orçar.');
    E.avisos = n; mostrarAvisos(n);
  } catch { /* tenta de novo na próxima */ }
}
setInterval(conferirAvisos, 60000);

// ---------- tela ----------
async function telaSolicitacoes() {
  const tela = $('#tela');
  tela.onclick = (ev) => { const b = ev.target.closest('[data-sol]'); if (b) verSolicitacao(+b.dataset.sol); };
  if (!sol.vendedor) sol.vendedor = pedido.vendedor;
  if (E.vendedor) sol.vendedor = E.vendedor;
  tela.innerHTML = `<div class="topo"><h1>${E.vendedor ? 'Orçar peça sob medida' : 'Orçar'}</h1>${E.vendedor ? botaoAvisos() : ''}</div>${abas()}
  <datalist id="clientes">${E.clientes.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
  ${!E.vendedor || (E.avisos && !sol.ed) ? '<section class="cartao" id="lista-sol"></section>' : ''}
  <details class="cartao" id="nova-sol" ${E.vendedor ? 'open' : ''} style="margin:1rem 0"><summary>${sol.ed ? `Alterar a solicitação nº ${sol.ed.id}` : 'Nova solicitação de orçamento'}</summary>
  <form id="f-sol" class="pilha" novalidate>
    ${sol.ed ? `<p class="alerta-prod" style="margin:0">${sol.ed.status === 'respondida' ? 'Ao salvar, o preço atual deixa de valer. O Jellison confere e devolve o orçamento novo.' : 'Mude o que precisar e toque em Salvar alteração.'}</p>` : ''}
    <p ${sol.ed ? 'hidden' : ''} class="fraco pequeno" style="margin:0">Para estátuas e outras peças feitas sob medida. ${E.vendedor ? 'O Jellison analisa e devolve com o preço.' : 'Vai para a lista de análise.'}</p>
    <fieldset><legend>Vendedor</legend>${opcoesRadio('vendedor', E.vendedores, sol.vendedor)}</fieldset>
    <label>Nome do cliente <input name="cliente" list="clientes" maxlength="120" autocomplete="off" value="${esc(sol.cliente)}"></label>
    <div id="pecas" class="pilha"></div>
    <button type="button" id="mais-peca">+ Outra peça sob medida</button>
    <div><b class="pequeno">Produtos do catálogo no mesmo pedido (opcional)</b><div id="catalogo"></div><button type="button" id="mais-cat" class="texto">+ Incluir produto do catálogo</button></div>
    <label>Observação geral (opcional) <textarea name="observacao" rows="2" maxlength="1000">${esc(sol.observacao)}</textarea></label>
    <p class="erro" role="alert"></p><button class="principal">${sol.ed ? 'Salvar alteração' : 'Enviar para análise'}</button>${sol.ed ? '<button type="button" id="desistir">Sair sem alterar</button>' : ''}</form></details>
  ${E.vendedor && !E.avisos && !sol.ed ? '<section class="cartao" id="lista-sol"></section>' : ''}`;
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
  if (sol.ed) $('#desistir').onclick = () => { const id = sol.ed.id; sol = solGuardada || solNova(); solGuardada = null; navegar(); verSolicitacao(id); };
  $('#mais-peca').onclick = () => { sol.pecas.push(pecaNova()); desenharPecas(); };
  $('#mais-cat').onclick = () => {
    const l = ordenar(E.produtos.filter((p) => aVenda(p) && p.venda_cent));
    if (!l.length) { avisar('Não há produtos no catálogo.'); return; }
    if (sol.catalogo.length < 10) { sol.catalogo.push({ id: String(l[0].id), qtd: '1' }); desenharCatalogo(); }
  };
  f.onsubmit = (ev) => { ev.preventDefault(); enviarSolicitacao(f); };
  const alvo = $('#lista-sol'); if (!alvo) return;
  alvo.innerHTML = '<p class="fraco">Carregando...</p>';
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
  $('#mais-peca').hidden = sol.pecas.filter((p) => !p.id).length >= 5 || sol.pecas.length >= 20;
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
      if (!p.livre && !m.altura && !m.largura && !m.espessura) throw new Error(`${n}informe pelo menos uma medida aproximada.`);
      if (!p.livre && !p.cor) throw new Error(`${n}escolha multicor ou monocromática.`);
      if (!p.livre && !p.necessaria_em) throw new Error(`${n}informe a data em que o cliente precisa.`);
      return { ...p, ...m, qtd: lerInteiro(p.qtd, `${n}quantidade`) };
    });
    if (sol.ed) {
      if (!sol.chave) sol.chave = crypto.randomUUID();
      b.disabled = true; b.textContent = 'Salvando...';
      const { id, status, revisao } = sol.ed;
      await api('PUT', `/solicitacoes/${id}`, { chave: sol.chave, status, revisao, cliente: sol.cliente.trim(), observacao: sol.observacao, pecas: pecas.map(({ livre, fotos, ...p }) => ({ ...p, fotos: fotos.map((x) => (x.id ? { id: x.id } : x)) })), catalogo: sol.catalogo.map((c) => ({ produto_id: +c.id, qtd: lerInteiro(c.qtd, 'Quantidade') })) }, 90000);
      sol = solGuardada || solNova(); solGuardada = null; scrollTo(0, 0); await recarregar(); await navegar();
      janela(`<h2>Solicitação nº ${id} alterada</h2><p style="margin:0">Ela voltou para o Jellison conferir. Quando o preço estiver pronto, aparece um número ao lado de Orçar, no menu.</p><p class="erro"></p><div class="acoes"><button type="button" class="principal" data-fechar>Fechar</button></div>`, async () => {});
      return;
    }
    // a chave evita solicitação repetida se a internet cair no envio
    if (!sol.chave) sol.chave = crypto.randomUUID();
    b.disabled = true; b.textContent = 'Enviando...';
    const r = await api('POST', '/solicitacoes', { chave: sol.chave, data: hoje(), vendedor: sol.vendedor, cliente: sol.cliente.trim(), observacao: sol.observacao, pecas, catalogo: sol.catalogo.map((c) => ({ produto_id: +c.id, qtd: lerInteiro(c.qtd, 'Quantidade') })) }, 90000);
    const msg = `Oi, Jellison! Enviei a solicitação de orçamento nº ${r.id} para ${sol.cliente.trim()}: ${pecas.map((p) => `${p.qtd} × ${p.nome.trim()}`).join(', ')}.`;
    sol = solNova(); scrollTo(0, 0);
    await navegar();
    janela(`<h2>Solicitação nº ${r.id} enviada</h2><p style="margin:0">${E.vendedor ? 'Quando o preço estiver pronto, aparece um número ao lado de Orçar, no menu.' : 'Ela já está na lista de análise.'}</p>
      ${E.vendedor ? `<a class="botao claro" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">Avisar o Jellison no WhatsApp</a>` : ''}<p class="erro"></p><div class="acoes"><button type="button" class="principal" data-fechar>Fechar</button></div>`, async () => {});
  } catch (e) { erro.textContent = e.message[0].toUpperCase() + e.message.slice(1); if (b.isConnected) { b.disabled = false; b.textContent = sol.ed ? 'Salvar alteração' : 'Enviar para análise'; } }
}
// o vendedor muda o que pediu: o mesmo formulário, já preenchido
let solGuardada = null; // uma solicitação nova que estava sendo preenchida volta depois
function alterarSolicitacao(s) {
  if (!sol.ed && (sol.cliente || sol.pecas.some((p) => p.nome || p.fotos.length))) solGuardada = sol;
  sol = { ...solNova(), vendedor: s.vendedor, cliente: s.cliente, observacao: s.observacao || '', ed: { id: s.id, status: s.status, revisao: s.revisao },
    pecas: noOrcamento(s).filter((i) => !i.produto_id).map((i) => ({ id: i.id, livre: !!i.acrescentada, nome: i.nome, qtd: String(i.qtd), altura: medida(i.altura), largura: medida(i.largura), espessura: medida(i.espessura), cor: i.cor || '', cor_detalhe: i.cor_detalhe || '', necessaria_em: i.necessaria_em || '', observacao: i.observacao || '', fotos: i.fotos.filter((x) => x.tipo === 'referencia').map((x) => ({ id: x.id, mini: x.mini })) })),
    catalogo: s.itens.filter((i) => i.produto_id).map((i) => ({ id: String(i.produto_id), qtd: String(i.qtd) })) };
  if (!sol.pecas.length) sol.pecas.push(pecaNova());
  scrollTo(0, 0); navegar();
}
function desenharLista() {
  const peso = (s) => (E.vendedor ? { respondida: 0, nova: 1 } : { nova: 0, respondida: 1 })[s.status] ?? 2;
  const l = [...solicitacoes].sort((x, y) => peso(x) - peso(y) || y.id - x.id);
  $('#lista-sol').innerHTML = `<h2>${E.vendedor ? 'Minhas solicitações' : 'Solicitações recebidas'}</h2>` + tabela(['', 'Solicitação', 'Situação', ''], l.map((s) => {
    const ft = s.itens.flatMap((i) => i.fotos), c = ft.find((x) => x.tipo === 'estimada') || ft[0], prazo = s.itens.map((i) => i.necessaria_em).filter(Boolean).sort()[0];
    const pecas = noOrcamento(s), nomes = pecas.slice(0, 3).map((i) => `${i.qtd} × ${esc(i.nome)}`).join('<br>') + (pecas.length > 3 ? `<br>e mais ${pecas.length - 3} ${pecas.length > 4 ? 'peças' : 'peça'}` : '');
    return `<tr data-sol="${s.id}"><td class="cf">${c ? `<img class="mini" src="${esc(c.mini)}" alt="">` : '<span class="mini"></span>'}</td><td><b>${esc(s.cliente)}</b><br><span class="pequeno">${nomes}</span><br><span class="fraco pequeno">Nº ${s.id} · ${dataBR(s.data)}${E.vendedor ? '' : ` · ${esc(s.vendedor)}`}</span></td>
      <td><span class="etapa ${classeSol(s)}">${situacaoSol(s)}</span>${s.status === 'respondida' ? `<br><b class="num">${reais(totalSol(s))}</b>` : s.status === 'nova' && prazo ? `<br><span class="pequeno">Precisa até ${dataBR(prazo)}</span>` : ''}${!E.vendedor && s.status === 'nova' && noOrcamento(s).some((i) => !i.produto_id && i.venda_cent) ? `<br><span class="pequeno">${noOrcamento(s).filter((i) => i.venda_cent).length} de ${noOrcamento(s).length} com preço</span>` : ''}${!E.vendedor && s.mudancas ? '<br><span class="etapa fila">Alterada pelo vendedor</span>' : ''}</td><td class="n"><button data-sol="${s.id}" ${s.status === (E.vendedor ? 'respondida' : 'nova') ? 'class="principal"' : ''}>${!E.vendedor && s.status === 'nova' ? 'Analisar' : E.vendedor && s.status === 'respondida' ? 'Ver orçamento' : 'Ver'}</button></td></tr>`;
  }), 'Nenhuma solicitação ainda.', 'cartao-foto');
}

// ---------- fotos ----------
async function verFotoSol(id, nome) { // id da foto, ou o endereço dela
  let imagem; try { imagem = (await api('GET', typeof id === 'string' ? id : `/fotos/${id}`)).imagem; } catch (e) { avisar(e.message); return; }
  const v = document.createElement('dialog'); v.className = 'visor';
  v.innerHTML = `<img class="grande" src="${esc(imagem)}" alt="${esc(nome)}"><div class="acoes" style="margin-top:.8rem"><button type="button" id="enviar-foto">Compartilhar foto</button><button type="button" class="principal" id="fechar-foto">Fechar</button></div>`;
  document.body.append(v); v.onclose = () => v.remove(); $('#fechar-foto', v).onclick = () => v.close();
  $('#enviar-foto', v).onclick = async () => {
    const bin = atob(imagem.split(',')[1]), arq = new File([Uint8Array.from(bin, (c) => c.charCodeAt(0))], 'coisas3d.jpg', { type: 'image/jpeg' });
    if (navigator.canShare?.({ files: [arq] })) { try { await navigator.share({ files: [arq], text: nome }); } catch { /* a pessoa desistiu */ } return; }
    const a = document.createElement('a'); a.href = imagem; a.download = arq.name; a.click(); // no computador, baixa
  };
  v.showModal();
}
const tiraFotos = (i, tipo, tit) => { const l = i.fotos.filter((x) => x.tipo === tipo); return l.length ? `<div><b class="pequeno">${tit}</b><div class="fotos">${l.map((x) => `<button type="button" class="abre" data-fsol="${x.id}" data-nome="${esc(i.nome)}" aria-label="Ampliar foto de ${esc(i.nome)}"><img class="mini" src="${esc(x.mini)}" alt=""></button>`).join('')}</div></div>` : ''; };

// ---------- ver, responder e transformar em pedido ----------
async function verSolicitacao(id) {
  let s; try { s = await api('GET', `/solicitacoes/${id}`); } catch (e) { avisar(e.message); return; }
  const pecas = noOrcamento(s).filter((i) => !i.produto_id), fora = s.itens.filter((i) => i.fora), cat = s.itens.filter((i) => i.produto_id), aberta = s.status === 'nova' || s.status === 'respondida', analisar = aberta && !E.vendedor;
  const val = new Date(); val.setDate(val.getDate() + configAtual().validade_dias);
  const bloco = (i) => `<div class="peca pilha" data-item="${i.id}"><h3 style="margin:0">${i.qtd} × ${esc(i.nome)}${analisar && i.alterada ? ` <span class="etapa fila">${i.alterada === 2 ? 'Peça nova' : 'Alterada pelo vendedor'}</span>` : ''}</h3>
    <dl>${analisar && i.nome_pedido && (i.nome_pedido !== i.nome || i.qtd_pedida !== i.qtd) ? `<dt>Pedida como</dt><dd>${i.qtd_pedida} × ${esc(i.nome_pedido)}</dd>` : ''}${detalhesPeca(i, analisar && !i.orcamento_id ? 'Tamanho pedido' : 'Tamanho')}
    ${(!analisar || i.orcamento_id) && i.venda_cent ? `<dt>Preço por peça</dt><dd><b>${reais(i.venda_cent)}</b></dd>` : ''}${(!analisar || i.orcamento_id) && !E.vendedor && i.custo_cent !== null ? `<dt>Custo por peça</dt><dd>${reais(i.custo_cent)}</dd>` : ''}</dl>
    ${i.observacao ? `<p class="obs"><b>Detalhes:</b> ${esc(i.observacao)}</p>` : ''}${tiraFotos(i, 'referencia', 'Fotos de referência')}${tiraFotos(i, 'estimada', 'Foto da peça')}
    ${analisar && !i.orcamento_id ? `<fieldset><legend>Tamanho final (mm)</legend><div class="grade tres"><label>Altura <input data-r="altura" inputmode="decimal" value="${medida(i.altura)}"></label><label>Largura <input data-r="largura" inputmode="decimal" value="${medida(i.largura)}"></label><label>Profundidade <input data-r="espessura" inputmode="decimal" value="${medida(i.espessura)}"></label></div></fieldset>
      <div class="grade"><label>Custo por peça (R$) <input data-r="custo" inputmode="decimal" value="${i.custo_cent === null ? '' : decimal(i.custo_cent)}"></label><label>Preço por peça (R$) <input data-r="venda" inputmode="decimal" value="${i.venda_cent === null ? '' : decimal(i.venda_cent)}"></label></div>
` : ''}${analisar ? `<div class="grade"><button type="button" data-calc="${i.id}">${i.orcamento_id ? 'Editar na calculadora' : 'Calcular na calculadora'}</button>${i.orcamento_id && !i.acrescentada ? `<button type="button" data-peca="desvincular" data-id="${i.id}">Desvincular orçamento nº ${i.orcamento_id}</button>` : ''}${i.acrescentada ? `<button type="button" data-peca="retirar" data-id="${i.id}">Retirar da solicitação</button>` : `<button type="button" data-peca="fora" data-id="${i.id}">Deixar fora</button>`}</div>
      <label>${i.fotos.some((x) => x.tipo === 'estimada') ? 'Trocar a foto' : 'Foto'} da peça para o cliente (opcional) <input type="file" accept="image/*" data-r="imagem"></label>` : ''}</div>`;
  const msg = `Olá, ${s.cliente}! Aqui é ${s.vendedor}, da Coisas 3D.\n\nSeu orçamento ficou pronto:\n${noOrcamento(s).map((i) => `${i.qtd} × ${i.nome}${tamanho(i) ? ` (${tamanhoExtenso(i)})` : ''}: ${reais((i.venda_cent || 0) * i.qtd)}`).join('\n')}\nTotal: ${reais(totalSol(s))}\n${s.entrega_prevista ? `Entrega prevista: ${dataBR(s.entrega_prevista)}\n` : ''}\nVálido até ${s.validade ? dataBR(s.validade) : ''}. Posso confirmar?`;
  const pronta = s.status === 'respondida' && !solVencida(s);
  const paraEnviar = pecas.flatMap((i) => { const x = i.fotos.find((y) => y.tipo === 'estimada'); return x ? [{ nome: `${i.qtd} × ${i.nome}`, preco: reais((i.venda_cent || 0) * i.qtd), carregar: async () => (await api('GET', `/fotos/${x.id}`)).imagem }] : []; });
  const f = janela(`<h2>Solicitação nº ${s.id}</h2><p style="margin:0"><span class="etapa ${classeSol(s)}">${situacaoSol(s)}</span></p>
    <dl><dt>Cliente</dt><dd>${esc(s.cliente)}</dd><dt>Vendedor</dt><dd>${esc(s.vendedor)}</dd><dt>Pedida em</dt><dd>${dataBR(s.data)}</dd>${!analisar && s.entrega_prevista ? `<dt>Entrega prevista</dt><dd>${dataBR(s.entrega_prevista)}</dd>` : ''}${!analisar && s.validade ? `<dt>Válido até</dt><dd>${dataBR(s.validade)}</dd>` : ''}</dl>
    ${s.observacao ? `<p class="obs"><b>Observação:</b> ${esc(s.observacao)}</p>` : ''}${s.motivo ? `<p class="obs"><b>Encerrada porque:</b> ${esc(s.motivo)}</p>` : ''}${!analisar && s.recado ? `<p class="obs"><b>Recado do Jellison:</b> ${esc(s.recado)}</p>` : ''}
    ${analisar && s.mudancas ? `<div class="alerta-prod"><b>O que ${esc(s.vendedor)} mudou:</b><ul class="mudancas">${s.mudancas.split('\n').map((x) => `<li>${esc(x[0].toUpperCase() + x.slice(1))}</li>`).join('')}</ul>Confira os preços antes de enviar.</div>` : ''}
    ${pecas.map(bloco).join('')}
    ${fora.length ? `<div><b class="pequeno">${analisar ? 'Pedidas pelo vendedor, fora do orçamento' : 'Peças pedidas que não entraram'}</b><ul class="cats">${fora.map((i) => `<li><span>${i.qtd} × ${esc(i.nome)}</span>${analisar ? `<button type="button" data-peca="incluir" data-id="${i.id}">Voltar a incluir</button>` : ''}</li>`).join('')}</ul></div>` : ''}
    ${analisar ? '<div class="grade"><button type="button" id="outra-peca">+ Orçar outra peça</button><button type="button" id="vincular">Vincular orçamentos prontos</button></div>' : ''}
    ${cat.length ? `<div><b class="pequeno">Produtos do catálogo</b><table><tbody>${cat.map((i) => `<tr><td>${i.qtd} × ${esc(i.nome)}</td><td class="n">${i.venda_cent ? reais(i.venda_cent * i.qtd) : 'Indisponível'}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${s.status === 'respondida' || (analisar && totalSol(s)) ? `<div class="total"><span>${s.status === 'respondida' ? 'Total' : 'Total até agora'}</span><strong class="num">${reais(totalSol(s))}</strong></div>` : ''}
    ${analisar ? `<div class="grade"><label>Entrega prevista <input type="date" name="entrega" value="${s.entrega_prevista || ''}"></label><label>Orçamento vale até <input type="date" name="validade" min="${hoje()}" value="${s.validade && s.validade >= hoje() ? s.validade : iso(val)}"></label></div>
      <label>Recado para o vendedor (opcional) <textarea name="recado" rows="2" maxlength="1000">${esc(s.recado)}</textarea></label>` : ''}
    ${pronta ? `<div class="grade">${botaoZap(msg, 'claro')}<button type="button" class="principal" id="converter">Transformar em pedido</button></div>${dicaZap(paraEnviar.length)}` : ''}
    ${E.vendedor && aberta ? '<button type="button" id="alterar">Alterar este pedido</button>' : ''}
    ${solVencida(s) && E.vendedor ? '<p class="alerta-prod">A validade passou. Peça ao Jellison para atualizar o orçamento.</p>' : ''}
    <label class="motivo" hidden>Por que encerrar? <input name="motivo" maxlength="200" placeholder="Ex.: cliente desistiu"></label>
    <p class="erro" role="alert"></p><div class="acoes"><button type="button" data-fechar>Fechar</button>${aberta ? '<button type="button" class="perigo" id="encerrar">Encerrar</button>' : s.status === 'encerrada' && !E.vendedor ? '<button type="button" class="perigo" id="apagar">Era teste: apagar</button>' : ''}${analisar ? `<button type="button" id="rascunho">Guardar rascunho</button><button class="${pronta ? '' : 'principal'}">${s.status === 'respondida' ? 'Atualizar orçamento' : 'Enviar ao vendedor'}</button>` : ''}</div>`,
  async (f) => { const { avisados } = await responder(f, s.id, true); avisar(`Orçamento da solicitação nº ${s.id} enviado para ${s.vendedor}.`); navegar(); const total = totalSol(await api('GET', `/solicitacoes/${s.id}`)); setTimeout(() => avisarVendedor(s, total, avisados)); });
  f.dataset.revisao = s.revisao || 0;
  if (!analisar) f.onsubmit = (ev) => ev.preventDefault();
  if (pronta) ligarZap(f, msg, paraEnviar);
  const tentar = (id, fn) => { const b = $(id, f); if (b) b.onclick = async () => { b.disabled = true; $('.erro', f).textContent = ''; try { await fn(b); } catch (e) { $('.erro', f).textContent = e.message; } b.disabled = false; }; };
  tentar('#rascunho', async () => { await responder(f, s.id, false); $('#dlg').close(); avisar('Rascunho guardado. O vendedor ainda não vê os valores.'); navegar(); });
  tentar('#encerrar', async (b) => {
    const l = $('.motivo', f);
    if (l.hidden) { l.hidden = false; b.textContent = 'Confirmar encerramento'; f.motivo.focus(); return; }
    if (!f.motivo.value.trim()) throw new Error('Informe o motivo.');
    await api('POST', `/solicitacoes/${s.id}/encerrar`, { motivo: f.motivo.value }); $('#dlg').close(); avisar('Solicitação encerrada.'); navegar();
  });
  if ($('#apagar', f)) $('#apagar', f).onclick = () => { $('#dlg').close(); apagarRegistro('solicitacoes', s.id, 'a solicitação'); };
  if ($('#alterar', f)) $('#alterar', f).onclick = () => { $('#dlg').close(); alterarSolicitacao(s); };
  if (pronta) $('#converter', f).onclick = () => { $('#dlg').close(); converter(s); };
  $$('[data-calc]', f).forEach((b) => tentar(`[data-calc="${b.dataset.calc}"]`, async () => {
    await responder(f, s.id, false); // guarda o que já foi digitado
    $('#dlg').close(); await orcarPeca(s.id, +b.dataset.calc);
  }));
  $$('[data-peca]', f).forEach((b) => tentar(`[data-peca][data-id="${b.dataset.id}"][data-peca="${b.dataset.peca}"]`, async () => {
    await responder(f, s.id, false);
    await api('PUT', `/solicitacoes/${s.id}/pecas`, { acao: b.dataset.peca, item: +b.dataset.id });
    const y = $('#dlg').scrollTop; $('#dlg').close(); navegar(); await verSolicitacao(s.id); $('#dlg').scrollTop = y;
  }));
  tentar('#outra-peca', async () => { await responder(f, s.id, false); $('#dlg').close(); await orcarPeca(s.id, null); });
  tentar('#vincular', async () => { await responder(f, s.id, false); const l = (await api('GET', '/orcamentos')).orcamentos; $('#dlg').close(); vincular(s, l); });
}
// o WhatsApp não deixa um site escrever em grupo sozinho: a mensagem vai pronta, e a pessoa escolhe o grupo
function avisarVendedor(s, total, avisados) {
  const msg = `${s.vendedor}, o orçamento de ${s.cliente} está pronto!\nSolicitação nº ${s.id}\nTotal: ${reais(total)}\n\nAbra o aplicativo C3D Gestão, toque em Orçar e depois em Ver orçamento.`;
  janela(`<h2>Orçamento enviado</h2><p style="margin:0">${avisados ? `${esc(s.vendedor)} recebe agora uma notificação no celular.` : `${esc(s.vendedor)} já vê o orçamento no aplicativo${avisados === 0 ? ', mas ainda não ligou as notificações no celular' : ''}.`} Se quiser, avise também no WhatsApp: a mensagem vai pronta, é só escolher a conversa.</p>
    <a class="botao principal" id="avisar-zap" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">Avisar no WhatsApp</a><p class="erro"></p><div class="acoes"><button type="button" data-fechar>Fechar</button></div>`, async () => {});
}
async function responder(f, id, pronto) {
  const itens = [], revisao = +f.dataset.revisao;
  for (const d of $$('[data-item]', f)) {
    const v = (k) => $(`[data-r=${k}]`, d).value, dinheiro = (k, n) => (v(k).trim() ? lerDinheiro(v(k), n) : null), arq = $('[data-r=imagem]', d).files[0];
    if (!$('[data-r=custo]', d)) { if (arq) itens.push({ id: +d.dataset.item, imagem: await prepararFoto(arq) }); continue; } // o orçamento vinculado já tem os valores
    itens.push({ id: +d.dataset.item, custo_cent: dinheiro('custo', 'Custo'), venda_cent: dinheiro('venda', 'Preço'), altura: lerMedida(v('altura'), 'Altura'), largura: lerMedida(v('largura'), 'Largura'), espessura: lerMedida(v('espessura'), 'Profundidade'), ...(arq ? { imagem: await prepararFoto(arq) } : {}) });
  }
  if (pronto && itens.some((i) => i.venda_cent < i.custo_cent) && !f.dataset.ciente) { f.dataset.ciente = '1'; throw new Error('Atenção: há preço menor que o custo. Se é isso mesmo, clique de novo.'); }
  return api('PUT', `/solicitacoes/${id}/resposta`, { itens, pronto, revisao, entrega_prevista: f.entrega.value || null, validade: f.validade.value || null, recado: f.recado.value }, 90000);
}
const detalhesPeca = (i, rotulo) => `${tamanho(i) ? `<dt>${rotulo}</dt><dd>${tamanho(i)}</dd>` : ''}${i.cor ? `<dt>Cor</dt><dd>${CORES[i.cor]}${i.cor_detalhe ? `: ${esc(i.cor_detalhe)}` : ''}</dd>` : ''}${i.necessaria_em ? `<dt>Cliente precisa em</dt><dd>${dataBR(i.necessaria_em)}</dd>` : ''}`;

// ---------- a calculadora dentro da solicitação ----------
// Cada peça calculada vira um orçamento salvo, já ligado à solicitação.
const rascunhos = new Map(); // o que foi digitado em cada peça e ainda não foi guardado
const chaveRasc = (id, item) => `${id}-${item || 'nova'}`;
async function orcarPeca(id, item) { // item vazio = peça que o vendedor não pediu
  const s = await api('GET', `/solicitacoes/${id}`), i = s.itens.find((x) => x.id === item), rasc = rascunhos.get(chaveRasc(id, item));
  if (rasc) orc = rasc;
  else if (i?.orcamento_id) {
    const o = (await api('GET', '/orcamentos')).orcamentos.find((x) => x.id === i.orcamento_id);
    if (!o) throw new Error('O orçamento desta peça não foi encontrado. Atualize a tela.');
    abaOrcar = 'calculadora'; abrirEdicaoSol(o);
  } else orc = { ...orcNovo(), descricao: i?.nome || '', qtd: String(i?.qtd || 1), ...Object.fromEntries(['altura', 'largura', 'espessura'].map((k) => [k, medida(i?.[k])])), entrega: s.entrega_prevista && s.entrega_prevista >= hoje() ? s.entrega_prevista : '' };
  Object.assign(orc, { cliente: s.cliente, vendedor: s.vendedor, sol: { id, item: i ? i.id : null, s, chave: orc.sol?.chave || crypto.randomUUID() } });
  abaOrcar = 'calculadora'; scrollTo(0, 0); await navegar();
}
function abrirEdicaoSol(o) { orc = { ...orcNovo(), ...structuredClone(o.dados), descricao: o.descricao, qtd: String(o.qtd), sol: undefined, ed: { id: o.id, unit_cent: o.unit_cent, validade: o.validade, entrega: o.dados.entrega, mini: o.foto_mini } }; }
function faixaSol() {
  const { s, item } = orc.sol, pecas = noOrcamento(s).filter((i) => !i.produto_id), i = pecas.find((x) => x.id === item);
  return `<section class="cartao pilha" id="faixa-sol"><div class="topo" style="margin:0"><h2 style="margin:0 auto 0 0">Solicitação nº ${s.id}, ${esc(s.cliente)}</h2><button type="button" id="voltar-sol">Voltar à solicitação</button></div>
    <div class="pecas-sol" role="group" aria-label="Peças da solicitação">${pecas.map((p) => `<button type="button" data-ir="${p.id}" aria-pressed="${p.id === item}"><b>${p.qtd} × ${esc(p.nome)}</b><span class="${p.venda_cent ? '' : 'zero'}">${p.venda_cent ? reais(p.venda_cent) : 'Falta orçar'}</span></button>`).join('')}<button type="button" data-ir="" aria-pressed="${!item}"><b>+ Outra peça</b><span>Acrescentar</span></button></div>
    ${i ? `${detalhesPeca(i, 'Tamanho') ? `<dl>${detalhesPeca(i, 'Tamanho')}</dl>` : ''}${i.observacao ? `<p class="obs"><b>Detalhes:</b> ${esc(i.observacao)}</p>` : ''}${tiraFotos(i, 'referencia', 'Fotos de referência')}` : '<p class="fraco" style="margin:0">Peça nova: preencha o nome e calcule. Ela entra nesta solicitação.</p>'}${s.observacao ? `<p class="obs"><b>Observação do vendedor:</b> ${esc(s.observacao)}</p>` : ''}</section>`;
}
const botoesSol = () => '<button class="principal" id="guardar-sol">Guardar esta peça</button><button type="button" id="guardar-outra">Guardar e acrescentar outra</button>';
function ligarSol() {
  const { id, item, s, chave } = orc.sol, erro = $('#painel .erro');
  $('#f-orc [name=cliente]').closest('label').hidden = true; // cliente e vendedor são os da solicitação
  const ir = async (fn) => { try { await fn(); } catch (e) { erro.textContent = e.message; } };
  const guardarRasc = () => rascunhos.set(chaveRasc(id, item), orc);
  const voltar = async () => { orc = orcNovo(); abaOrcar = 'solicitacoes'; scrollTo(0, 0); await navegar(); await verSolicitacao(id); };
  $('#voltar-sol').onclick = () => ir(async () => { guardarRasc(); await voltar(); });
  $('.pecas-sol').onclick = (ev) => { const b = ev.target.closest('[data-ir]'); if (b && b.getAttribute('aria-pressed') !== 'true') ir(async () => { guardarRasc(); await orcarPeca(id, +b.dataset.ir || null); }); };
  const guardar = async (outra) => {
    const r = conferirOrc(); if (!r) return;
    orc.descricao = orc.descricao.trim();
    if (!orc.descricao) { erro.textContent = 'Informe o nome da peça.'; return; }
    const bs = $$('#painel button, .pecas-sol button'); bs.forEach((b) => { b.disabled = true; });
    try {
      const val = new Date(); val.setDate(val.getDate() + configAtual().validade_dias);
      const validade = [s.validade, orc.ed?.validade].find((v) => v && v >= hoje()) || iso(val), corpo = corpoOrc(r, validade);
      if (orc.ed) await api('PUT', `/orcamentos/${orc.ed.id}`, corpo, 90000);
      else await api('POST', '/orcamentos', { chave, data: hoje(), ...corpo, solicitacao: { id, item } }, 90000);
      rascunhos.delete(chaveRasc(id, item));
      const nova = await api('GET', `/solicitacoes/${id}`), falta = noOrcamento(nova).find((i) => !i.produto_id && !i.venda_cent);
      avisar(`"${orc.descricao}" guardada na solicitação.`);
      orc = orcNovo();
      if (outra) await orcarPeca(id, null); else if (falta) await orcarPeca(id, falta.id); else await voltar();
    } catch (e) { erro.textContent = e.message; bs.forEach((b) => { b.disabled = false; }); }
  };
  $('#guardar-sol').onclick = () => guardar(false); $('#guardar-outra').onclick = () => guardar(true);
}

// ---------- vincular orçamentos já salvos ----------
// "Alifer", "Aliffer" e "Allifer" contam como o mesmo cliente
const nomeSimples = (n) => semAcento(n.trim().split(/\s+/)[0]).replace(/(.)\1+/g, '$1');
function vincular(s, l) {
  const livres = l.filter((o) => !o.solicitacao_id && !o.pedido_id && o.status !== 'recusado'), dele = (o) => nomeSimples(o.cliente) === nomeSimples(s.cliente);
  livres.sort((a, b) => dele(b) - dele(a) || b.id - a.id);
  const pecas = s.itens.filter((i) => !i.produto_id && !i.orcamento_id && !i.fora);
  const f = janela(`<h2>Vincular orçamentos à solicitação nº ${s.id}</h2><p style="margin:0">Marque os orçamentos feitos para <b>${esc(s.cliente)}</b>. Cada um entra como uma peça, com o custo e o preço já calculados.</p>
    ${livres.length ? `<label>Buscar <input type="search" name="busca" placeholder="Cliente, peça ou número"></label><ul class="cats vincular">${livres.map((o) => `<li data-busca="${esc(semAcento(`${o.id} ${o.cliente} ${o.descricao}`))}"><label class="escolhe"><input type="checkbox" value="${o.id}"><span><b>${o.qtd} × ${esc(o.descricao)}</b><br><span class="pequeno fraco">Nº ${o.id} · ${esc(o.cliente)} · ${dataBR(o.data)}</span></span><b class="num">${reais(o.unit_cent * o.qtd)}</b></label>
      ${pecas.length ? `<label class="entra" hidden>Entra como <select><option value="">Peça nova</option>${pecas.map((p, k) => `<option value="${p.id}">No lugar de: ${p.qtd} × ${esc(p.nome)}${pecas.length > 1 ? ` (peça ${k + 1})` : ''}</option>`).join('')}</select></label>` : ''}</li>`).join('')}</ul>` : '<p class="vazio">Não há orçamentos livres para vincular.</p>'}
    <p class="erro" role="alert"></p><div class="acoes"><button type="button" id="volta-sol">Voltar</button>${livres.length ? '<button class="principal">Vincular</button>' : ''}</div>`, async (f) => {
    const orcs = $$('li', f).filter((li) => $('input', li).checked).map((li) => ({ id: +$('input', li).value, item: +$('select', li)?.value || null }));
    if (!orcs.length) throw new Error('Marque pelo menos um orçamento.');
    await api('PUT', `/solicitacoes/${s.id}/pecas`, { acao: 'vincular', orcamentos: orcs });
    avisar(orcs.length > 1 ? `${orcs.length} orçamentos vinculados.` : 'Orçamento vinculado.'); navegar(); setTimeout(() => verSolicitacao(s.id)); // abre depois que esta janela fechar
  });
  $('#volta-sol', f).onclick = () => { $('#dlg').close(); verSolicitacao(s.id); };
  f.oninput = (ev) => {
    if (ev.target.type === 'checkbox') { const e = $('.entra', ev.target.closest('li')); if (e) e.hidden = !ev.target.checked; }
    if (ev.target.name === 'busca') { const t = semAcento(ev.target.value.trim()); $$('li', f).forEach((li) => { li.hidden = !li.dataset.busca.includes(t) && !$('input', li).checked; }); }
  };
}
function converter(s) {
  const pecas = noOrcamento(s).filter((i) => !i.produto_id), cat = new Map();
  for (const i of s.itens) if (i.produto_id) cat.set(i.produto_id, (cat.get(i.produto_id) || 0) + i.qtd);
  const falta = () => [...cat].map(([id, q]) => { const p = E.produtos.find((x) => x.id === id); return p ? faltam(p, q) : 0; });
  const f = janela(`<h2>Transformar em pedido?</h2><dl><dt>Cliente</dt><dd>${esc(s.cliente)}</dd><dt>Vendedor</dt><dd>${esc(s.vendedor)}</dd><dt>Entrega prevista</dt><dd>${s.entrega_prevista ? dataBR(s.entrega_prevista) : 'A definir'}</dd></dl>
    <table><tbody>${noOrcamento(s).map((i) => `<tr><td>${i.qtd} × ${esc(i.nome)}</td><td class="n">${reais((i.venda_cent || 0) * i.qtd)}</td></tr>`).join('')}</tbody></table><div class="total"><span>Total</span><strong class="num" id="tot-sol">${reais(totalSol(s))}</strong></div>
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
