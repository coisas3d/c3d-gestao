'use strict';
// Notificações do aplicativo: orçamento pronto (vendedor), solicitação e pedido da vitrine (gestão).
const PODE_AVISAR = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const EU = porLink ? 'link' : 'gestao'; // neste aparelho podem ter entrado os dois: os avisos ficam com quem ligou
const lerAv = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const porAv = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* sem armazenamento */ } };
const avisosLigados = () => PODE_AVISAR && Notification.permission === 'granted' && lerAv('c3d-avisos') === EU;
const podeLigar = () => PODE_AVISAR && !avisosLigados() && ['', EU].includes(lerAv('c3d-avisos'));
const paraQue = () => (E.vendedor ? 'O celular avisa quando um orçamento ficar pronto, mesmo com o aplicativo fechado.' : 'Este aparelho avisa quando chegar uma solicitação de orçamento ou um pedido da vitrine.');
const botaoAvisos = () => (podeLigar() ? '<button type="button" data-avisos="ligar">Ligar notificações</button>' : '');

async function inscrever() {
  await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  const reg = await navigator.serviceWorker.ready, { chave } = await api('GET', '/push');
  const bytes = Uint8Array.from(atob(chave.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  let s = await reg.pushManager.getSubscription();
  const igual = s?.options?.applicationServerKey && String(new Uint8Array(s.options.applicationServerKey)) === String(bytes);
  if (s && !igual) { await s.unsubscribe(); s = null; }
  s ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
  await api('POST', '/push', s.toJSON());
  return s.endpoint;
}
async function ligarAvisos() {
  // o pedido de permissão precisa sair direto do toque
  const p = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  if (p !== 'granted') {
    janela(`<h2>As notificações estão bloqueadas</h2><p style="margin:0">Para liberar neste aparelho:</p><ol class="passos">${/android/i.test(navigator.userAgent)
      ? '<li>Segure o dedo no ícone <b>C3D Gestão</b> e toque em <b>Informações do app</b> (ou na letra i).</li><li>Toque em <b>Notificações</b> e ligue.</li><li>Volte aqui e toque de novo em <b>Ligar notificações</b>.</li>'
      : '<li>Clique no ícone ao lado do endereço do site, no alto do navegador.</li><li>Em <b>Notificações</b>, escolha <b>Permitir</b>.</li><li>Volte aqui e tente de novo.</li>'}</ol><p class="erro"></p><div class="acoes"><button type="button" class="principal" data-fechar>Entendi</button></div>`, async () => {});
    return;
  }
  avisar('Ligando as notificações...');
  const endpoint = await inscrever();
  porAv('c3d-avisos', EU); mostrarConviteAvisos(); $$('[data-avisos=ligar]').forEach((b) => b.remove());
  const r = await api('POST', '/push/teste', { endpoint });
  avisar(r.enviado ? 'Notificações ligadas. Deve chegar uma de exemplo agora.' : 'Notificações ligadas, mas o exemplo não saiu. Tente de novo mais tarde.');
}
async function desligarAvisos() {
  if (!PODE_AVISAR || lerAv('c3d-avisos') !== EU) return;
  porAv('c3d-avisos', '');
  const s = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if (s) { await api('POST', '/push/sair', { endpoint: s.endpoint }); await s.unsubscribe(); }
}
// convite no alto da tela; "Agora não" esconde por 3 dias
function mostrarConviteAvisos() {
  $('#convite-avisos').hidden = !token || !podeLigar() || !$('#convite').hidden || Date.now() - lerAv('c3d-avisos-depois') < 2592e5;
  $('#convite-avisos .pequeno').textContent = paraQue();
}
$('#avisos-nao').onclick = () => { porAv('c3d-avisos-depois', String(Date.now())); mostrarConviteAvisos(); };
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-avisos]'); if (!b) return;
  b.disabled = true;
  try {
    if (b.dataset.avisos === 'ligar') { if ($('#dlg').open) $('#dlg').close(); await ligarAvisos(); } else { await desligarAvisos(); $('#dlg').close(); avisar('Notificações desligadas neste aparelho.'); mostrarConviteAvisos(); }
  } catch (e) { avisar(/^Sem conexão|servidor/.test(e.message) ? e.message : 'Este aparelho não aceitou ligar as notificações. Tente pelo Chrome.'); }
  b.disabled = false;
});

// ao abrir: confirma a inscrição, porque o navegador pode trocar o endereço dela
let renovada = false;
function renovarAvisos() { if (renovada || !avisosLigados()) return; renovada = true; inscrever().catch(() => { renovada = false; }); }

// ---------- toque na notificação ----------
function abrirTela(t) {
  if (!TELAS[t] || $('dialog[open]')) return; // não fecha uma janela que a pessoa está usando
  if (t === 'orcar') abaOrcar = 'solicitacoes';
  if (porLink) { telaLink = t; navegar(); } else if (location.hash === `#${t}`) navegar(); else location.hash = t;
}
if (PODE_AVISAR) navigator.serviceWorker.addEventListener('message', (ev) => { if (ev.data?.c3d === 'abrir') abrirTela(ev.data.tela); else if (ev.data?.c3d === 'chegou') conferirAvisos(); });
(() => { // o aplicativo estava fechado e foi aberto pela notificação
  const t = new URLSearchParams(location.search).get('abrir'); if (!t) return;
  const ok = TELAS[t]; if (ok && t === 'orcar') abaOrcar = 'solicitacoes';
  if (ok && porLink) telaLink = t;
  history.replaceState(null, '', location.pathname + (ok && !porLink ? `#${t}` : ''));
})();
