'use strict';
// Envio do orçamento com foto pelo WhatsApp. O link wa.me só leva texto, então o caminho muda conforme o aparelho:
// Android: o menu de compartilhar leva fotos e mensagem juntas.
// iPhone: junto com texto, a foto se perde; vão as fotos, e a mensagem fica copiada para colar na legenda.
// Computador: abre a conversa com a mensagem, e a foto fica copiada para colar.
const NO_IPHONE = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const NO_CELULAR = NO_IPHONE || /Android/.test(navigator.userAgent);
const arquivoFoto = (dataUrl, nome) => new File([Uint8Array.from(atob(dataUrl.split(',')[1]), (c) => c.charCodeAt(0))], nome, { type: /^data:([^;]+)/.exec(dataUrl)[1] });
const abrirImagem = (src) => new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error('Não consegui abrir a foto.')); i.src = src; });
// várias peças em uma imagem só, com nome e preço embaixo de cada foto
async function montagem(fotos) {
  const imgs = await Promise.all(fotos.map((f) => abrirImagem(f.imagem))), c = document.createElement('canvas'), x = c.getContext('2d');
  if (fotos.length === 1) { c.width = imgs[0].naturalWidth; c.height = imgs[0].naturalHeight; x.drawImage(imgs[0], 0, 0); return c; }
  const col = fotos.length > 6 ? 3 : 2, L = 560, A = 560, T = 110, m = 24, lin = Math.ceil(fotos.length / col);
  c.width = col * (L + m) + m; c.height = lin * (A + T + m) + m;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.textAlign = 'center';
  const curto = (t) => { if (x.measureText(t).width <= L) return t; while (t && x.measureText(`${t}...`).width > L) t = t.slice(0, -1); return `${t.trim()}...`; };
  imgs.forEach((im, n) => {
    const px = m + (n % col) * (L + m), py = m + Math.floor(n / col) * (A + T + m), k = Math.min(L / im.naturalWidth, A / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
    x.drawImage(im, px + (L - w) / 2, py + (A - h) / 2, w, h);
    x.fillStyle = '#14171c'; x.font = '600 32px Archivo, sans-serif'; x.fillText(curto(fotos[n].nome), px + L / 2, py + A + 44);
    x.font = '32px Archivo, sans-serif'; x.fillText(fotos[n].preco, px + L / 2, py + A + 88);
  });
  return c;
}
const emBlob = (c, tipo) => new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('Não consegui preparar a foto.'))), tipo, 0.85));
const botaoZap = (msg, classe) => `<a class="botao ${classe}" id="zap" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">Enviar no WhatsApp</a>`;
const dicaZap = (n) => (!n ? '' : `<p class="fraco pequeno" id="dica-zap" style="margin:0">${n > 1 ? `Vai com ${n} fotos.` : 'Vai com a foto.'} ${NO_IPHONE ? 'No WhatsApp, cole a mensagem na legenda: ela já fica copiada.' : NO_CELULAR ? 'Na lista que abrir, escolha o WhatsApp e o cliente.' : `Na conversa, cole ${n > 1 ? 'as fotos, reunidas em uma imagem,' : 'a foto'} com Ctrl + V.`}</p>`);
// fontes: [{ nome, preco, carregar }]. Sem foto, o botão continua sendo o link comum.
async function ligarZap(f, msg, fontes) {
  const a = $('#zap', f), erro = $('.erro', f); if (!a || !fontes.length) return;
  const rotulo = a.textContent; let pronto = null;
  a.setAttribute('aria-disabled', 'true'); a.textContent = 'Preparando a foto...';
  a.onclick = async (ev) => {
    if (!pronto) { ev.preventDefault(); return; }
    if (pronto === 'texto') return; // as fotos falharam: segue o link comum
    ev.preventDefault(); erro.textContent = '';
    try {
      if (pronto.arquivos) {
        navigator.clipboard?.writeText(msg).catch(() => {}); // sem esperar: o compartilhamento precisa sair direto do toque
        await navigator.share(NO_IPHONE ? { files: pronto.arquivos } : { files: pronto.arquivos, text: msg });
        return;
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pronto.png })]);
    } catch (e) {
      if (e.name === 'AbortError') return; // a pessoa desistiu
      const l = document.createElement('a'), b = pronto.png || pronto.arquivos[0]; l.href = URL.createObjectURL(b); l.download = 'orcamento-coisas3d.' + (pronto.png ? 'png' : 'jpg'); l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 5000);
      erro.textContent = 'Não deu para levar a foto direto. Ela foi baixada: anexe na conversa.';
    }
    window.open(a.href, '_blank', 'noopener');
    if (!erro.textContent) avisar('Foto copiada. Cole na conversa com Ctrl + V.');
  };
  try {
    const fotos = await Promise.all(fontes.map(async (x) => ({ ...x, imagem: await x.carregar() })));
    if (NO_CELULAR && navigator.canShare) {
      // o navegador aceita até 10 arquivos por vez
      const arquivos = fotos.length <= 10 ? fotos.map((x, i) => arquivoFoto(x.imagem, `coisas3d-${i + 1}.jpg`)) : [new File([await emBlob(await montagem(fotos), 'image/jpeg')], 'coisas3d.jpg', { type: 'image/jpeg' })];
      if (navigator.canShare({ files: arquivos })) pronto = { arquivos };
    }
    pronto ||= { png: await emBlob(await montagem(fotos), 'image/png') };
  } catch { pronto = 'texto'; if (f.isConnected) erro.textContent = 'Não consegui carregar a foto. O botão envia só a mensagem.'; }
  a.removeAttribute('aria-disabled'); a.textContent = rotulo;
}
