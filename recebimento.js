// ---------- recebimento: o que já foi pago e o que falta receber ----------
let receber = [];
const JA = 'Já recebi', DEPOIS = 'Vou receber depois';
const aReceber = (v) => v.status === 'ok' && v.total_cent > 0 && !v.recebido_em;
const recebida = (v) => v.total_cent > 0 && !!v.recebido_em;
const vencida = (v) => aReceber(v) && !!v.vence && v.vence < hoje();
const recebHTML = (v) => (aReceber(v) ? `<span class="etapa ${vencida(v) ? 'fila' : 'receber'}">${vencida(v) ? 'Pagamento atrasado' : 'A receber'}</span><br><span class="pequeno">${v.vence ? `${vencida(v) ? 'Era para' : 'Para'} ${dataBR(v.vence)}` : 'Sem data combinada'}</span>`
  : v.status === 'ok' && recebida(v) ? `<span class="etapa pronto">Recebido</span><br><span class="pequeno">Em ${dataBR(v.recebido_em)}</span>` : '');
const recebTexto = (v) => (aReceber(v) ? (vencida(v) ? 'Atrasado' : 'A receber') : recebida(v) ? 'Recebido' : '');
const FILTRO_REC = { '': () => true, sim: recebida, nao: aReceber, atraso: vencida };
const campoRecebimento = () => '<label>Recebimento <select name="recebimento"><option value="">Mostrar tudo</option><option value="sim">Recebidas</option><option value="nao">A receber</option><option value="atraso">Pagamento atrasado</option></select></label>';

// na conclusão do pedido: a mesma pergunta em Vender e na peça sob medida
const camposReceber = (quando = '', vence = '') => `<fieldset><legend>O pagamento já foi feito?</legend>${opcoesRadio('quando', [JA, DEPOIS], quando)}</fieldset>
  <label class="c-vence" ${quando === DEPOIS ? '' : 'hidden'}>Data combinada para o pagamento <input type="date" name="vence" value="${vence}"></label>`;
const mostrarVence = (f, quando) => { $('.c-vence', f).hidden = quando !== DEPOIS; };
const faltaReceber = (quando, vence, data) => (!quando ? 'Informe se o pagamento já foi feito.' : quando === DEPOIS && vence && vence < data ? 'A data combinada para o pagamento é anterior à venda.' : '');
const corpoReceber = (quando, vence) => (quando === DEPOIS ? { a_receber: true, vence: vence || null } : { a_receber: false });

// lista de tudo que falta receber, de qualquer data
function mostrarReceber() {
  const L = [...receber].sort((x, y) => (x.vence || '9999').localeCompare(y.vence || '9999') || x.id - y.id), atr = L.filter(vencida);
  $('#receber').innerHTML = !L.length ? '<h2>A receber</h2><p class="fraco" style="margin:0">Nenhum pagamento pendente.</p>' : `<h2>A receber <span class="fraco pequeno">(todas as datas)</span></h2>
    <p class="soma-receber"><strong class="num">${reais(soma(L, (v) => v.total_cent))}</strong> <span class="fraco">em ${L.length} ${L.length > 1 ? 'pedidos' : 'pedido'}</span>${atr.length ? `<br><span class="zero">${reais(soma(atr, (v) => v.total_cent))} com pagamento atrasado</span>` : ''}</p>
    <ul class="pendentes">${L.map((v) => `<li><span><b>${esc(v.cliente)}</b><br><span class="pequeno fraco">Nº ${v.id} · ${dataBR(v.data)}${E.vendedor ? '' : ` · ${esc(v.vendedor)}`}</span></span><b class="num">${reais(v.total_cent)}</b><span>${recebHTML(v)}</span><span class="nao-imprimir botoes">${E.vendedor ? '' : `<button data-recebi="${v.id}">Recebi</button>`}<button data-venda="${v.id}">Ver</button></span></li>`).join('')}</ul>`;
}
function carregarReceber() {
  const caixa = $('#receber');
  api('GET', '/receber').then((r) => { receber = r.vendas; if (caixa.isConnected) mostrarReceber(); }).catch((e) => { if (caixa.isConnected) caixa.innerHTML = `<p class="erro">${esc(e.message)}</p>`; });
}
const conferirRecebido = (d) => { if (!d) throw new Error('Informe a data em que recebeu.'); if (d > hoje()) throw new Error('A data do recebimento ainda não chegou.'); };
function marcarRecebido(v) {
  janela(`<h2>Recebeu este pagamento?</h2><dl><dt>Pedido</dt><dd>Nº ${v.id}</dd><dt>Cliente</dt><dd>${esc(v.cliente)}</dd><dt>Pagamento</dt><dd>${esc(v.pagamento)}</dd></dl>
    <div class="total"><span>Valor</span><strong class="num">${reais(v.total_cent)}</strong></div>
    <label>Recebido em <input type="date" name="quando" value="${hoje()}" max="${hoje()}"></label>${acoes('Sim, recebi')}`, async (f) => {
    conferirRecebido(f.quando.value);
    await api('PUT', `/vendas/${v.id}/recebimento`, { recebido_em: f.quando.value, vence: v.vence });
    avisar(`Pagamento do pedido nº ${v.id} recebido.`); navegar();
  });
}
// dentro do pedido: informar, corrigir ou desfazer. Só a gestão altera.
function blocoReceber(v) {
  if (v.status !== 'ok' || !v.total_cent) return '';
  if (E.vendedor) return `<div>${recebHTML(v)}</div>`;
  const sim = recebida(v);
  return `<div class="cartao pilha" id="recebimento"><div class="grade"><label>Recebimento <select name="recebimento"><option value="nao">A receber</option><option value="sim" ${sim ? 'selected' : ''}>Recebido</option></select></label>
    <label ${sim ? 'hidden' : ''}>Data combinada <input type="date" name="vence" value="${v.vence || ''}"></label><label ${sim ? '' : 'hidden'}>Recebido em <input type="date" name="recebido" value="${v.recebido_em || hoje()}" max="${hoje()}"></label></div>
    <button type="button" id="salvar-rec">Salvar recebimento</button></div>`;
}
function ligarReceber(f, v) {
  const b = $('#salvar-rec', f); if (!b) return;
  f.recebimento.onchange = () => { const s = f.recebimento.value === 'sim'; f.vence.closest('label').hidden = s; f.recebido.closest('label').hidden = !s; };
  b.onclick = async () => {
    b.disabled = true; $('.erro', f).textContent = '';
    try {
      const s = f.recebimento.value === 'sim'; if (s) conferirRecebido(f.recebido.value);
      await api('PUT', `/vendas/${v.id}/recebimento`, { recebido_em: s ? f.recebido.value : null, vence: f.vence.value || null });
      $('#dlg').close(); avisar(`Pedido nº ${v.id}: ${s ? 'pagamento recebido' : 'pagamento a receber'}.`); navegar();
    } catch (e) { $('.erro', f).textContent = e.message; b.disabled = false; }
  };
}
