'use strict';
// Instalar como aplicativo e modo de teste. Usa as funções de app.js.
const ehApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let convite = null; // o navegador entrega este evento quando aceita instalar
addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); convite = ev; mostrarConvite(); });
addEventListener('appinstalled', () => { convite = null; dispensar(); avisar('Aplicativo instalado. Procure o ícone C3D Gestão.'); });

const dispensado = () => { try { return localStorage.getItem('c3d-instalar') === 'nao'; } catch { return false; } };
function dispensar() { try { localStorage.setItem('c3d-instalar', 'nao'); } catch { /* sem armazenamento */ } $('#convite').hidden = true; }
function mostrarConvite() {
  $('#instalar-login').hidden = ehApp;
  $('#convite').hidden = ehApp || !porLink || dispensado() || !token;
}
async function instalar() {
  if (convite) {
    const c = convite; convite = null; c.prompt();
    if ((await c.userChoice).outcome === 'accepted') dispensar();
    return;
  }
  const passos = ehIOS
    ? ['Toque no botão <b>Compartilhar</b> do navegador (um quadrado com uma seta para cima).', 'Role a lista e toque em <b>Adicionar à Tela de Início</b>.', 'Toque em <b>Adicionar</b>.']
    : /android/i.test(navigator.userAgent)
      ? ['Toque no <b>menu do navegador</b> (três pontinhos ou três risquinhos).', 'Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.', 'Confirme em <b>Instalar</b> ou <b>Adicionar</b>.']
      : ['No Chrome ou no Edge, clique no ícone de <b>instalar</b>, no fim da barra de endereço.', 'Confirme em <b>Instalar</b>.'];
  const f = janela(`<h2>Instalar como aplicativo</h2><ol class="passos">${passos.map((p) => `<li>${p}</li>`).join('')}</ol>
    ${porLink && !ehIOS && /android/i.test(navigator.userAgent) ? '<p class="fraco pequeno" style="margin:0">Não achou a opção? Abra este endereço no Chrome.</p>' : ''}
    <p class="erro"></p><div class="acoes"><button type="button" class="principal" data-fechar>Entendi</button></div>`, async () => {});
  f.onsubmit = (ev) => { ev.preventDefault(); $('#dlg').close(); };
}
$('#instalar-login').onclick = instalar;
$('#convite-sim').onclick = instalar;
$('#convite-nao').onclick = dispensar;

// ---------- modo de teste ----------
function mostrarTeste() {
  const b = $('#faixa-teste'); b.hidden = !E.teste;
  b.innerHTML = E.teste ? `<span><b>Modo de teste.</b> Tudo o que for gravado agora será apagado. Não lance vendas de verdade.</span>${E.vendedor ? '' : '<button type="button" id="fim-teste">Encerrar teste</button>'}` : '';
  if (E.teste && !E.vendedor) $('#fim-teste').onclick = encerrarTeste;
}
function ligarTeste() {
  janela(`<h2>Ligar o modo de teste?</h2><p style="margin:0">Pedidos, orçamentos e movimentos feitos neste modo são <b>apagados quando você encerrar</b>, e o estoque volta ao que é agora.</p>
    <p class="alerta-prod">Vale para todos, inclusive a Teresinha. Avise a equipe para não lançar vendas de verdade até você encerrar.</p>
    <p class="fraco pequeno" style="margin:0">Durante o teste, as listas mostram só os registros de teste, e o cadastro de produtos fica bloqueado.</p>${acoes('Ligar modo de teste')}`, async () => {
    await api('POST', '/teste/ligar', {}); avisar('Modo de teste ligado.'); navegar();
  });
}
async function encerrarTeste() {
  let r; try { r = await api('GET', '/teste'); } catch (e) { avisar(e.message); return; }
  if (!r.ligado) { navegar(); return; }
  janela(`<h2>Encerrar e apagar os testes?</h2><p style="margin:0">Serão apagados de vez: ${r.vendas.length} pedidos, ${r.solicitacoes} solicitações, ${r.orcamentos} orçamentos e ${r.movimentos} movimentos. O estoque volta ao que era.</p>
    ${r.vendas.length ? `<div><b class="pequeno">Confira se não há venda de verdade aqui:</b><div style="max-height:220px;overflow:auto"><table><tbody>${r.vendas.map((v) => `<tr><td>Nº ${v.id}</td><td>${esc(v.cliente)}<br><span class="fraco pequeno">${esc(v.vendedor)}</span></td><td class="n">${reais(v.total_cent)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
    <p class="erro" role="alert"></p><div class="acoes"><button type="button" data-fechar>Voltar</button><button class="perigo">Encerrar e apagar</button></div>`, async () => {
    await api('POST', '/teste/encerrar', {}); avisar('Testes apagados. A partir de agora, tudo vale.'); navegar();
  });
}
// apaga um registro de teste feito fora do modo de teste
function apagarRegistro(tipo, id, nome) {
  janela(`<h2>Apagar ${nome} nº ${id}?</h2><p style="margin:0">Use só para testes. ${tipo === 'vendas' ? 'O pedido e as linhas dele em Movimentos somem' : 'A solicitação e as fotos somem'} de vez, e não dá para desfazer.</p>
    <label>Para confirmar, digite o número ${id} <input name="conf" inputmode="numeric" autocomplete="off"></label><p class="erro" role="alert"></p><div class="acoes"><button type="button" data-fechar>Voltar</button><button class="perigo">Apagar</button></div>`, async (f) => {
    if (f.conf.value.trim() !== String(id)) throw new Error(`Digite ${id} para confirmar.`);
    await api('POST', `/${tipo}/${id}/apagar`, {}); avisar('Apagado.'); navegar();
  });
}
