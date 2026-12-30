'use strict';
// Detalhes do produto: fotos e vídeos, em tela cheia, e o envio deles no cadastro. Usa as funções de app.js.
const PARTE = 600000, MAX_FOTOS = 8, MAX_VIDEOS = 3, MAX_VIDEO_MB = 30;
const megas = (n) => `${(n / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;

// ---------- buscar os arquivos (cada um só uma vez por sessão) ----------
const buscadas = new Map(), andares = new Map(); // chave -> Promise<{ blob, url }> e aviso de progresso
const paraBytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
function buscarMidia(m, andar = () => {}) {
  if (!buscadas.has(m.chave)) {
    const pr = (async () => {
      let blob;
      if (m.principal) blob = new Blob([paraBytes((await api('GET', `/produtos/${m.principal}/imagem`)).imagem.split(',')[1])], { type: 'image/jpeg' });
      else {
        const pedacos = Array(m.partes); let prox = 0, prontas = 0;
        const puxar = async () => { while (prox < m.partes) { const n = prox++; pedacos[n] = paraBytes((await api('GET', `/midias/${m.id}/partes/${n}`, undefined, 90000)).dados); andares.get(m.chave)?.(++prontas / m.partes); } };
        await Promise.all([puxar(), puxar()]);
        blob = new Blob(pedacos, { type: m.mime });
      }
      return { blob, url: URL.createObjectURL(blob) };
    })();
    buscadas.set(m.chave, pr); pr.catch(() => buscadas.delete(m.chave));
    // guarda só as últimas, para não encher a memória do celular
    if (buscadas.size > 15) { const [k, velha] = buscadas.entries().next().value; buscadas.delete(k); velha.then((x) => URL.revokeObjectURL(x.url), () => {}); }
  }
  andares.set(m.chave, andar);
  return buscadas.get(m.chave);
}
const nomeArquivo = (p, m, i) => `${semAcento(p.nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${i + 1}.${{ 'video/webm': 'webm', 'video/mp4': 'mp4', 'video/quicktime': 'mov' }[m.mime] || 'jpg'}`;

// ---------- tela de detalhes ----------
document.addEventListener('click', (ev) => { const b = ev.target.closest('[data-det]'); if (b) verDetalhes(+b.dataset.det); });
const botaoDetalhes = (p) => `<button type="button" class="ver" data-det="${p.id}" aria-label="Ver detalhes de ${esc(p.nome)}">${p.videos ? 'Ver detalhes<span> e vídeo</span>' : 'Ver detalhes'}</button>`;
async function verDetalhes(id) {
  const p = porId(id); if (!p || $('dialog.detalhes')) return;
  const vendendo = telaAtual === 'vender', podeVender = p.venda_cent && aVenda(p, pedido.data || hoje());
  const d = document.createElement('dialog'); d.className = 'detalhes'; d.setAttribute('aria-label', `Detalhes de ${p.nome}`);
  const linhas = [['Código', p.codigo], ['Categoria', esc(nomeCategoria(p))], ['Altura', p.altura && `${medida(p.altura)} mm`], ['Largura', p.largura && `${medida(p.largura)} mm`], ['Profundidade', p.espessura && `${medida(p.espessura)} mm`],
    ['Disponível', p.personalizado ? 'Personalizado: por encomenda' : p.estoque ? `${p.estoque} em estoque` : 'Por encomenda']].filter((x) => x[1]);
  d.innerHTML = `<div class="det-corpo"><div class="det-midia"><div class="palco"></div><div class="tiras"></div></div>
    <div class="pilha det-dados"><h2>${esc(p.nome)}</h2><strong class="det-preco num">${p.venda_cent ? reais(p.venda_cent) : 'Sem valor de venda'}</strong><dl>${linhas.map(([n, v]) => `<dt>${n}</dt><dd>${v}</dd>`).join('')}</dl></div></div>
    <div class="det-pe"><p class="det-aviso" role="status"></p><div class="acoes"><button type="button" class="voltar">${vendendo ? 'Voltar ao pedido' : 'Voltar'}</button>${vendendo ? `<button type="button" class="principal incluir" ${podeVender ? '' : 'disabled'}>Incluir no pedido</button>` : ''}</div></div>`;
  document.body.append(d); d.onclose = () => d.remove();
  $('.voltar', d).onclick = () => d.close();
  const noPedido = () => {
    const q = pedido.itens.get(id) || 0, f = faltam(porId(id) || p, q);
    if (!vendendo) return;
    $('.det-aviso', d).textContent = q ? `No pedido: ${q} ${q > 1 ? 'peças' : 'peça'}.${f ? ` ${f === q ? (q > 1 ? 'Entram' : 'Entra') : `${f} ${f > 1 ? 'entram' : 'entra'}`} na fila de produção.` : ''}` : '';
    $('.incluir', d).textContent = q ? 'Incluir mais uma' : 'Incluir no pedido';
  };
  if (vendendo) $('.incluir', d).onclick = () => { mudarQtd(id, (pedido.itens.get(id) || 0) + 1); noPedido(); };
  noPedido();

  let l = p.imagem_em ? [{ principal: id, chave: `p${id}-${p.imagem_em}`, tipo: 'foto', mini: minis.get(id)?.src || '' }] : [], atual = 0;
  const desenhar = () => {
    const m = l[atual], palco = $('.palco', d);
    palco.innerHTML = m ? `<button type="button" class="ampliar" aria-label="${m.tipo === 'video' ? 'Ver vídeo' : 'Ver foto'} em tela cheia"><img src="${esc(m.mini)}" alt="${esc(p.nome)}">${m.tipo === 'video' ? '<i class="play"></i>' : ''}<span>${m.tipo === 'video' ? `Tocar vídeo em tela cheia (${megas(m.tamanho)})` : 'Toque para ver em tela cheia'}</span></button>` : '<p class="vazio">Este produto ainda não tem fotos.</p>';
    if (m) $('.ampliar', d).onclick = () => telaCheia(p, l, atual, (i) => { atual = i; desenhar(); });
    if (m?.tipo === 'foto') { const img = $('img', palco); buscarMidia(m).then(({ url }) => { img.src = url; }).catch(() => {}); } // a miniatura fica até a foto boa chegar
    $('.tiras', d).innerHTML = l.length > 1 ? l.map((x, i) => `<button type="button" data-i="${i}" aria-pressed="${i === atual}" aria-label="${x.tipo === 'video' ? 'Vídeo' : 'Foto'} ${i + 1}"><img src="${esc(x.mini)}" alt="">${x.tipo === 'video' ? '<i class="play"></i>' : ''}</button>`).join('') : '';
  };
  $('.tiras', d).onclick = (ev) => { const b = ev.target.closest('[data-i]'); if (b) { atual = +b.dataset.i; desenhar(); } };
  desenhar(); d.showModal(); $('.voltar', d).focus();
  try { l = [...l, ...await listarMidias(id)]; if (d.open) desenhar(); } catch (e) { if (d.open) $('.det-aviso', d).textContent = e.message; }
}
const listarMidias = async (id) => (await api('GET', `/produtos/${id}/midias`)).midias.map((m) => ({ ...m, chave: `m${m.id}` }));

// ---------- tela cheia ----------
function telaCheia(p, l, i, aoTrocar) {
  const d = document.createElement('dialog'); d.className = 'cheia'; d.setAttribute('aria-label', `${p.nome} em tela cheia`);
  const pode = (() => { try { return !!navigator.canShare?.({ files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] }); } catch { return false; } })();
  d.innerHTML = `<div class="quadro"><div class="cena"></div><div class="barra-cheia"><span class="conta-cheia"></span><button type="button" class="baixar">Baixar</button>${pode ? '<button type="button" class="enviar">Compartilhar</button>' : ''}<button type="button" class="fechar">Fechar</button></div>
    ${l.length > 1 ? '<button type="button" class="seta ant" aria-label="Anterior">‹</button><button type="button" class="seta seg" aria-label="Próxima">›</button>' : ''}<p class="recado" role="status"></p></div>`;
  document.body.append(d);
  const quadro = $('.quadro', d), cena = $('.cena', d), recado = $('.recado', d);
  let entrou = false, vezCena = 0;
  const mudouTela = () => { if (document.fullscreenElement) entrou = true; else if (entrou) d.close(); };
  document.addEventListener('fullscreenchange', mudouTela);
  d.onclose = () => { document.removeEventListener('fullscreenchange', mudouTela); vezCena++; cena.innerHTML = ''; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); d.remove(); };
  const mostrar = async () => {
    const m = l[i], minha = ++vezCena, video = m.tipo === 'video';
    $('.conta-cheia', d).textContent = l.length > 1 ? `${i + 1} de ${l.length}` : '';
    cena.innerHTML = `<img src="${esc(m.mini)}" alt="${esc(p.nome)}" class="${video ? 'espera' : ''}">`;
    recado.textContent = video ? 'Carregando o vídeo...' : '';
    try {
      const { url } = await buscarMidia(m, (x) => { if (minha === vezCena && video) recado.textContent = `Carregando o vídeo: ${Math.round(x * 100)}%`; });
      if (minha !== vezCena) return;
      recado.textContent = '';
      if (!video) { $('img', cena).src = url; return; }
      const v = document.createElement('video');
      v.controls = v.playsInline = v.loop = true; v.poster = m.mini;
      v.onerror = () => { if (minha === vezCena) recado.textContent = 'Este aparelho não toca este tipo de vídeo. Use Baixar, ou abra em outro aparelho.'; };
      v.src = url; cena.replaceChildren(v); v.play().catch(() => {}); // se o navegador não deixar começar sozinho, há o botão de tocar
    } catch (e) { if (minha === vezCena) recado.textContent = e.message; }
  };
  const ir = (n) => { if (l.length < 2) return; i = (i + n + l.length) % l.length; aoTrocar(i); mostrar(); };
  $('.fechar', d).onclick = () => d.close();
  if (l.length > 1) { $('.ant', d).onclick = () => ir(-1); $('.seg', d).onclick = () => ir(1); }
  d.onkeydown = (ev) => { if (ev.target.tagName !== 'VIDEO' && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) ir(ev.key === 'ArrowLeft' ? -1 : 1); };
  let x0 = null; // arrastar o dedo para o lado troca a foto (menos com zoom ou em cima do vídeo)
  cena.ontouchstart = (ev) => { x0 = ev.touches.length === 1 && ev.target.tagName !== 'VIDEO' && (window.visualViewport?.scale || 1) < 1.05 ? ev.touches[0].clientX : null; };
  cena.ontouchend = (ev) => { if (x0 === null) return; const dx = ev.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) ir(dx > 0 ? -1 : 1); };
  const usar = async (fazer) => {
    const m = l[i], n = i;
    try { const { blob, url } = await buscarMidia(m, (x) => { recado.textContent = `Preparando o arquivo: ${Math.round(x * 100)}%`; }); recado.textContent = ''; await fazer(new File([blob], nomeArquivo(p, m, n), { type: blob.type }), url); } catch (e) { recado.textContent = e.message; }
  };
  $('.baixar', d).onclick = () => usar((arq, url) => { const a = document.createElement('a'); a.href = url; a.download = arq.name; a.click(); recado.textContent = 'Arquivo baixado.'; });
  if (pode) $('.enviar', d).onclick = () => usar(async (arq) => {
    if (!navigator.canShare({ files: [arq] })) throw new Error('Este aparelho não compartilha este arquivo direto. Use Baixar.');
    try { await navigator.share({ files: [arq], text: p.nome }); } catch (e) { if (e.name === 'NotAllowedError') recado.textContent = 'Arquivo pronto. Toque em Compartilhar de novo.'; else if (e.name !== 'AbortError') throw new Error('Não consegui compartilhar. Use Baixar.'); }
  });
  d.showModal(); $('.fechar', d).focus();
  quadro.requestFullscreen?.().catch(() => {}); // no iPhone não existe: a janela já ocupa a tela toda
  mostrar();
}

// ---------- envio no cadastro ----------
async function prepararVideo(arq) {
  const ext = (arq.name.split('.').pop() || '').toLowerCase();
  const mime = { webm: 'video/webm', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime' }[ext] || arq.type.split(';')[0];
  if (!['video/webm', 'video/mp4', 'video/quicktime'].includes(mime)) throw new Error(`${arq.name}: use vídeo WebM ou MP4.`);
  if (arq.size > MAX_VIDEO_MB * 1048576) throw new Error(`${arq.name} tem ${megas(arq.size)}. O limite é de ${MAX_VIDEO_MB} MB por vídeo.`);
  const v = document.createElement('video'), url = URL.createObjectURL(arq);
  const esperar = (nome) => new Promise((ok, nao) => { v.addEventListener(nome, ok, { once: true }); v.addEventListener('error', nao, { once: true }); setTimeout(nao, 20000); });
  try {
    v.muted = v.playsInline = true; v.preload = 'auto'; let e = esperar('loadeddata'); v.src = url; v.load(); await e;
    e = esperar('seeked'); v.currentTime = isFinite(v.duration) ? Math.min(1, v.duration / 2) : 0.1; await e;
    const k = Math.min(1, 480 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(v.videoWidth * k)); c.height = Math.max(1, Math.round(v.videoHeight * k)); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    let mini, q = 0.75; do { mini = c.toDataURL('image/jpeg', q); q -= 0.15; } while (mini.length > 60000 && q > 0.1);
    return { tipo: 'video', nome: arq.name, mime, blob: arq, mini };
  } catch { throw new Error(`${arq.name}: este navegador não conseguiu abrir o vídeo. Use WebM ou MP4.`); } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}
const emBase64 = (blob) => new Promise((ok, nao) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = () => nao(new Error('Não consegui ler o arquivo. Escolha de novo.')); r.readAsDataURL(blob); });
async function enviarMidia(produto, m, andar) {
  if (!m.id) m.id = (await api('POST', `/produtos/${produto}/midias`, { tipo: m.tipo, nome: m.nome.slice(-120), mime: m.mime, tamanho: m.blob.size, mini: m.mini })).id;
  const n = Math.ceil(m.blob.size / PARTE);
  for (m.feitas ??= 0; m.feitas < n; m.feitas++) { // se a internet cair, continua de onde parou
    andar(m.feitas / n);
    await api('PUT', `/midias/${m.id}/partes/${m.feitas}`, { dados: await emBase64(m.blob.slice(m.feitas * PARTE, (m.feitas + 1) * PARTE)) }, 90000);
  }
  await api('POST', `/midias/${m.id}/concluir`, {});
}
const campoMidias = `<fieldset id="c-midias"><legend>Mais fotos e vídeos (opcional)</legend><div class="fotos"></div><input type="file" name="midias" multiple accept="image/*,video/webm,video/mp4,video/quicktime,.webm" aria-label="Escolher mais fotos e vídeos">
  <p class="fraco pequeno" style="margin:.4rem 0 0">Até ${MAX_FOTOS} fotos e ${MAX_VIDEOS} vídeos (WebM ou MP4, até ${MAX_VIDEO_MB} MB cada). Os vendedores veem em Ver detalhes.</p><p class="pequeno andamento" role="status" style="margin:.4rem 0 0;font-weight:600"></p></fieldset>`;
// Nada muda no servidor antes de Salvar.
function ligarMidias(f, p) {
  const c = $('#c-midias', f), nota = $('.andamento', c), erro = $('.erro', f), entrada = $('input', c);
  let salvas = [], novas = [], tirar = [], preparando = Promise.resolve(), carregou = !p;
  const quantas = (t) => [...salvas, ...novas].filter((m) => m.tipo === t).length;
  const desenhar = () => {
    $('.fotos', c).innerHTML = [...salvas, ...novas].map((m, i) => `<span><img class="mini" src="${esc(m.mini)}" alt="${m.tipo === 'video' ? 'Vídeo' : 'Foto'} ${i + 1}">${m.tipo === 'video' ? '<i class="play"></i>' : ''}<button type="button" data-tira="${i}" aria-label="Tirar ${m.tipo === 'video' ? 'vídeo' : 'foto'} ${i + 1}">×</button></span>`).join('');
    nota.textContent = [novas.length ? `${novas.length} ${novas.length > 1 ? 'arquivos serão enviados' : 'arquivo será enviado'} ao salvar.` : '', tirar.length ? `${tirar.length} ${tirar.length > 1 ? 'serão apagados' : 'será apagado'} ao salvar.` : ''].join(' ').trim();
  };
  if (p) listarMidias(p.id).then((l) => { salvas = l; carregou = true; desenhar(); }).catch((e) => { erro.textContent = e.message; entrada.disabled = true; });
  c.onclick = (ev) => {
    const b = ev.target.closest('[data-tira]'); if (!b) return;
    const i = +b.dataset.tira; if (i < salvas.length) tirar.push(...salvas.splice(i, 1)); else { const [m] = novas.splice(i - salvas.length, 1); if (m.id) tirar.push(m); }
    desenhar();
  };
  entrada.onchange = () => {
    const arqs = [...entrada.files]; entrada.value = ''; erro.textContent = '';
    preparando = preparando.then(async () => {
      const recusas = [];
      for (const a of arqs) {
        const video = a.type.startsWith('video/') || /\.(webm|mp4|m4v|mov)$/i.test(a.name);
        nota.textContent = `Preparando ${a.name}...`;
        try {
          if (quantas(video ? 'video' : 'foto') >= (video ? MAX_VIDEOS : MAX_FOTOS)) throw new Error(`O limite é de ${video ? `${MAX_VIDEOS} vídeos` : `${MAX_FOTOS} fotos`} por produto.`);
          if (video) novas.push(await prepararVideo(a));
          else { const r = await prepararFoto(a, 1600, 480); novas.push({ tipo: 'foto', nome: a.name, mime: 'image/jpeg', mini: r.mini, blob: new Blob([paraBytes(r.imagem.split(',')[1])], { type: 'image/jpeg' }) }); }
        } catch (e) { if (!recusas.includes(e.message)) recusas.push(e.message); }
      }
      desenhar(); if (recusas.length) erro.textContent = recusas.join(' ');
    });
  };
  return {
    pronto: () => preparando,
    async salvar(id) {
      if (!carregou && !novas.length) return;
      while (tirar.length) { await api('POST', `/midias/${tirar[0].id}/excluir`, {}); tirar.shift(); }
      const total = novas.length;
      while (novas.length) {
        const m = novas[0], diz = (x) => { nota.textContent = `Enviando ${total - novas.length + 1} de ${total}: ${Math.round(x * 100)}%. Não feche esta tela.`; };
        await enviarMidia(id, m, diz); novas.shift(); salvas.push(m);
      }
    },
  };
}
