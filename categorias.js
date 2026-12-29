'use strict';
// Categorias de produtos: cadastro, escolha dos produtos e filtro. Usa as funções de app.js.
const categorias = () => E.categorias || [];
const nomeCategoria = (p) => categorias().find((c) => c.id === p?.categoria_id)?.nome || '';
let catAtual = ''; // a mesma em Vender e Estoque, enquanto o site estiver aberto
const opcoesCategoria = (v) => `<option value="">Todas</option>${categorias().map((c) => `<option value="${c.id}" ${String(c.id) === v ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}<option value="sem" ${v === 'sem' ? 'selected' : ''}>Sem categoria</option>`;
// some enquanto não houver nenhuma categoria cadastrada
const campoCategoria = (v = '') => (categorias().length ? `<label>Categoria <select name="categoria">${opcoesCategoria(v)}</select></label>` : '');
function campoCatLista() {
  if (catAtual && catAtual !== 'sem' && !categorias().some((c) => String(c.id) === catAtual)) catAtual = '';
  if (!categorias().length) catAtual = '';
  return campoCategoria(catAtual);
}
const naCategoria = (p, v) => !v || (v === 'sem' ? !nomeCategoria(p) : String(p?.categoria_id) === v);
function ligarCategoria(mostrar) { const s = $('#tela [name=categoria]'); if (s) s.onchange = () => { catAtual = s.value; mostrar(); }; }

function gerirCategorias() {
  const n = (c) => E.produtos.filter((p) => p.categoria_id === c.id).length;
  const f = janela(`<h2>Categorias</h2>${categorias().length ? `<ul class="cats">${categorias().map((c) => `<li><span><b>${esc(c.nome)}</b><br><span class="fraco pequeno">${n(c)} ${n(c) === 1 ? 'produto' : 'produtos'}</span></span><button type="button" data-cat-ed="${c.id}">Editar</button></li>`).join('')}</ul>` : '<p class="fraco" style="margin:0">Nenhuma categoria ainda. Ex.: Religiosos, Jogos, Decoração.</p>'}
    <p class="erro"></p><div class="acoes"><button type="button" data-fechar>Fechar</button><button type="button" class="principal" id="nova-cat">Nova categoria</button></div>`, async () => {});
  $('#nova-cat', f).onclick = () => { $('#dlg').close(); editarCategoria(); };
  f.onclick = (ev) => { const b = ev.target.closest('[data-cat-ed]'); if (b) { $('#dlg').close(); editarCategoria(categorias().find((c) => c.id === +b.dataset.catEd)); } };
}
function editarCategoria(c) {
  const l = [...E.produtos].sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
  const f = janela(`<h2>${c ? 'Editar categoria' : 'Nova categoria'}</h2><label>Nome <input name="nome" maxlength="60" required value="${esc(c?.nome)}" placeholder="Ex.: Religiosos"></label>
    <fieldset><legend>Produtos desta categoria</legend>${l.length ? `<div class="marcar">${l.map((p) => { const outra = p.categoria_id && p.categoria_id !== c?.id ? nomeCategoria(p) : ''; return `<label><input type="checkbox" value="${p.id}" ${c && p.categoria_id === c.id ? 'checked' : ''}>${foto(p)}<span>${esc(p.nome)}${outra ? `<br><span class="fraco pequeno">Hoje em ${esc(outra)}</span>` : ''}</span></label>`; }).join('')}</div>` : '<p class="fraco">Nenhum produto cadastrado.</p>'}</fieldset>
    <p class="fraco pequeno" style="margin:0">Cada produto fica em uma categoria só.</p>
    <p class="erro" role="alert"></p><div class="acoes"><button type="button" data-fechar>Voltar</button>${c ? '<button type="button" class="perigo" id="excluir-cat">Excluir categoria</button>' : ''}<button class="principal">Salvar</button></div>`, async (f) => {
    const corpo = { nome: f.nome.value, produtos: $$('.marcar input:checked', f).map((x) => +x.value) };
    if (c) await api('PUT', `/categorias/${c.id}`, corpo); else await api('POST', '/categorias', corpo);
    avisar('Categoria salva.'); navegar();
  });
  if (c) $('#excluir-cat', f).onclick = async (ev) => {
    const b = ev.target;
    if (!b.dataset.ciente) { b.dataset.ciente = '1'; b.textContent = 'Confirmar exclusão'; $('.erro', f).textContent = 'Os produtos continuam cadastrados, só ficam sem categoria.'; return; }
    b.disabled = true;
    try { await api('POST', `/categorias/${c.id}/excluir`, {}); $('#dlg').close(); avisar('Categoria excluída.'); navegar(); } catch (e) { $('.erro', f).textContent = e.message; b.disabled = false; }
  };
}
