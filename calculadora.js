'use strict';
// Calculadora de preço e orçamentos. Usa as funções de app.js.
// Os valores de verdade ficam no banco (Orçar > Parâmetros), nunca aqui: este código é público.
const SEM_VALORES = { hora_maquina: 0, hora_manual: 0, falha: 0, lucro: 0, arredondar: 'nao', validade_dias: 7,
  canais: [{ nome: 'Venda externa', taxa: 0, fixa: 0 }], filamentos: [{ nome: 'Filamento padrão', kg: 0 }], insumos: [] };
const configAtual = () => E.config || SEM_VALORES;
let orc = orcNovo();
let orcamentos = [];
function orcNovo() {
  return { descricao: '', cliente: '', makerworld: '', altura: '', largura: '', espessura: '', entrega: '', vendedor: '', qtd: '1', horas: '', minutos: '', rende: '1', manual: '', lucro: '', canal: 0, combinado: '',
    materiais: [{ nome: '', g: '' }], insumos: [] };
}
// "12,5" ou "12.5" viram 12.5; vazio vira 0; inválido vira NaN
function num(v) {
  let s = String(v ?? '').trim();
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return /^\d*\.?\d+$|^\d+\.$/.test(s) ? Number(s) : NaN;
}
function arredondar(cent, modo) {
  if (modo === '50') return Math.ceil(cent / 50) * 50;
  if (modo === '90') return Math.ceil((cent - 90) / 100) * 100 + 90;
  return cent;
}
/* Fórmula da calculadora original, com os itens a mais da planilha:
   custo = (material + máquina + trabalho + insumos) + reserva para falhas
   preço = (custo + lucro sobre o custo + taxa fixa) / (1 - taxa do canal) */
function calcular(o, cfg) {
  const canal = cfg.canais[o.canal] || cfg.canais[0], rende = num(o.rende) || 1;
  const material = o.materiais.reduce((a, m) => a + num(m.g) * ((cfg.filamentos.find((f) => f.nome === m.nome) || cfg.filamentos[0]).kg / 1000), 0) / rende;
  const horas = (num(o.horas) + num(o.minutos) / 60) / rende;
  const maquina = horas * cfg.hora_maquina;
  const manual = num(o.manual) / 60 * cfg.hora_manual;
  const insumos = o.insumos.reduce((a, i) => a + num(i.q) * (cfg.insumos.find((x) => x.nome === i.nome)?.custo || 0), 0);
  const base = material + maquina + manual + insumos, falha = base * cfg.falha / 100, custo = base + falha;
  const lucro = String(o.lucro).trim() ? num(o.lucro) : cfg.lucro;
  const sugerido = (c) => arredondar(Math.round(((custo * (1 + lucro / 100) + c.fixa) / (1 - c.taxa / 100)) * 100), cfg.arredondar);
  const minimo = Math.ceil(((custo + canal.fixa) / (1 - canal.taxa / 100)) * 100 - 1e-6);
  const valido = [material, maquina, manual, insumos, lucro].every((x) => isFinite(x)) && custo > 0;
  const preco = String(o.combinado).trim() ? centavos(o.combinado) : sugerido(canal);
  const taxas = preco * canal.taxa / 100 + canal.fixa * 100;
  return { valido, canal, material, maquina, manual, insumos, falha, custo, sugerido: sugerido(canal), porCanal: cfg.canais.map((c) => [c.nome, sugerido(c)]), minimo, preco, taxas, ganho: preco - taxas - custo * 100, qtd: num(o.qtd) };
}

// ---------- tela ----------
async function telaOrcar() {
  const cfg = configAtual(), tela = $('#tela');
  tela.onclick = null;
  if (!orc.vendedor) orc.vendedor = pedido.vendedor;
  tela.innerHTML = `<div class="topo"><h1>Orçar</h1>${orc.sol || orc.ed ? '' : '<button id="limpar">Limpar</button>'}<button id="par">Parâmetros</button></div>${abas()}
  ${E.config ? '' : '<p class="alerta-calc">Antes de calcular, preencha os valores em <b>Parâmetros</b>.</p>'}
  ${orc.sol ? faixaSol() : orc.ed ? faixaEdicao() : ''}
  <datalist id="clientes">${E.clientes.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
  <div class="venda"><form id="f-orc" class="cartao pilha" novalidate>
    <label>Nome do cliente <input name="cliente" list="clientes" maxlength="120" autocomplete="off" value="${esc(orc.cliente)}"></label>
    <label>Nome da peça <input name="descricao" maxlength="120" placeholder="Ex.: Vaso geométrico" value="${esc(orc.descricao)}"></label>
    <label>Código do produto no Maker World (opcional) <input name="makerworld" maxlength="200" placeholder="Ex.: 3056321, ou cole o link" value="${esc(orc.makerworld)}"></label>
    <div id="foto-orc"></div>
    <fieldset><legend>Tamanho em milímetros (opcional)</legend><div class="grade tres"><label>Altura <input name="altura" inputmode="decimal" value="${esc(orc.altura)}"></label><label>Largura <input name="largura" inputmode="decimal" value="${esc(orc.largura)}"></label><label>Profundidade <input name="espessura" inputmode="decimal" value="${esc(orc.espessura)}"></label></div></fieldset>
    <div>${cfg.filamentos.length > 1 ? '<h2>Peso total da peça, por filamento (gramas)</h2>' : ''}<div id="materiais"></div><button type="button" id="mais-mat" class="texto" ${cfg.filamentos.length > 1 ? '' : 'hidden'}>+ Outra cor ou filamento</button></div>
    <fieldset><legend>Tempo total de impressão</legend><div class="grade"><label>Horas <input name="horas" inputmode="decimal" placeholder="Ex.: 10 ou 10,2" value="${esc(orc.horas)}"></label><label>Minutos <input name="minutos" inputmode="decimal" value="${esc(orc.minutos)}"></label></div><p class="fraco pequeno" id="tempo" style="margin:.35rem 0 0"></p></fieldset>
    <div class="grade"><label>Quantidade <input name="qtd" inputmode="numeric" value="${esc(orc.qtd)}"></label>
      <label ${cfg.canais.length > 1 ? '' : 'hidden'}>Onde vai vender <select name="canal">${cfg.canais.map((c, i) => `<option value="${i}" ${i === +orc.canal ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></label></div>
    <label>Data prevista para entrega (opcional) <input type="date" name="entrega" min="${hoje()}" value="${esc(orc.entrega)}"></label>
    <details ${orc.insumos.length || orc.manual || orc.lucro || orc.rende !== '1' ? 'open' : ''}><summary>Mais opções</summary><div class="pilha">
      <div ${cfg.insumos.length ? '' : 'hidden'}><b class="pequeno">Embalagem e insumos, por peça</b><div id="insumos"></div><button type="button" id="mais-ins" class="texto">+ Adicionar insumo</button></div>
      <div class="grade"><label ${cfg.hora_manual ? '' : 'hidden'}>Trabalho manual por peça (min) <input name="manual" inputmode="decimal" value="${esc(orc.manual)}"></label>
      <label>Lucro sobre o custo (%) <input name="lucro" inputmode="decimal" placeholder="${String(cfg.lucro).replace('.', ',')}" value="${esc(orc.lucro)}"></label>
      <label>Peças por impressão <input name="rende" inputmode="numeric" value="${esc(orc.rende)}"></label></div>
      <p class="fraco pequeno" style="margin:0">Se a mesa imprime várias peças de uma vez, informe acima o peso e o tempo da mesa inteira.</p></div></details>
  </form>
  <section class="cartao pilha preco" id="painel"><div><span class="fraco">Preço sugerido por peça</span><div class="valor num" id="sug"></div></div>
    <label>Preço combinado por peça (opcional) <input id="combinado" inputmode="decimal" placeholder="Igual ao sugerido" value="${esc(orc.combinado)}"></label>
    <p class="alerta" id="alerta" role="status"></p>${orc.ed ? '<p class="alerta-calc" id="antes" role="status"></p>' : ''}
    <div class="total"><span id="tot-r"></span><strong class="num" id="tot"></strong></div>
    <details id="custos" open><summary>Detalhamento de custos</summary><div id="det"></div></details>
    <p class="erro" role="alert"></p>${orc.sol ? botoesSol() : orc.ed ? '<button class="principal" id="salvar">Salvar alterações</button><button type="button" id="largar">Sair sem salvar</button>' : '<button class="principal" id="salvar">Salvar orçamento</button>'}</section></div>
  <section class="cartao" style="margin-top:1rem" ${orc.sol ? 'hidden' : ''}><div class="topo"><h2 style="margin:0 auto 0 0">Orçamentos</h2></div>
    <form id="filtros" class="grade"><label>Buscar <input name="busca" type="search" placeholder="Cliente, peça ou número"></label><label>Situação <select name="status"><option value="">Todos</option><option value="aberto">Abertos</option><option value="aprovado">Aprovados</option><option value="recusado">Recusados</option></select></label></form>
    <div id="res"><p class="vazio">Carregando...</p></div></section>`;
  const f = $('#f-orc');
  f.onsubmit = (ev) => ev.preventDefault();
  f.oninput = (ev) => {
    const t = ev.target, l = t.closest('.linha');
    // link do Maker World colado: fica só o código
    if (t.name === 'makerworld') { const m = /models\/(\d+)/.exec(t.value); if (m) t.value = m[1]; }
    if (l) orc[l.dataset.lista][+l.dataset.i][t.dataset.c] = t.value; else if (t.name) orc[t.name] = t.value;
    mostrarPreco();
  };
  f.onclick = (ev) => {
    const b = ev.target.closest('.linha button'); if (!b) return;
    const l = b.closest('.linha'); orc[l.dataset.lista].splice(+l.dataset.i, 1); linhasOrc(); mostrarPreco();
  };
  desenharFotoOrc();
  f.onchange = async (ev) => {
    const t = ev.target; if (t.type !== 'file' || !t.files[0]) return;
    const dono = orc; // se a pessoa trocar de peça enquanto a foto carrega, ela fica na peça certa
    try { dono.foto = await prepararFoto(t.files[0]); if (dono === orc) desenharFotoOrc(); } catch (e) { const p = $('#painel .erro'); if (p) p.textContent = e.message; }
  };
  $('#mais-mat').onclick = () => { orc.materiais.push({ nome: cfg.filamentos[0].nome, g: '' }); linhasOrc(); };
  $('#mais-ins').onclick = () => {
    if (!cfg.insumos.length) { avisar('Cadastre os insumos em Parâmetros.'); return; }
    orc.insumos.push({ nome: cfg.insumos[0].nome, q: '1' }); linhasOrc(); mostrarPreco();
  };
  $('#combinado').oninput = (ev) => { orc.combinado = ev.target.value; mostrarPreco(); };
  if ($('#limpar')) $('#limpar').onclick = () => { const v = orc.vendedor; orc = orcNovo(); orc.vendedor = v; telaOrcar(); };
  $('#par').onclick = () => parametros(cfg);
  if (orc.sol) ligarSol(); else $('#salvar').onclick = salvarOrcamento;
  if (!orc.sol && orc.ed) $('#largar').onclick = () => { const v = orc.vendedor; orc = orcNovo(); orc.vendedor = v; telaOrcar(); };
  $('#filtros').onsubmit = (ev) => ev.preventDefault(); $('#filtros').oninput = mostrarOrcamentos;
  $('#res').onclick = (ev) => { const b = ev.target.closest('[data-orc],[data-edorc],[data-pedorc]'); if (!b) return; const o = orcamentos.find((x) => x.id === +(b.dataset.orc || b.dataset.edorc || b.dataset.pedorc)); if (b.dataset.pedorc) converterOrc(o); else if (b.dataset.orc) verOrcamento(o); else abrirEdicao(o); };
  linhasOrc(); mostrarPreco();
  const alvo = $('#res');
  try { orcamentos = (await api('GET', '/orcamentos')).orcamentos; if (alvo.isConnected) mostrarOrcamentos(); } catch (e) { if (alvo.isConnected) alvo.innerHTML = `<p class="erro">${esc(e.message)}</p>`; }
}
// foto que o cliente vai receber: orc.foto vazio = não mexeu; null = tirou; objeto = foto nova
function desenharFotoOrc() {
  const pedida = orc.sol?.s.itens.find((i) => i.id === orc.sol.item)?.fotos.find((x) => x.tipo === 'estimada')?.mini, atual = orc.foto === null ? null : orc.foto?.mini || orc.ed?.mini || pedida;
  $('#foto-orc').innerHTML = `<b class="pequeno">Foto da peça para o cliente (opcional)</b><div class="campo-foto" style="margin-top:.35rem">${atual ? `<img class="mini" src="${esc(atual)}" alt="Foto da peça">` : '<span class="mini"></span>'}<div class="pilha" style="gap:.4rem"><input type="file" accept="image/*" aria-label="Escolher a foto da peça">${orc.foto || (orc.ed?.mini && orc.foto !== null) ? '<button type="button" class="texto" id="tirar-foto">Tirar a foto</button>' : ''}</div></div>`;
  const b = $('#tirar-foto'); if (b) b.onclick = () => { orc.foto = orc.ed?.mini ? null : undefined; desenharFotoOrc(); };
}
function linhasOrc() {
  const cfg = configAtual();
  if (cfg.filamentos.length === 1) orc.materiais = [{ nome: cfg.filamentos[0].nome, g: orc.materiais[0].g }];
  for (const m of orc.materiais) if (!cfg.filamentos.some((x) => x.nome === m.nome)) m.nome = cfg.filamentos[0].nome;
  orc.insumos = orc.insumos.filter((i) => cfg.insumos.some((x) => x.nome === i.nome));
  const sel = (l, v, rot) => `<select data-c="nome" aria-label="${rot}">${l.map((x) => `<option ${x.nome === v ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select>`;
  if (cfg.filamentos.length === 1) $('#materiais').innerHTML = `<div class="linha uma" data-lista="materiais" data-i="0"><label>Peso total da peça (gramas) <input data-c="g" inputmode="decimal" placeholder="Ex.: 150" value="${esc(orc.materiais[0].g)}"></label></div>`;
  else $('#materiais').innerHTML = orc.materiais.map((m, i) => `<div class="linha" data-lista="materiais" data-i="${i}">${sel(cfg.filamentos, m.nome, 'Filamento')}<input data-c="g" inputmode="decimal" placeholder="gramas" aria-label="Peso em gramas" value="${esc(m.g)}"><button type="button" aria-label="Remover filamento" ${orc.materiais.length < 2 ? 'disabled' : ''}>×</button></div>`).join('');
  $('#insumos').innerHTML = orc.insumos.map((m, i) => `<div class="linha" data-lista="insumos" data-i="${i}">${sel(cfg.insumos, m.nome, 'Insumo')}<input data-c="q" inputmode="decimal" aria-label="Quantidade do insumo" value="${esc(m.q)}"><button type="button" aria-label="Remover insumo">×</button></div>`).join('');
}
function mostrarPreco() {
  const r = calcular(orc, configAtual()), pronto = r.valido && isFinite(r.sugerido), ok = pronto && r.preco > 0;
  const cfg = configAtual(), min = Math.round((num(orc.horas) + num(orc.minutos) / 60) * 60);
  $('#tempo').textContent = isNaN(min) ? 'Tempo inválido: use só números.' : min ? `Tempo total: ${Math.floor(min / 60)} h ${min % 60} min` : 'Pode usar fração: 10,2 horas é o mesmo que 10 horas e 12 minutos.';
  $('#sug').textContent = pronto ? reais(r.sugerido) : 'R$ --';
  $('#tot-r').textContent = r.qtd > 1 ? `Total de ${r.qtd} peças` : 'Total';
  $('#tot').textContent = ok && r.qtd >= 1 ? reais(r.preco * Math.floor(r.qtd)) : 'R$ --';
  $('#alerta').textContent = !ok ? (pronto ? 'Preço combinado inválido.' : '') : r.preco < r.minimo ? `Prejuízo: o mínimo para não perder dinheiro é ${reais(r.minimo)} por peça.` : r.preco < r.sugerido ? 'Abaixo do sugerido, mas ainda com lucro.' : '';
  $('#painel .erro').textContent = '';
  if (orc.ed) $('#antes').textContent = ok && r.preco !== orc.ed.unit_cent ? `Estava salvo por ${reais(orc.ed.unit_cent)} por peça.` : '';
  const L = (n, v) => `<tr><td>${n}</td><td class="n">${v}</td></tr>`, c = (x) => reais(Math.round(x * 100));
  $('#det').innerHTML = !ok ? '<p class="fraco">Informe o peso ou o tempo.</p>' : `<table><tbody>${L(cfg.filamentos.length === 1 ? `Material (${reais(cfg.filamentos[0].kg / 10)}/g)` : 'Material', c(r.material))}${L(`Máquina (${reais(cfg.hora_maquina * 100)}/h)`, c(r.maquina))}${r.manual ? L('Trabalho manual', c(r.manual)) : ''}${r.insumos ? L('Embalagem e insumos', c(r.insumos)) : ''}${r.falha ? L('Reserva para falhas', c(r.falha)) : ''}
    ${L('<b>Custo por peça</b>', `<b>${c(r.custo)}</b>`)}${L(`Taxas (${esc(r.canal.nome)})`, reais(Math.round(r.taxas)))}${L('<b>Lucro por peça</b>', `<b>${reais(Math.round(r.ganho))}</b>`)}${L('Lucro sobre o preço', pct(r.ganho / r.preco))}${r.qtd > 1 ? L('Lucro total', reais(Math.round(r.ganho * r.qtd))) : ''}${L('Preço mínimo sem prejuízo', reais(r.minimo))}</tbody></table>
    ${r.porCanal.length > 1 ? `<table style="margin-top:.75rem"><thead><tr><th>Preço sugerido por canal</th><th></th></tr></thead><tbody>${r.porCanal.map(([n, v]) => L(esc(n), reais(v))).join('')}</tbody></table>` : ''}`;
}

// ---------- salvar e acompanhar ----------
// confere o que foi digitado; devolve o cálculo ou mostra o erro
function conferirOrc() {
  const r = calcular(orc, configAtual()), erro = $('#painel .erro');
  erro.textContent = !r.valido ? 'Informe o peso ou o tempo de impressão, só com números.' : !(r.preco > 0) ? 'Preço combinado inválido.' : !(Number.isInteger(r.qtd) && r.qtd > 0) ? 'Quantidade inválida.' : '';
  if (erro.textContent) return null;
  try { for (const [k, n] of [['altura', 'Altura'], ['largura', 'Largura'], ['espessura', 'Profundidade']]) lerMedida(orc[k], n); } catch (e) { erro.textContent = e.message; return null; }
  if (orc.entrega && orc.entrega < hoje() && orc.entrega !== orc.ed?.entrega) { erro.textContent = 'A data prevista para entrega já passou.'; return null; }
  return r;
}
// o que vai para o servidor, sem o que só interessa à tela
function corpoOrc(r, validade) {
  const { sol, ed, foto, ...dados } = orc;
  return { validade, vendedor: orc.vendedor, cliente: orc.cliente, descricao: orc.descricao, qtd: r.qtd, unit_cent: r.preco, custo_cent: Math.round(r.custo * 100), dados, foto };
}
function salvarOrcamento() {
  const r = conferirOrc(), ed = orc.ed; if (!r) return;
  const val = new Date(); val.setDate(val.getDate() + configAtual().validade_dias);
  const chave = crypto.randomUUID();
  janela(`<h2>${ed ? `Salvar alterações no nº ${ed.id}?` : 'Salvar orçamento'}</h2><div class="total" style="border:0;padding:0"><span>${r.qtd} × ${reais(r.preco)}</span><strong class="num">${reais(r.preco * r.qtd)}</strong></div>
    ${r.preco < r.minimo ? `<p class="erro">Atenção: este preço dá prejuízo.</p>` : ''}${ed?.sol ? `<p class="alerta-calc">Este orçamento está na solicitação nº ${ed.sol}. O preço muda lá também, e o vendedor vê o valor novo se ela já foi enviada.</p>` : ''}
    <label>Nome da peça <input name="descricao" maxlength="120" required value="${esc(orc.descricao)}"></label><label>Nome do cliente <input name="cliente" list="clientes" maxlength="120" required autocomplete="off" value="${esc(orc.cliente)}"></label>
    <fieldset><legend>Vendedor</legend>${opcoesRadio('vendedor', E.vendedores, orc.vendedor)}</fieldset><label>Válido até <input type="date" name="validade" min="${hoje()}" value="${ed && ed.validade >= hoje() ? ed.validade : iso(val)}" required></label>
    ${acoes('Salvar')}`, async (f) => {
    const vendedor = $('[name=vendedor]:checked', f)?.value;
    if (!vendedor) throw new Error('Escolha o vendedor.');
    Object.assign(orc, { descricao: f.descricao.value.trim(), cliente: f.cliente.value.trim(), vendedor });
    const corpo = corpoOrc(r, f.validade.value);
    const s = ed ? await api('PUT', `/orcamentos/${ed.id}`, corpo, 90000) : await api('POST', '/orcamentos', { chave, data: hoje(), ...corpo }, 90000);
    orc = orcNovo(); orc.vendedor = vendedor;
    avisar(`Orçamento nº ${s.id} ${ed ? 'atualizado' : 'salvo'}.`);
    await telaOrcar();
    const o = orcamentos.find((x) => x.id === s.id);
    if (o) setTimeout(() => verOrcamento(o)); // abre depois que esta janela fechar
  });
}
// aprovado e ainda sem pedido. Dentro de uma solicitação em aberto, quem vira pedido é ela
const podeVirarPedido = (o) => o.status === 'aprovado' && !o.pedido_id && !o.solicitacao_aberta;
const venceu = (o) => o.status === 'aberto' && o.validade < hoje();
const situacao = (o) => (venceu(o) ? 'Vencido' : { aberto: 'Aberto', aprovado: 'Aprovado', recusado: 'Recusado' }[o.status]);
function mostrarOrcamentos() {
  const f = $('#filtros'), t = semAcento(f.busca.value.trim());
  const l = orcamentos.filter((o) => (!f.status.value || o.status === f.status.value) && (!t || semAcento(`${o.id} ${o.cliente} ${o.descricao} ${o.dados.makerworld || ''}`).includes(t)));
  $('#res').innerHTML = tabela(['Nº', 'Data', 'Cliente', 'Peça', 'Vendedor', 'Entrega', 'Situação', '#Total', ''], l.map((o) => `<tr><td>${o.id}</td><td>${dataBR(o.data)}</td><td>${esc(o.cliente)}</td><td>${o.foto_mini ? `<img class="mini na-lista" src="${esc(o.foto_mini)}" alt="">` : ''}${o.qtd} × ${esc(o.descricao)}${o.solicitacao_id ? `<br><span class="etiqueta">Solicitação nº ${o.solicitacao_id}</span>` : ''}${o.pedido_id ? `<br><span class="etapa pronto">Pedido nº ${o.pedido_id}</span>` : ''}</td><td>${esc(o.vendedor)}</td><td>${o.dados.entrega ? dataBR(o.dados.entrega) : '--'}</td><td class="${venceu(o) ? 'zero' : ''}">${situacao(o)}</td><td class="n">${reais(o.unit_cent * o.qtd)}</td><td class="n acoes-orc">${podeVirarPedido(o) ? `<button class="principal" data-pedorc="${o.id}">Transformar em pedido</button> ` : ''}<button data-edorc="${o.id}">Editar</button> <button data-orc="${o.id}">Abrir</button></td></tr>`), 'Nenhum orçamento aqui.', 'cartoes');
}
// medidas do orçamento, que ficam guardadas como foram digitadas
const medidas = (o) => ({ altura: num(o.dados.altura) || null, largura: num(o.dados.largura) || null, espessura: num(o.dados.espessura) || null });
const tamanhoExtenso = (m) => [['altura', m.altura], ['largura', m.largura], ['profundidade', m.espessura]].filter((x) => x[1]).map(([n, v]) => `${medida(v)} mm de ${n}`).join(', ');
function pesoETempo(d) {
  const rende = num(d.rende) || 1, g = d.materiais.reduce((a, m) => a + num(m.g), 0) / rende, min = Math.round((num(d.horas) * 60 + num(d.minutos)) / rende);
  return [g ? `${g.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} g` : '--', min ? `${Math.floor(min / 60)} h ${min % 60} min` : '--'];
}
function mensagem(o) {
  return `Olá, ${o.cliente}! Aqui é ${o.vendedor}, da Coisas 3D.\n\nSeu orçamento nº ${o.id}:\n${o.qtd} × ${o.descricao}\n${tamanho(medidas(o)) ? `Tamanho: ${tamanhoExtenso(medidas(o))}\n` : ''}${o.qtd > 1 ? `Valor por peça: ${reais(o.unit_cent)}\n` : ''}Total: ${reais(o.unit_cent * o.qtd)}\n${o.dados.entrega ? `Entrega prevista: ${dataBR(o.dados.entrega)}\n` : ''}\nVálido até ${dataBR(o.validade)}. Posso confirmar?`;
}
function abrirEdicao(o) {
  orc = { ...orcNovo(), ...structuredClone(o.dados), cliente: o.cliente, descricao: o.descricao, vendedor: o.vendedor, qtd: String(o.qtd), sol: undefined, ed: { id: o.id, unit_cent: o.unit_cent, validade: o.validade, entrega: o.dados.entrega, mini: o.foto_mini, sol: o.solicitacao_aberta ? o.solicitacao_id : null, pedido: o.pedido_id } };
  telaOrcar(); scrollTo(0, 0);
}
const faixaEdicao = () => `<p class="alerta-calc">Editando o orçamento <b>nº ${orc.ed.id}</b>. Mude o que precisar e toque em <b>Salvar alterações</b>.${orc.ed.pedido ? ` O pedido nº ${orc.ed.pedido}, que já foi feito, não muda.` : ''}</p>`;
function excluirOrcamento(o) {
  janela(`<h2>Excluir o orçamento nº ${o.id}?</h2><dl><dt>Cliente</dt><dd>${esc(o.cliente)}</dd><dt>Peça</dt><dd>${o.qtd} × ${esc(o.descricao)}</dd><dt>Total</dt><dd>${reais(o.unit_cent * o.qtd)}</dd></dl>
    <p style="margin:0">Ele some de vez, e não dá para desfazer.${o.solicitacao_id ? ` Na solicitação nº ${o.solicitacao_id}, a peça continua com o custo e o preço atuais.` : ''}${o.pedido_id ? ` O pedido nº ${o.pedido_id} continua em Vendas.` : ''}</p><p class="erro" role="alert"></p><div class="acoes"><button type="button" data-fechar>Voltar</button><button class="perigo">Excluir</button></div>`, async () => {
    await api('POST', `/orcamentos/${o.id}/excluir`, {});
    if (orc.ed?.id === o.id) orc = orcNovo();
    avisar(`Orçamento nº ${o.id} excluído.`); navegar();
  });
}
const FEITA = { 'Ainda vou produzir': 'fila', 'Já está pronta': 'pronto', 'Já entreguei': 'entregue' };
function converterOrc(o) {
  const total = o.unit_cent * o.qtd;
  const f = janela(`<h2>Transformar em pedido?</h2><dl><dt>Orçamento</dt><dd>Nº ${o.id}</dd><dt>Cliente</dt><dd>${esc(o.cliente)}</dd><dt>Vendedor</dt><dd>${esc(o.vendedor)}</dd>${o.dados.entrega ? `<dt>Entrega prevista</dt><dd>${dataBR(o.dados.entrega)}</dd>` : ''}</dl>
    <table><tbody><tr><td>${o.qtd} × ${esc(o.descricao)}</td><td class="n">${reais(total)}</td></tr></tbody></table><div class="total"><span>Total</span><strong class="num">${reais(total)}</strong></div>
    <fieldset><legend>Como está a peça?</legend>${opcoesRadio('feita', Object.keys(FEITA), '')}</fieldset>
    <fieldset><legend>Forma de pagamento</legend>${opcoesRadio('pagamento', E.pagamentos, '')}</fieldset>${camposReceber()}
    <label>Data da venda <input type="date" name="data" value="${hoje()}" max="${hoje()}" required></label>
    <label>Observação (opcional) <textarea name="observacao" rows="2" maxlength="1000"></textarea></label>${acoes('Sim, confirmar')}`, async (f) => {
    const etapa = FEITA[$('[name=feita]:checked', f)?.value]; if (!etapa) throw new Error('Informe como está a peça.');
    const pagamento = $('[name=pagamento]:checked', f)?.value; if (!pagamento) throw new Error('Escolha a forma de pagamento.');
    const data = f.data.value; if (!data || data > hoje()) throw new Error('Confira a data da venda.');
    const quando = $('[name=quando]:checked', f)?.value, semRec = faltaReceber(quando, f.vence.value, data); if (semRec) throw new Error(semRec);
    // marcado como aprovado na janela anterior, mas ainda não salvo
    if (o.salvarAprovado) { await api('PUT', `/orcamentos/${o.id}`, { status: 'aprovado' }); o.status = 'aprovado'; delete o.salvarAprovado; }
    const r = await api('POST', `/orcamentos/${o.id}/converter`, { data, etapa, pagamento, ...corpoReceber(quando, f.vence.value), observacao: f.observacao.value, total_cent: total, a_produzir: etapa === 'fila' ? o.qtd : 0 });
    avisar(`Pedido nº ${r.id} gravado${etapa === 'fila' ? ' e na fila de produção' : ''}. Ele já está em Vendas.`); navegar();
  });
  $$('[name=quando]', f).forEach((r) => { r.onchange = () => mostrarVence(f, r.value); });
}
function verOrcamento(o) {
  const msg = mensagem(o), d = o.dados, [peso, tempo] = pesoETempo(d), mw = /^\d+/.exec(d.makerworld || '');
  const f = janela(`<h2>Orçamento nº ${o.id}</h2>
    <dl><dt>Cliente</dt><dd>${esc(o.cliente)}</dd><dt>Peça</dt><dd>${o.qtd} × ${esc(o.descricao)}</dd>${d.makerworld ? `<dt>Maker World</dt><dd>${mw ? `<a target="_blank" rel="noopener" href="https://makerworld.com/en/models/${mw[0]}">${esc(d.makerworld)}</a>` : esc(d.makerworld)}</dd>` : ''}
    ${tamanho(medidas(o)) ? `<dt>Tamanho</dt><dd>${tamanho(medidas(o))}</dd>` : ''}<dt>Peso total da peça</dt><dd>${peso}</dd><dt>Tempo total de impressão</dt><dd>${tempo}</dd>
    ${d.entrega ? `<dt>Entrega prevista</dt><dd>${dataBR(d.entrega)}</dd>` : ''}<dt>Válido até</dt><dd>${dataBR(o.validade)}</dd></dl>
    <div class="total"><span>Total</span><strong class="num">${reais(o.unit_cent * o.qtd)}</strong></div>
    <div class="campo-foto">${o.foto_mini ? `<button type="button" class="abre" id="ver-foto" aria-label="Ampliar a foto"><img class="mini" src="${esc(o.foto_mini)}" alt="Foto da peça"></button>` : '<span class="mini"></span>'}<label>${o.foto_mini ? 'Trocar a foto' : 'Adicionar a foto da peça'} <input type="file" accept="image/*" id="foto-rapida"></label></div>
    <div class="grade">${botaoZap(msg, 'principal')}<button type="button" id="copiar">Copiar mensagem</button></div>${dicaZap(o.foto_mini ? 1 : 0)}
    <label>Situação <select name="status">${[['aberto', 'Aberto'], ['aprovado', 'Aprovado'], ['recusado', 'Recusado']].map(([v, n]) => `<option value="${v}" ${v === o.status ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    ${o.pedido_id ? `<p class="alerta-calc">Este orçamento virou o <b>pedido nº ${o.pedido_id}</b>. Ele está em Vendas.</p>` : o.solicitacao_aberta ? `<p class="alerta-calc">Este orçamento faz parte da solicitação nº ${o.solicitacao_id}. Para virar pedido, use o botão de lá.</p>` : `<button type="button" class="principal" id="virar" ${o.status === 'aprovado' ? '' : 'hidden'}>Transformar em pedido</button>`}
    <div class="grade"><button type="button" id="editar">Editar</button><button type="button" id="refazer">Usar como base</button><button type="button" id="produto">Cadastrar no estoque</button><button type="button" class="perigo" id="excluir">Excluir</button></div>${acoes('Salvar situação', 'Fechar')}`, async (f) => {
    await api('PUT', `/orcamentos/${o.id}`, { status: f.status.value });
    o.status = f.status.value; mostrarOrcamentos(); avisar('Situação atualizada.');
  });
  $('#copiar', f).onclick = async () => { try { await navigator.clipboard.writeText(msg); avisar('Mensagem copiada.'); $('#copiar', f).textContent = 'Copiada'; } catch { $('.erro', f).textContent = 'O navegador não deixou copiar. Use o botão do WhatsApp.'; } };
  ligarZap(f, msg, o.foto_mini ? [{ nome: o.descricao, preco: reais(o.unit_cent * o.qtd), carregar: async () => (await api('GET', `/orcamentos/${o.id}/foto`)).imagem }] : []);
  if (o.foto_mini) $('#ver-foto', f).onclick = () => verFotoSol(`/orcamentos/${o.id}/foto`, o.descricao);
  $('#foto-rapida', f).onchange = async (ev) => {
    const t = ev.target; if (!t.files[0]) return;
    t.disabled = true; $('.erro', f).textContent = '';
    try {
      const nova = await prepararFoto(t.files[0]); await api('PUT', `/orcamentos/${o.id}/foto`, { foto: nova }, 90000);
      o.foto_mini = nova.mini; avisar(`Foto do orçamento nº ${o.id} salva.`); mostrarOrcamentos();
      if (f.isConnected && $('#dlg').open) { $('#dlg').close(); verOrcamento(o); }
    } catch (e) { $('.erro', f).textContent = e.message; t.disabled = false; t.value = ''; }
  };
  const virar = $('#virar', f);
  if (virar) {
    f.status.onchange = () => { virar.hidden = f.status.value !== 'aprovado'; };
    virar.onclick = () => { $('#dlg').close(); converterOrc({ ...o, salvarAprovado: o.status !== 'aprovado' }); };
  }
  $('#editar', f).onclick = () => { $('#dlg').close(); abrirEdicao(o); };
  $('#excluir', f).onclick = () => { $('#dlg').close(); excluirOrcamento(o); };
  $('#refazer', f).onclick = () => { orc = { ...orcNovo(), ...structuredClone(o.dados), entrega: '', sol: undefined, ed: undefined, foto: undefined }; $('#dlg').close(); telaOrcar(); scrollTo(0, 0); };
  $('#produto', f).onclick = () => { $('#dlg').close(); editarProduto(null, { ...medidas(o), codigo: /^\d+$/.test(d.makerworld || '') ? d.makerworld : '', nome: o.descricao, custo_cent: o.custo_cent, venda_cent: o.unit_cent }); };
}

// ---------- parâmetros ----------
const vir = (n) => String(n).replace('.', ',');
function parametros(c) {
  const linha = { canais: (x) => `<div class="linha tres"><input aria-label="Canal" value="${esc(x.nome)}"><input inputmode="decimal" aria-label="Taxa em %" placeholder="%" value="${vir(x.taxa)}"><input inputmode="decimal" aria-label="Taxa fixa em R$" placeholder="R$" value="${vir(x.fixa)}"><button type="button" aria-label="Remover">×</button></div>`,
    filamentos: (x) => `<div class="linha"><input aria-label="Filamento" value="${esc(x.nome)}"><input inputmode="decimal" aria-label="R$ por kg" placeholder="R$/kg" value="${vir(x.kg)}"><button type="button" aria-label="Remover">×</button></div>`,
    insumos: (x) => `<div class="linha"><input aria-label="Insumo" value="${esc(x.nome)}"><input inputmode="decimal" aria-label="R$ por unidade" placeholder="R$/un" value="${vir(x.custo)}"><button type="button" aria-label="Remover">×</button></div>` };
  const vazio = { canais: { nome: '', taxa: '', fixa: '' }, filamentos: { nome: '', kg: '' }, insumos: { nome: '', custo: '' } };
  const bloco = (k, t) => `<details><summary>${t}</summary><div data-k="${k}">${c[k].map(linha[k]).join('')}</div><button type="button" class="texto" data-mais="${k}">+ Adicionar</button></details>`;
  const f = janela(`<h2>Parâmetros da calculadora</h2><p class="fraco pequeno" style="margin:0">Valem para os próximos cálculos de todos. Orçamentos já salvos não mudam.</p>
    <div class="grade"><label>Hora de máquina (R$) <input name="hora_maquina" inputmode="decimal" value="${vir(c.hora_maquina)}"></label><label>Hora de trabalho (R$) <input name="hora_manual" inputmode="decimal" value="${vir(c.hora_manual)}"></label>
    <label>Lucro sobre o custo (%) <input name="lucro" inputmode="decimal" value="${vir(c.lucro)}"></label><label>Reserva para falhas (%) <input name="falha" inputmode="decimal" value="${vir(c.falha)}"></label>
    <label>Arredondar para cima <select name="arredondar">${[['nao', 'Não arredondar'], ['50', 'De 50 em 50 centavos'], ['90', 'Terminar em ,90']].map(([v, n]) => `<option value="${v}" ${v === c.arredondar ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label>Validade (dias) <input name="validade_dias" inputmode="numeric" value="${c.validade_dias}"></label></div>
    ${bloco('canais', 'Canais de venda (taxa % e taxa fixa R$)')}${bloco('filamentos', 'Filamentos (R$ por kg)')}${bloco('insumos', 'Embalagem e insumos (R$ por unidade)')}<button type="button" class="texto" id="imp">Importar de um arquivo</button>${acoes('Salvar parâmetros')}`, async (f) => {
    const n = (v, nome) => { const x = num(v); if (!String(v).trim() || isNaN(x)) throw new Error(`${nome}: valor inválido.`); return x; };
    const ler = (k, fn) => $$(`[data-k=${k}] .linha`, f).map((l) => $$('input', l).map((i) => i.value.trim())).filter((v) => v.some(Boolean)).map(fn);
    const novo = { hora_maquina: n(f.hora_maquina.value, 'Hora de máquina'), hora_manual: n(f.hora_manual.value, 'Hora de trabalho'), lucro: n(f.lucro.value, 'Lucro'), falha: n(f.falha.value, 'Reserva para falhas'),
      arredondar: f.arredondar.value, validade_dias: lerInteiro(f.validade_dias.value, 'Validade'),
      canais: ler('canais', ([nome, t, x]) => ({ nome, taxa: n(t, nome), fixa: n(x, nome) })), filamentos: ler('filamentos', ([nome, x]) => ({ nome, kg: n(x, nome) })), insumos: ler('insumos', ([nome, x]) => ({ nome, custo: n(x, nome) })) };
    await gravarParametros(novo);
  });
  $('#imp', f).onclick = () => { $('#dlg').close(); importarParametros(); };
  f.onclick = (ev) => {
    const m = ev.target.closest('[data-mais]'), x = ev.target.closest('.linha button');
    if (m) { const d = $(`[data-k=${m.dataset.mais}]`, f); d.insertAdjacentHTML('beforeend', linha[m.dataset.mais](vazio[m.dataset.mais])); $('input', d.lastElementChild).focus(); }
    if (x) x.closest('.linha').remove();
  };
}
async function gravarParametros(p) { await api('PUT', '/config', p); avisar('Parâmetros salvos.'); navegar(); }
function importarParametros() {
  janela(`<h2>Importar parâmetros</h2><label>Arquivo <input type="file" name="arq" accept=".json,application/json" required></label>${acoes('Importar')}`, async (f) => {
    let p; try { p = JSON.parse(await f.arq.files[0].text()); } catch { throw new Error('Este arquivo não é de parâmetros.'); }
    await gravarParametros(p);
  });
}
