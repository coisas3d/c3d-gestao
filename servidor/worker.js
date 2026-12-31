/*
  Coisas 3D - Gestão de estoque e vendas (servidor)
  Cole este arquivo inteiro num Worker da Cloudflare.
  Configuração necessária no Worker:
    - Binding D1 chamado DB
    - Variável secreta APP_SENHA (mínimo de 8 caracteres): senha da gestão
  As tabelas são criadas sozinhas no primeiro acesso.
*/
const VENDEDORES = ['Jellison', 'Jordania', 'Teresinha'];
const COM_LINK = ['Teresinha']; // entram por link pessoal, sem senha: Vender, as próprias Vendas e Estoque
const PAGAMENTOS = ['Dinheiro', 'Pix', 'Cartão'];
const AVISO_PRODUCAO = 'Este pedido entrará na fila de produção. A data de entrega será notificada em breve.';
const DIAS_DE_LOGIN = 30;
const MAX_ERROS_SENHA = 10; // por IP, a cada 15 minutos

const TABELAS = [
  `CREATE TABLE IF NOT EXISTS produtos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo INTEGER NOT NULL UNIQUE,
    nome TEXT NOT NULL,
    custo_cent INTEGER NOT NULL CHECK (custo_cent >= 0),
    venda_cent INTEGER NOT NULL CHECK (venda_cent >= 0),
    estoque INTEGER NOT NULL DEFAULT 0 CHECK (estoque >= 0),
    minimo INTEGER NOT NULL DEFAULT 0,
    ativo INTEGER NOT NULL DEFAULT 1,
    criado_em TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS vendas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chave TEXT NOT NULL UNIQUE,
    vendedor TEXT NOT NULL,
    cliente TEXT NOT NULL,
    data TEXT NOT NULL,
    pagamento TEXT NOT NULL,
    subtotal_cent INTEGER NOT NULL,
    desconto_cent INTEGER NOT NULL DEFAULT 0,
    total_cent INTEGER NOT NULL,
    custo_cent INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'ok',
    motivo_cancelamento TEXT,
    criado_em TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS venda_itens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    venda_id INTEGER NOT NULL,
    produto_id INTEGER NOT NULL,
    codigo INTEGER NOT NULL,
    nome TEXT NOT NULL,
    qtd INTEGER NOT NULL CHECK (qtd > 0),
    venda_cent INTEGER NOT NULL,
    custo_cent INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS movimentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    produto_id INTEGER NOT NULL,
    tipo TEXT NOT NULL,
    qtd INTEGER NOT NULL,
    saldo INTEGER NOT NULL,
    motivo TEXT NOT NULL DEFAULT '',
    venda_id INTEGER,
    data TEXT NOT NULL,
    criado_em TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS config (id INTEGER PRIMARY KEY CHECK (id = 1), dados TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS orcamentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chave TEXT NOT NULL UNIQUE,
    data TEXT NOT NULL,
    validade TEXT NOT NULL,
    vendedor TEXT NOT NULL,
    cliente TEXT NOT NULL,
    descricao TEXT NOT NULL,
    qtd INTEGER NOT NULL,
    unit_cent INTEGER NOT NULL,
    custo_cent INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'aberto',
    dados TEXT NOT NULL,
    criado_em TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS esquema (id INTEGER PRIMARY KEY CHECK (id = 1), versao INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS imagens (produto_id INTEGER PRIMARY KEY, imagem TEXT NOT NULL, mini TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS i_itens_produto ON venda_itens (produto_id)`,
  `CREATE TABLE IF NOT EXISTS solicitacoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT, chave TEXT NOT NULL UNIQUE, data TEXT NOT NULL, vendedor TEXT NOT NULL, cliente TEXT NOT NULL,
    observacao TEXT, status TEXT NOT NULL DEFAULT 'nova', validade TEXT, entrega_prevista TEXT, recado TEXT, motivo TEXT, venda_id INTEGER, criado_em TEXT NOT NULL)`,
  // produto_id vazio = peça sob medida; preenchido = produto do catálogo, no preço do dia
  `CREATE TABLE IF NOT EXISTS solicitacao_itens (
    id INTEGER PRIMARY KEY AUTOINCREMENT, solicitacao_id INTEGER NOT NULL, ordem INTEGER NOT NULL, produto_id INTEGER, nome TEXT NOT NULL, qtd INTEGER NOT NULL,
    altura REAL, largura REAL, espessura REAL, cor TEXT, cor_detalhe TEXT, necessaria_em TEXT, observacao TEXT, custo_cent INTEGER, venda_cent INTEGER)`,
  `CREATE TABLE IF NOT EXISTS solicitacao_fotos (id INTEGER PRIMARY KEY AUTOINCREMENT, item_id INTEGER NOT NULL, tipo TEXT NOT NULL, imagem TEXT NOT NULL, mini TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS orcamento_fotos (orcamento_id INTEGER PRIMARY KEY, imagem TEXT NOT NULL, mini TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS i_sol_itens ON solicitacao_itens (solicitacao_id)`,
  `CREATE INDEX IF NOT EXISTS i_sol_fotos ON solicitacao_fotos (item_id)`,
  // existe uma linha aqui só enquanto o modo de teste está ligado; guarda o último registro de verdade de cada tabela
  `CREATE TABLE IF NOT EXISTS modo_teste (id INTEGER PRIMARY KEY CHECK (id = 1), desde TEXT NOT NULL, mov INTEGER NOT NULL, venda INTEGER NOT NULL, sol INTEGER NOT NULL, orc INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS categorias (id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL COLLATE NOCASE UNIQUE)`,
  // fotos extras e vídeos: o arquivo fica em partes, porque cada registro do D1 aceita até 2 MB
  `CREATE TABLE IF NOT EXISTS midias (id INTEGER PRIMARY KEY AUTOINCREMENT, produto_id INTEGER NOT NULL, tipo TEXT NOT NULL, nome TEXT NOT NULL, mime TEXT NOT NULL, tamanho INTEGER NOT NULL, partes INTEGER NOT NULL, mini TEXT NOT NULL, pronta INTEGER NOT NULL DEFAULT 0, criado_em TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS midia_partes (midia_id INTEGER NOT NULL, n INTEGER NOT NULL, dados TEXT NOT NULL, PRIMARY KEY (midia_id, n))`,
  `CREATE INDEX IF NOT EXISTS i_midias_produto ON midias (produto_id)`,
  // uma linha por movimento lançado na tela: reenviar o mesmo, depois de uma queda de internet, não soma de novo
  `CREATE TABLE IF NOT EXISTS movimento_chaves (chave TEXT PRIMARY KEY, criado_em TEXT NOT NULL)`,
  // pedidos feitos pelos clientes na vitrine; só viram venda quando a gestão confirma
  `CREATE TABLE IF NOT EXISTS pedidos_loja (id INTEGER PRIMARY KEY AUTOINCREMENT, chave TEXT NOT NULL UNIQUE, codigo TEXT NOT NULL UNIQUE, nome TEXT NOT NULL, whatsapp TEXT NOT NULL, observacao TEXT NOT NULL DEFAULT '', vendedor TEXT, itens TEXT NOT NULL, total_cent INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'novo', motivo TEXT, venda_id INTEGER, criado_em TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS envios_loja (ip TEXT NOT NULL, quando INTEGER NOT NULL)`,
  // notificações: a chave do servidor, criada uma vez, e os aparelhos que pediram para ser avisados (quem: 'gestao' ou o vendedor)
  `CREATE TABLE IF NOT EXISTS push_chave (id INTEGER PRIMARY KEY CHECK (id = 1), publica TEXT NOT NULL, privada TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS push_aparelhos (endpoint TEXT PRIMARY KEY, quem TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, criado_em TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS acessos (vendedor TEXT PRIMARY KEY, codigo_hash TEXT NOT NULL UNIQUE, criado_em TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS erros_senha (ip TEXT NOT NULL, quando INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS i_vendas_data ON vendas (data)`,
  `CREATE INDEX IF NOT EXISTS i_itens_venda ON venda_itens (venda_id)`,
  `CREATE INDEX IF NOT EXISTS i_mov_data ON movimentos (data)`,
];

// Colunas criadas depois da primeira versão. Só acrescenta: nunca apaga dados.
const COLUNAS_NOVAS = {
  produtos: { altura: 'REAL', largura: 'REAL', espessura: 'REAL', data_fim: 'TEXT', imagem_em: 'TEXT', personalizado: 'INTEGER NOT NULL DEFAULT 0', categoria_id: 'INTEGER', loja: 'INTEGER NOT NULL DEFAULT 1' }, // loja: aparece na vitrine
  imagens: { capa: 'TEXT' }, // tamanho médio, para a vitrine
  // etapa: vazia = pronta entrega; fila, produzindo, pronto ou entregue = encomenda
  vendas: { motivo_bonificacao: 'TEXT', observacao: 'TEXT', aviso: 'TEXT', etapa: 'TEXT', entrega_prevista: 'TEXT', solicitacao_id: 'INTEGER', recebido_em: 'TEXT', vence: 'TEXT', orcamento_id: 'INTEGER' }, // sem recebido_em = falta receber; vence: data combinada; orcamento_id: veio direto de um orçamento, sem solicitação
  // fora: pedida pelo vendedor, mas não entra no orçamento; acrescentada: incluída pela gestão; nome_pedido e qtd_pedida: como o vendedor mandou
  solicitacao_itens: { orcamento_id: 'INTEGER', fora: 'INTEGER NOT NULL DEFAULT 0', acrescentada: 'INTEGER NOT NULL DEFAULT 0', nome_pedido: 'TEXT', qtd_pedida: 'INTEGER', enviada: 'INTEGER NOT NULL DEFAULT 0', alterada: 'INTEGER NOT NULL DEFAULT 0' },
  // enviada: o vendedor já viu esta peça em um orçamento; alterada: ele mudou (1) ou incluiu (2) depois de pedir. mudancas: o resumo para a gestão conferir
  // revisao: sobe a cada alteração do vendedor, para ninguém responder o que já mudou
  solicitacoes: { mudancas: 'TEXT', revisao: 'INTEGER NOT NULL DEFAULT 0', edicao_chave: 'TEXT' },
  // a_produzir: peças vendidas que ainda não existem e por isso não saíram do estoque
  venda_itens: { bonificado: 'INTEGER NOT NULL DEFAULT 0', tabela_cent: 'INTEGER', a_produzir: 'INTEGER NOT NULL DEFAULT 0', personalizado: 'INTEGER NOT NULL DEFAULT 0' }, // tabela_cent: preço normal do item bonificado
};
const VERSAO_BANCO = 16; // aumente ao mudar TABELAS ou COLUNAS_NOVAS
async function prepararBanco(env) {
  try {
    const v = await env.DB.prepare('SELECT versao FROM esquema WHERE id = 1').first();
    if (v && v.versao >= VERSAO_BANCO) return;
  } catch (e) { if (!falhou(e, 'no such table')) throw e; }
  // cria só o que falta: o plano gratuito limita as consultas por acesso
  const existe = new Set((await env.DB.prepare('SELECT name FROM sqlite_master').all()).results.map((x) => x.name));
  const faltando = TABELAS.filter((s) => !existe.has(/IF NOT EXISTS (\w+)/.exec(s)[1]));
  if (faltando.length) await env.DB.batch(faltando.map((s) => env.DB.prepare(s)));
  for (const [tabela, colunas] of Object.entries(COLUNAS_NOVAS)) {
    const { results } = await env.DB.prepare(`PRAGMA table_info(${tabela})`).all();
    const tem = new Set(results.map((c) => c.name));
    for (const [nome, tipo] of Object.entries(colunas)) {
      if (tem.has(nome)) continue;
      const cmds = [env.DB.prepare(`ALTER TABLE ${tabela} ADD COLUMN ${nome} ${tipo}`)];
      // o antigo "Inativo" vira data fim
      if (nome === 'data_fim') cmds.push(env.DB.prepare("UPDATE produtos SET data_fim = date('now', '-3 hours') WHERE ativo = 0"));
      // as vendas de antes deste controle contam como recebidas no dia da venda
      if (nome === 'recebido_em') cmds.push(env.DB.prepare('UPDATE vendas SET recebido_em = data WHERE total_cent > 0'));
      if (nome === 'enviada') cmds.push(env.DB.prepare("UPDATE solicitacao_itens SET enviada = 1 WHERE solicitacao_id IN (SELECT id FROM solicitacoes WHERE status <> 'nova')"));
      try { await env.DB.batch(cmds); } catch (e) { if (!falhou(e, 'duplicate column')) throw e; } // outro acesso criou ao mesmo tempo
    }
  }
  await env.DB.prepare('INSERT INTO esquema (id, versao) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET versao = excluded.versao').bind(VERSAO_BANCO).run();
}

class Erro extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

const CABECALHOS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Modo',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store',
};
const imagemHTTP = (dataUrl, guardar) => {
  const [, mime, b64] = /^data:(image\/\w+);base64,(.+)$/.exec(dataUrl);
  return new Response(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), { headers: { ...CABECALHOS, 'Content-Type': mime, 'Cache-Control': `public, max-age=${guardar}, immutable` } });
};
const json = (dados, status = 200) => new Response(JSON.stringify(dados), {
  status, headers: { ...CABECALHOS, 'Content-Type': 'application/json; charset=utf-8' },
});

// ---------- login ----------
const enc = new TextEncoder();
const chaveHmac = (s) => crypto.subtle.importKey('raw', enc.encode(s), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const deHex = (h) => new Uint8Array((h.match(/../g) || []).map((x) => parseInt(x, 16)));

function segredo(env) {
  if (!env.APP_SENHA || env.APP_SENHA.length < 8) {
    throw new Erro(500, 'Falta configurar a variável APP_SENHA no Worker (mínimo de 8 caracteres).');
  }
  return env.APP_SENHA;
}
async function criarToken(env) {
  const exp = String(Date.now() + DIAS_DE_LOGIN * 864e5);
  return exp + '.' + hex(await crypto.subtle.sign('HMAC', await chaveHmac(segredo(env)), enc.encode('login:' + exp)));
}
const resumo = async (t) => hex(await crypto.subtle.digest('SHA-256', enc.encode(t)));
// Devolve quem está usando: { gestor: true } ou { gestor: false, vendedor }
async function exigirLogin(req, env) {
  const s = segredo(env), cab = req.headers.get('Authorization') || '';
  const link = /^Bearer v_([0-9a-f]{48})$/.exec(cab);
  if (link) {
    const a = await env.DB.prepare('SELECT vendedor FROM acessos WHERE codigo_hash = ?').bind(await resumo(link[1])).first();
    if (!a || !COM_LINK.includes(a.vendedor)) throw new Erro(401, 'Este link não vale mais. Peça um novo ao Jellison.');
    return { gestor: false, vendedor: a.vendedor };
  }
  const m = /^Bearer (\d{1,15})\.([0-9a-f]{64})$/.exec(cab);
  const ok = m && Number(m[1]) > Date.now() &&
    await crypto.subtle.verify('HMAC', await chaveHmac(s), deHex(m[2]), enc.encode('login:' + m[1]));
  if (!ok) throw new Erro(401, 'Entre com a senha para continuar.');
  return { gestor: true };
}
async function listarAcessos(env) {
  const { results } = await env.DB.prepare('SELECT vendedor, criado_em FROM acessos').all();
  return { acessos: COM_LINK.map((v) => ({ vendedor: v, criado_em: results.find((a) => a.vendedor === v)?.criado_em || null })) };
}
async function criarAcesso(env, c) { // um link novo cancela o anterior da mesma pessoa
  const v = escolha(c.vendedor, COM_LINK, 'vendedor');
  const codigo = hex(crypto.getRandomValues(new Uint8Array(24)));
  await env.DB.prepare('INSERT INTO acessos (vendedor, codigo_hash, criado_em) VALUES (?,?,?) ON CONFLICT (vendedor) DO UPDATE SET codigo_hash = excluded.codigo_hash, criado_em = excluded.criado_em')
    .bind(v, await resumo(codigo), agora()).run();
  await env.DB.prepare('DELETE FROM push_aparelhos WHERE quem = ?').bind(v).run(); // quem perdeu o link não recebe mais avisos
  return { codigo };
}
async function cancelarAcesso(env, c) {
  const v = escolha(c.vendedor, COM_LINK, 'vendedor');
  await env.DB.batch(['DELETE FROM acessos WHERE vendedor = ?', 'DELETE FROM push_aparelhos WHERE quem = ?'].map((s) => env.DB.prepare(s).bind(v)));
  return { ok: true };
}
async function entrar(req, env, corpo) {
  const s = segredo(env);
  const ip = req.headers.get('CF-Connecting-IP') || 'local';
  const corte = Date.now() - 15 * 6e4;
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM erros_senha WHERE ip = ? AND quando > ?').bind(ip, corte).first();
  if (n.n >= MAX_ERROS_SENHA) throw new Erro(429, 'Muitas tentativas. Espere 15 minutos.');
  // compara por HMAC para não vazar a senha pelo tempo de resposta
  const k = await chaveHmac(s);
  const certo = await crypto.subtle.sign('HMAC', k, enc.encode(s));
  if (!await crypto.subtle.verify('HMAC', k, certo, enc.encode(String(corpo.senha ?? '')))) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM erros_senha WHERE quando <= ?').bind(corte),
      env.DB.prepare('INSERT INTO erros_senha (ip, quando) VALUES (?, ?)').bind(ip, Date.now()),
    ]);
    throw new Erro(401, 'Senha incorreta.');
  }
  return { token: await criarToken(env) };
}

// ---------- notificações (Web Push) ----------
const b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64u = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const juntar = (...l) => { const r = new Uint8Array(l.reduce((a, x) => a + x.length, 0)); let i = 0; for (const x of l) { r.set(x, i); i += x.length; } return r; };
async function chavePush(env) {
  const ler = () => env.DB.prepare('SELECT publica, privada FROM push_chave WHERE id = 1').first();
  const k = await ler(); if (k) return k;
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  await env.DB.prepare('INSERT INTO push_chave (id, publica, privada) VALUES (1, ?, ?) ON CONFLICT (id) DO NOTHING')
    .bind(b64u(await crypto.subtle.exportKey('raw', par.publicKey)), JSON.stringify(await crypto.subtle.exportKey('jwk', par.privateKey))).run();
  return ler();
}
async function hkdf(sal, chave, info, n) {
  const k = await crypto.subtle.importKey('raw', chave, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sal, info }, k, n * 8));
}
// só o aparelho consegue abrir a mensagem (RFC 8291); o serviço do navegador no meio do caminho não lê nada
async function cifrarPush(msg, p256dh, auth) {
  const deles = deB64u(p256dh), par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const minha = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey)), sal = crypto.getRandomValues(new Uint8Array(16));
  const comum = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', deles, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, par.privateKey, 256));
  const ikm = await hkdf(deB64u(auth), comum, juntar(enc.encode('WebPush: info\0'), deles, minha), 32);
  const k = await crypto.subtle.importKey('raw', await hkdf(sal, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const corpo = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: await hkdf(sal, ikm, enc.encode('Content-Encoding: nonce\0'), 12) }, k, juntar(enc.encode(msg), new Uint8Array([2]))));
  return juntar(sal, new Uint8Array([0, 0, 16, 0, 65]), minha, corpo);
}
async function enviarPush(env, aparelhos, msg) { // devolve quantos o serviço do navegador aceitou
  const { publica, privada } = await chavePush(env);
  const k = await crypto.subtle.importKey('jwk', JSON.parse(privada), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']), assinadas = new Map();
  const assinar = async (origem) => {
    const j = [{ typ: 'JWT', alg: 'ES256' }, { aud: origem, exp: Math.floor(Date.now() / 1000) + 43200, sub: 'https://coisas3d.github.io/c3d-gestao/' }].map((x) => b64u(enc.encode(JSON.stringify(x)))).join('.');
    return `${j}.${b64u(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, enc.encode(j)))}`;
  };
  const r = await Promise.all(aparelhos.map(async (a) => {
    try {
      const o = new URL(a.endpoint).origin; if (!assinadas.has(o)) assinadas.set(o, assinar(o));
      const resp = await fetch(a.endpoint, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(8000), body: await cifrarPush(JSON.stringify(msg), a.p256dh, a.auth),
        headers: { TTL: '172800', Urgency: 'high', 'Content-Type': 'application/octet-stream', 'Content-Encoding': 'aes128gcm', Authorization: `vapid t=${await assinadas.get(o)}, k=${publica}` } });
      if (resp.status === 404 || resp.status === 410) await env.DB.prepare('DELETE FROM push_aparelhos WHERE endpoint = ?').bind(a.endpoint).run(); // desligou ou desinstalou
      else if (!resp.ok) console.error('push', resp.status);
      return resp.ok;
    } catch (e) { console.error('push', e); return false; }
  }));
  return r.filter(Boolean).length;
}
// manda sem segurar a resposta da tela; devolve quantos aparelhos vão ser avisados. Nunca atrapalha o que já foi gravado.
async function notificar(env, quem, msg) {
  if (env.corte?.ligado) return 0; // modo de teste não incomoda ninguém
  try {
    const { results } = await env.DB.prepare('SELECT * FROM push_aparelhos WHERE quem = ? ORDER BY criado_em DESC LIMIT 15').bind(quem).all();
    if (!results.length) return 0;
    const p = enviarPush(env, results, msg).catch((e) => console.error('push', e));
    if (env.ctx?.waitUntil) env.ctx.waitUntil(p); else await p;
    return results.length;
  } catch (e) { console.error('push', e); return 0; }
}
const SERVICO_PUSH = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)+notify\.windows\.com)$/;
async function ligarPush(env, quem, c) {
  let u, p, a; try { u = new URL(c.endpoint); p = deB64u(c.keys.p256dh); a = deB64u(c.keys.auth); } catch { throw new Erro(400, 'Dados inválidos.'); }
  if (u.protocol !== 'https:' || u.port || !SERVICO_PUSH.test(u.hostname) || c.endpoint.length > 1000 || p.length !== 65 || p[0] !== 4 || a.length !== 16) throw new Erro(400, 'Este navegador não é compatível com as notificações.');
  await env.DB.prepare('INSERT INTO push_aparelhos (endpoint, quem, p256dh, auth, criado_em) VALUES (?,?,?,?,?) ON CONFLICT (endpoint) DO UPDATE SET quem = excluded.quem, p256dh = excluded.p256dh, auth = excluded.auth, criado_em = excluded.criado_em')
    .bind(c.endpoint, quem, c.keys.p256dh, c.keys.auth, agora()).run();
  return { ok: true };
}
async function desligarPush(env, quem, c) {
  await env.DB.prepare('DELETE FROM push_aparelhos WHERE endpoint = ? AND quem = ?').bind(String(c.endpoint ?? ''), quem).run();
  return { ok: true };
}
async function testarPush(env, quem, c) {
  const { results } = await env.DB.prepare('SELECT * FROM push_aparelhos WHERE endpoint = ? AND quem = ?').bind(String(c.endpoint ?? ''), quem).all();
  return { enviado: results.length > 0 && await enviarPush(env, results, { titulo: 'Notificações ligadas', texto: 'É assim que o aviso vai chegar neste aparelho.', tela: 'orcar', marca: 'exemplo' }) > 0 };
}
const dinheiro = (c) => `R$ ${(c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.')}`;

// ---------- validação ----------
function inteiro(v, nome, min, max = 1e9) {
  if (!Number.isInteger(v) || v < min || v > max) throw new Erro(400, `${nome}: valor inválido.`);
  return v;
}
function texto(v, nome, max, obrigatorio = true) {
  const t = String(v ?? '').trim();
  if (obrigatorio && !t) throw new Erro(400, `Informe: ${nome}.`);
  if (t.length > max) throw new Erro(400, `${nome}: texto muito longo.`);
  return t;
}
function dataValida(v) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? new Date(v + 'T00:00:00Z') : null;
  if (!d || isNaN(d) || d.toISOString().slice(0, 10) !== v) throw new Erro(400, 'Data inválida.');
  return v;
}
function escolha(v, lista, nome) {
  if (!lista.includes(v)) throw new Erro(400, `Escolha: ${nome}.`);
  return v;
}
function dadosProduto(c) {
  return [
    inteiro(c.codigo, 'Código', 1, 999999999999),
    texto(c.nome, 'nome do produto', 120),
    inteiro(c.custo_cent, 'Custo de produção', 0),
    inteiro(c.venda_cent, 'Valor de venda', 0),
    inteiro(c.minimo ?? 0, 'Estoque mínimo', 0),
    medida(c.altura, 'Altura'), medida(c.largura, 'Largura'), medida(c.espessura, 'Profundidade'),
    c.personalizado ? 1 : 0,
  ];
}
function medida(v, nome) { // em milímetros
  if (v === null || v === undefined) return null;
  if (typeof v !== 'number' || !(v > 0) || v > 10000) throw new Erro(400, `${nome}: valor inválido.`);
  return v;
}
function foto(v, max) {
  if (typeof v !== 'string' || v.length > max || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(v)) throw new Erro(400, 'Imagem inválida ou grande demais.');
  return v;
}
// ---------- categorias ----------
const listarCategorias = (env) => env.DB.prepare('SELECT id, nome FROM categorias ORDER BY nome COLLATE NOCASE');
// c.categoria_id: ausente = não mexe, null = sem categoria
const comandosCategoria = (env, codigo, c) => (c.categoria_id === undefined ? []
  : [env.DB.prepare('UPDATE produtos SET categoria_id = (SELECT id FROM categorias WHERE id = ?) WHERE codigo = ?').bind(c.categoria_id === null ? null : inteiro(c.categoria_id, 'Categoria', 1), codigo)]);
async function salvarCategoria(env, id, c) {
  const nome = texto(c.nome, 'nome da categoria', 60);
  if (id && !await env.DB.prepare('SELECT 1 AS x FROM categorias WHERE id = ?').bind(id).first()) throw new Erro(404, 'Categoria não encontrada.');
  const cmds = [id ? env.DB.prepare('UPDATE categorias SET nome = ? WHERE id = ?').bind(nome, id) : env.DB.prepare('INSERT INTO categorias (nome) VALUES (?)').bind(nome)];
  if (Array.isArray(c.produtos)) { // a lista completa dos produtos desta categoria
    const j = JSON.stringify(c.produtos.map((x) => inteiro(x, 'Produto', 1))), cat = '(SELECT id FROM categorias WHERE nome = ?)';
    cmds.push(env.DB.prepare(`UPDATE produtos SET categoria_id = NULL WHERE categoria_id = ${cat} AND id NOT IN (SELECT value FROM json_each(?))`).bind(nome, j),
      env.DB.prepare(`UPDATE produtos SET categoria_id = ${cat} WHERE id IN (SELECT value FROM json_each(?))`).bind(nome, j));
  }
  try { await env.DB.batch(cmds); } catch (e) {
    if (falhou(e, 'UNIQUE')) throw new Erro(409, `Já existe a categoria "${nome}".`);
    throw e;
  }
  return { ok: true };
}
async function excluirCategoria(env, id) { // os produtos ficam, só perdem a categoria
  await env.DB.batch([env.DB.prepare('UPDATE produtos SET categoria_id = NULL WHERE categoria_id = ?').bind(id), env.DB.prepare('DELETE FROM categorias WHERE id = ?').bind(id)]);
  return { ok: true };
}
// c.loja: ausente = não mexe
const comandosLoja = (env, codigo, c) => (c.loja === undefined ? [] : [env.DB.prepare('UPDATE produtos SET loja = ? WHERE codigo = ?').bind(c.loja ? 1 : 0, codigo)]);
// c.imagem: ausente = não mexe, null = tira a foto, { imagem, mini } = troca a foto
function comandosImagem(env, codigo, c) {
  if (c.imagem === undefined) return [];
  if (c.imagem === null) {
    return [env.DB.prepare('DELETE FROM imagens WHERE produto_id = (SELECT id FROM produtos WHERE codigo = ?)').bind(codigo),
      env.DB.prepare('UPDATE produtos SET imagem_em = NULL WHERE codigo = ?').bind(codigo)];
  }
  return [env.DB.prepare(`INSERT INTO imagens (produto_id, imagem, mini, capa) SELECT id, ?, ?, ? FROM produtos WHERE codigo = ?
      ON CONFLICT (produto_id) DO UPDATE SET imagem = excluded.imagem, mini = excluded.mini, capa = excluded.capa`).bind(foto(c.imagem.imagem, 900000), foto(c.imagem.mini, 60000), c.imagem.capa ? foto(c.imagem.capa, 120000) : null, codigo),
    env.DB.prepare('UPDATE produtos SET imagem_em = ? WHERE codigo = ?').bind(agora(), codigo)];
}
const agora = () => new Date().toISOString();
const falhou = (e, trecho) => String(e && e.message).includes(trecho);

// ---------- produtos ----------
async function inicio(env) {
  const [p, c, g, s, k, m, l] = await env.DB.batch([
    env.DB.prepare(`SELECT p.*, EXISTS (SELECT 1 FROM venda_itens i WHERE i.produto_id = p.id) AS tem_venda,
      (SELECT COALESCE(SUM(i.a_produzir), 0) FROM venda_itens i JOIN vendas v ON v.id = i.venda_id WHERE i.produto_id = p.id AND v.status = 'ok') AS encomendadas,
      (SELECT COUNT(*) FROM midias x WHERE x.produto_id = p.id AND x.tipo = 'video' AND x.pronta = 1) AS videos
      FROM produtos p ORDER BY nome COLLATE NOCASE`),
    env.DB.prepare('SELECT cliente, MAX(id) AS u FROM vendas GROUP BY cliente ORDER BY u DESC LIMIT 300'),
    env.DB.prepare('SELECT dados FROM config WHERE id = 1'),
    contarAvisos(env, null),
    listarCategorias(env),
    env.DB.prepare('SELECT COALESCE(SUM(tamanho), 0) AS usado FROM midias'),
    contarLoja(env),
  ]);
  return { produtos: p.results, clientes: c.results.map((x) => x.cliente), vendedores: VENDEDORES, pagamentos: PAGAMENTOS, config: g.results[0] ? JSON.parse(g.results[0].dados) : null, avisos: s.results[0].n, teste: env.corte.ligado, categorias: k.results, espaco: { usado: m.results[0].usado, limite: ESPACO_MIDIAS }, loja: l.results[0].n };
}
// gestão: solicitações para analisar; vendedor: orçamentos dele que ficaram prontos
const contarAvisos = (env, vendedor) => (vendedor
  ? env.DB.prepare("SELECT COUNT(*) AS n FROM solicitacoes WHERE status = 'respondida' AND vendedor = ? AND id > ?").bind(vendedor, env.corte.sol)
  : env.DB.prepare("SELECT COUNT(*) AS n FROM solicitacoes WHERE status = 'nova' AND id > ?").bind(env.corte.sol));
async function inicioVendedor(env, vendedor) { // sem custos, parâmetros nem clientes dos outros
  const [p, c, s, k] = await env.DB.batch([
    env.DB.prepare(`SELECT id, codigo, nome, venda_cent, estoque, minimo, ativo, altura, largura, espessura, data_fim, imagem_em, personalizado, categoria_id,
      (SELECT COUNT(*) FROM midias x WHERE x.produto_id = p.id AND x.tipo = 'video' AND x.pronta = 1) AS videos FROM produtos p ORDER BY nome COLLATE NOCASE`),
    env.DB.prepare('SELECT cliente, MAX(id) AS u FROM vendas WHERE vendedor = ? GROUP BY cliente ORDER BY u DESC LIMIT 300').bind(vendedor),
    contarAvisos(env, vendedor),
    listarCategorias(env),
  ]);
  return { produtos: p.results, clientes: c.results.map((x) => x.cliente), vendedores: [vendedor], pagamentos: PAGAMENTOS, vendedor, avisos: s.results[0].n, teste: env.corte.ligado, categorias: k.results };
}
async function criarProduto(env, c) {
  const d = dadosProduto(c);
  const qtd = c.personalizado ? 0 : inteiro(c.estoque ?? 0, 'Quantidade', 0); // personalizado não tem saldo
  const data = dataValida(c.data);
  const cmds = [env.DB.prepare('INSERT INTO produtos (codigo, nome, custo_cent, venda_cent, minimo, altura, largura, espessura, personalizado, estoque, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?)').bind(...d, qtd, agora())];
  if (qtd > 0) {
    cmds.push(env.DB.prepare(`INSERT INTO movimentos (produto_id, tipo, qtd, saldo, motivo, data, criado_em)
      SELECT id, 'entrada', ?, estoque, 'Estoque inicial', ?, ? FROM produtos WHERE codigo = ?`).bind(qtd, data, agora(), d[0]));
  }
  cmds.push(...comandosCategoria(env, d[0], c), ...comandosLoja(env, d[0], c), ...comandosImagem(env, d[0], c));
  try { await env.DB.batch(cmds); } catch (e) {
    if (falhou(e, 'UNIQUE')) throw new Erro(409, `Já existe um produto com o código ${d[0]}.`);
    throw e;
  }
  return { ok: true, id: (await env.DB.prepare('SELECT id FROM produtos WHERE codigo = ?').bind(d[0]).first()).id };
}
async function editarProduto(env, id, c) {
  const d = dadosProduto(c);
  const fim = c.data_fim ? dataValida(c.data_fim) : null;
  const atual = await env.DB.prepare('SELECT estoque FROM produtos WHERE id = ?').bind(id).first();
  if (!atual) throw new Erro(404, 'Produto não encontrado.');
  if (c.personalizado && atual.estoque) throw new Erro(409, `Este produto tem ${atual.estoque} em estoque. Zere o saldo em Movimentar antes de marcar como personalizado.`);
  try {
    await env.DB.batch([env.DB.prepare('UPDATE produtos SET codigo=?, nome=?, custo_cent=?, venda_cent=?, minimo=?, altura=?, largura=?, espessura=?, personalizado=?, data_fim=? WHERE id=?').bind(...d, fim, id),
      ...comandosCategoria(env, d[0], c), ...comandosLoja(env, d[0], c), ...comandosImagem(env, d[0], c)]);
  } catch (e) {
    if (falhou(e, 'UNIQUE')) throw new Erro(409, `Já existe um produto com o código ${d[0]}.`);
    throw e;
  }
  return { ok: true };
}
async function mudarDataFim(env, id, c) { // null volta a vender
  const r = await env.DB.prepare('UPDATE produtos SET data_fim = ? WHERE id = ?').bind(c.data_fim ? dataValida(c.data_fim) : null, id).run();
  if (!r.meta.changes) throw new Erro(404, 'Produto não encontrado.');
  return { ok: true };
}
async function excluirProduto(env, id) { // só sem nenhuma venda, nem cancelada
  const semVenda = 'NOT EXISTS (SELECT 1 FROM venda_itens WHERE produto_id = ?)';
  await env.DB.batch(['movimentos WHERE produto_id = ?', 'imagens WHERE produto_id = ?', 'midia_partes WHERE midia_id IN (SELECT id FROM midias WHERE produto_id = ?)', 'midias WHERE produto_id = ?', 'produtos WHERE id = ?']
    .map((t) => env.DB.prepare(`DELETE FROM ${t} AND ${semVenda}`).bind(id, id)));
  if (await env.DB.prepare('SELECT 1 AS x FROM produtos WHERE id = ?').bind(id).first()) throw new Erro(409, 'Este produto já tem venda registrada e não pode ser excluído. Use a data fim.');
  return { ok: true };
}
async function listarMinis(env) {
  return { minis: (await env.DB.prepare('SELECT i.produto_id, i.mini, p.imagem_em FROM imagens i JOIN produtos p ON p.id = i.produto_id').all()).results };
}
async function verImagem(env, id) {
  const r = await env.DB.prepare('SELECT imagem FROM imagens WHERE produto_id = ?').bind(id).first();
  if (!r) throw new Erro(404, 'Este produto não tem foto.');
  return r;
}
// ---------- fotos extras e vídeos ----------
const PARTE = 600000, MAX_MIDIAS = { foto: 8, video: 3 }, MIMES = { foto: ['image/jpeg'], video: ['video/webm', 'video/mp4', 'video/quicktime'] };
const MAX_ARQUIVO = 30 * 1048576;
const ESPACO_MIDIAS = 300 * 1048576; // o banco gratuito tem 500 MB e o arquivo ocupa 1/3 a mais: sobra folga para as vendas
const letras = (bytes) => 4 * Math.ceil(bytes / 3); // tamanho em base64
async function listarMidias(env, produto) {
  return { midias: (await env.DB.prepare('SELECT id, tipo, mime, tamanho, partes, mini FROM midias WHERE produto_id = ? AND pronta = 1 ORDER BY tipo, id').bind(produto).all()).results };
}
async function criarMidia(env, produto, c) {
  const tipo = escolha(c.tipo, ['foto', 'video'], 'foto ou vídeo'), mime = escolha(c.mime, MIMES[tipo], 'arquivo WebM, MP4 ou JPG');
  const nome = texto(c.nome, 'nome do arquivo', 120), tam = c.tamanho;
  if (!Number.isInteger(tam) || tam < 1 || tam > MAX_ARQUIVO) throw new Erro(400, 'O arquivo passa do limite de 30 MB.');
  const velha = new Date(Date.now() - 864e5).toISOString(), restos = 'FROM midias WHERE pronta = 0 AND criado_em < ?'; // envios que pararam no meio há mais de um dia
  const [, , p, q, s] = await env.DB.batch([
    env.DB.prepare(`DELETE FROM midia_partes WHERE midia_id IN (SELECT id ${restos})`).bind(velha), env.DB.prepare(`DELETE ${restos}`).bind(velha),
    env.DB.prepare('SELECT 1 AS x FROM produtos WHERE id = ?').bind(produto),
    env.DB.prepare('SELECT COUNT(*) AS n FROM midias WHERE produto_id = ? AND tipo = ? AND pronta = 1').bind(produto, tipo),
    env.DB.prepare('SELECT COALESCE(SUM(tamanho), 0) AS n FROM midias'),
  ]);
  if (!p.results.length) throw new Erro(404, 'Produto não encontrado.');
  if (q.results[0].n >= MAX_MIDIAS[tipo]) throw new Erro(409, `O limite é de ${MAX_MIDIAS[tipo]} ${tipo === 'foto' ? 'fotos extras' : 'vídeos'} por produto.`);
  if (s.results[0].n + tam > ESPACO_MIDIAS) throw new Erro(409, 'O espaço para fotos e vídeos acabou (300 MB). Apague algum vídeo que não usa mais.');
  return env.DB.prepare('INSERT INTO midias (produto_id, tipo, nome, mime, tamanho, partes, mini, criado_em) VALUES (?,?,?,?,?,?,?,?) RETURNING id')
    .bind(produto, tipo, nome, mime, tam, Math.ceil(tam / PARTE), foto(c.mini, 60000), agora()).first();
}
async function gravarParte(env, id, n, c) {
  if (typeof c.dados !== 'string' || !c.dados || c.dados.length > letras(PARTE) || !/^[A-Za-z0-9+/]+=*$/.test(c.dados)) throw new Erro(400, 'Parte do arquivo inválida.');
  const r = await env.DB.prepare('INSERT OR REPLACE INTO midia_partes (midia_id, n, dados) SELECT id, ?, ? FROM midias WHERE id = ? AND pronta = 0 AND partes > ?').bind(n, c.dados, id, n).run();
  if (!r.meta.changes) throw new Erro(404, 'Este envio não existe mais. Escolha o arquivo de novo.');
  return { ok: true };
}
async function concluirMidia(env, id) { // só aparece para os vendedores depois de chegar inteira
  const m = await env.DB.prepare('SELECT tamanho, partes, pronta, (SELECT COUNT(*) FROM midia_partes WHERE midia_id = m.id) AS n, (SELECT SUM(LENGTH(dados)) FROM midia_partes WHERE midia_id = m.id) AS l FROM midias m WHERE id = ?').bind(id).first();
  if (!m) throw new Erro(404, 'Arquivo não encontrado.');
  if (m.pronta) return { ok: true };
  if (m.n !== m.partes || m.l !== (m.partes - 1) * letras(PARTE) + letras(m.tamanho - (m.partes - 1) * PARTE)) throw new Erro(409, 'O arquivo não chegou inteiro. Tire da lista e envie de novo.');
  await env.DB.prepare('UPDATE midias SET pronta = 1 WHERE id = ?').bind(id).run();
  return { ok: true };
}
async function lerParte(env, id, n) {
  const r = await env.DB.prepare('SELECT p.dados FROM midia_partes p JOIN midias m ON m.id = p.midia_id WHERE p.midia_id = ? AND p.n = ? AND m.pronta = 1').bind(id, n).first();
  if (!r) throw new Erro(404, 'Este arquivo foi apagado do cadastro.');
  return r;
}
async function excluirMidia(env, id) {
  await env.DB.batch([env.DB.prepare('DELETE FROM midia_partes WHERE midia_id = ?').bind(id), env.DB.prepare('DELETE FROM midias WHERE id = ?').bind(id)]);
  return { ok: true };
}
async function movimentar(env, c) {
  const id = inteiro(c.produto_id, 'Produto', 1);
  const tipo = escolha(c.tipo, ['entrada', 'saida', 'contagem'], 'tipo de movimento');
  const n = inteiro(c.qtd, 'Quantidade', tipo === 'contagem' ? 0 : 1);
  const data = dataValida(c.data);
  const motivo = texto(c.motivo, 'Motivo', 200, false);
  const chave = c.chave === undefined ? crypto.randomUUID() : texto(c.chave, 'chave', 64);
  if (await env.DB.prepare('SELECT 1 AS x FROM movimento_chaves WHERE chave = ?').bind(chave).first()) return { ok: true };
  const p = await env.DB.prepare('SELECT estoque, personalizado FROM produtos WHERE id = ?').bind(id).first();
  if (!p) throw new Erro(404, 'Produto não encontrado.');
  if (p.personalizado) throw new Erro(400, 'Produto personalizado não tem saldo: ele é feito por encomenda.');
  const delta = tipo === 'entrada' ? n : tipo === 'saida' ? -n : n - p.estoque;
  if (!delta) throw new Erro(400, 'A contagem é igual ao saldo atual. Nada mudou.');
  // Na contagem, só grava se o saldo ainda for o que foi lido.
  const sql = tipo === 'contagem'
    ? env.DB.prepare('UPDATE produtos SET estoque = CASE WHEN estoque = ? THEN ? ELSE -1 END WHERE id = ?').bind(p.estoque, n, id)
    : env.DB.prepare('UPDATE produtos SET estoque = estoque + ? WHERE id = ?').bind(delta, id);
  try {
    await env.DB.batch([env.DB.prepare('INSERT INTO movimento_chaves (chave, criado_em) VALUES (?, ?)').bind(chave, agora()), sql,
      env.DB.prepare(`INSERT INTO movimentos (produto_id, tipo, qtd, saldo, motivo, data, criado_em)
        SELECT id, ?, ?, estoque, ?, ?, ? FROM produtos WHERE id = ?`)
        .bind(tipo === 'contagem' ? 'ajuste' : tipo, delta, motivo, data, agora(), id)]);
  } catch (e) {
    if (falhou(e, 'UNIQUE')) return { ok: true }; // o mesmo envio chegou duas vezes ao mesmo tempo
    if (falhou(e, 'CHECK')) {
      throw new Erro(409, tipo === 'contagem' ? 'O saldo mudou enquanto você contava. Confira e tente de novo.' : 'Estoque insuficiente para esta saída.');
    }
    throw e;
  }
  return { ok: true };
}
async function listarMovimentos(env, q) {
  const r = await env.DB.prepare(`SELECT m.*, p.codigo, p.nome FROM movimentos m JOIN produtos p ON p.id = m.produto_id
    WHERE m.id > ${env.corte.mov} AND m.data BETWEEN ? AND ? ORDER BY m.data DESC, m.id DESC`)
    .bind(dataValida(q.get('de')), dataValida(q.get('ate'))).all();
  return { movimentos: r.results };
}

// ---------- vendas ----------
async function vendaPorChave(env, chave) {
  const v = await env.DB.prepare('SELECT id, total_cent, etapa FROM vendas WHERE chave = ?').bind(chave).first();
  return v && { ok: true, id: v.id, total_cent: v.total_cent, etapa: v.etapa };
}
// ext: peças sob medida, de uma solicitação { linhas, id, entrega } ou de um orçamento { linhas, orcamento, entrega, etapa }
// etapa 'pronto' ou 'entregue': as peças já existem e não passam pela fila de produção
async function criarVenda(env, c, gestor, ext = null, extras = []) { // extras: comandos gravados junto com a venda
  const chave = texto(c.chave, 'chave', 64);
  const repetida = await vendaPorChave(env, chave); // reenvio por queda de internet
  if (repetida) return repetida;

  const vendedor = escolha(c.vendedor, VENDEDORES, 'vendedor');
  const cliente = texto(c.cliente, 'nome do cliente', 120);
  const data = dataValida(c.data);
  const observacao = texto(c.observacao, 'Observação', 1000, false);
  if (!Array.isArray(c.itens) || (!c.itens.length && !ext?.linhas.length) || c.itens.length > 40) throw new Erro(400, 'Adicione de 1 a 40 produtos ao pedido.');

  // qtd é o total de peças; bonus é quantas delas saem de graça
  const itens = new Map();
  for (const i of c.itens) {
    const id = inteiro(i.produto_id, 'Produto', 1), a = itens.get(id) || { qtd: 0, bonus: 0 };
    const qtd = inteiro(i.qtd, 'Quantidade', 1, 100000);
    itens.set(id, { qtd: a.qtd + qtd, bonus: a.bonus + inteiro(i.bonus ?? 0, 'Quantidade bonificada', 0, qtd) });
  }
  const todos = [...itens.values()], temBonus = todos.some((i) => i.bonus), tudoBonus = !ext && todos.every((i) => i.bonus === i.qtd);
  if (temBonus && !gestor) throw new Erro(403, 'Só a gestão pode bonificar produtos.');
  const motivo = temBonus ? texto(c.motivo_bonificacao, 'motivo da bonificação', 200) : null;
  const pagamento = tudoBonus ? 'Bonificação' : escolha(c.pagamento, PAGAMENTOS, 'forma de pagamento');

  const ids = [...itens.keys()];
  const { results } = !ids.length ? { results: [] } : await env.DB.prepare(`SELECT * FROM produtos WHERE (data_fim IS NULL OR data_fim > ?) AND id IN (${ids.map(() => '?').join(',')})`).bind(data, ...ids).all();
  if (results.length !== ids.length) throw new Erro(409, 'Um dos produtos não está mais disponível. Atualize a tela.');

  let subtotal = 0, custo = 0, produzir = 0;
  const linhas = []; // um produto pode ter duas linhas: a paga e a bonificada
  for (const p of results) {
    const { qtd, bonus } = itens.get(p.id), pagas = qtd - bonus;
    let saldo = p.personalizado ? 0 : p.estoque; // o que der sai do estoque; o resto entra na produção
    const separar = (n) => { const s = Math.min(saldo, n); saldo -= s; produzir += n - s; return { s, falta: n - s }; };
    subtotal += p.venda_cent * pagas;
    custo += p.custo_cent * qtd;
    const base = { id: p.id, codigo: p.codigo, nome: p.nome, custo: p.custo_cent, tabela: p.venda_cent, pers: p.personalizado };
    const a = separar(pagas), b = separar(bonus);
    // depois: peças do mesmo produto que ainda saem na linha seguinte (para o saldo do histórico)
    if (pagas) linhas.push({ ...base, ...a, q: pagas, venda: p.venda_cent, bonus: 0, depois: b.s });
    if (bonus) linhas.push({ ...base, ...b, q: bonus, venda: 0, bonus: 1, depois: 0 });
  }
  const feitas = ext?.etapa === 'pronto' || ext?.etapa === 'entregue';
  for (const l of ext?.linhas || []) { // sob medida: sem produto no estoque, para produzir (a não ser que já esteja feita)
    const falta = feitas ? 0 : l.q;
    subtotal += l.venda * l.q; custo += l.custo * l.q; produzir += falta;
    linhas.push({ id: 0, codigo: 0, nome: l.nome, custo: l.custo, tabela: l.venda, pers: 1, s: 0, falta, q: l.q, venda: l.venda, bonus: 0, depois: 0 });
  }
  // A tela informa quantas peças vão para a produção; se não bater, o estoque mudou e a pessoa precisa conferir.
  if (produzir !== (c.a_produzir ?? 0)) throw new Erro(409, 'O estoque mudou agora há pouco. Confira o pedido e confirme de novo.');
  const desconto = inteiro(c.desconto_cent ?? 0, 'Desconto', 0, subtotal);
  const total = subtotal - desconto;
  if (total !== c.total_cent) throw new Erro(409, 'O preço de um produto mudou. Confira o pedido e confirme de novo.');

  // tela antiga ainda aberta não manda a_receber: conta como recebida, como era antes
  const vence = total && c.a_receber && c.vence ? dataValida(c.vence) : null, recebido = total && !c.a_receber ? data : null;
  if (vence && vence < data) throw new Erro(400, 'A data combinada para o pagamento é anterior à venda.');

  const t = agora(), j = JSON.stringify(linhas), x = (k) => `json_extract(j.value, '$.${k}')`;
  // Poucos comandos, qualquer que seja o número de itens: o plano gratuito limita as consultas por acesso.
  const cmds = [
    env.DB.prepare(`INSERT INTO vendas (chave, vendedor, cliente, data, pagamento, subtotal_cent, desconto_cent, total_cent, custo_cent, motivo_bonificacao, observacao, aviso, etapa, entrega_prevista, solicitacao_id, criado_em, recebido_em, vence, orcamento_id)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(chave, vendedor, cliente, data, pagamento, subtotal, desconto, total, custo, motivo, observacao, produzir ? AVISO_PRODUCAO : null, produzir ? 'fila' : feitas ? ext.etapa : null, ext?.entrega || null, ext?.id || null, t, recebido, vence, ext?.orcamento || null),
    env.DB.prepare(`UPDATE produtos SET estoque = estoque - (SELECT SUM(${x('s')}) FROM json_each(?) j WHERE ${x('id')} = produtos.id)
      WHERE id IN (SELECT ${x('id')} FROM json_each(?) j)`).bind(j, j),
    env.DB.prepare(`INSERT INTO venda_itens (venda_id, produto_id, codigo, nome, qtd, venda_cent, custo_cent, bonificado, tabela_cent, a_produzir, personalizado)
      SELECT v.id, ${x('id')}, ${x('codigo')}, ${x('nome')}, ${x('q')}, ${x('venda')}, ${x('custo')}, ${x('bonus')}, ${x('tabela')}, ${x('falta')}, ${x('pers')}
      FROM json_each(?) j JOIN vendas v ON v.chave = ? ORDER BY j.key`).bind(j, chave),
    env.DB.prepare(`INSERT INTO movimentos (produto_id, tipo, qtd, saldo, motivo, venda_id, data, criado_em)
      SELECT p.id, CASE ${x('bonus')} WHEN 1 THEN 'bonificacao' ELSE 'venda' END, -${x('s')}, p.estoque + ${x('depois')},
        CASE ${x('bonus')} WHEN 1 THEN ? ELSE ? END, v.id, ?, ?
      FROM json_each(?) j JOIN produtos p ON p.id = ${x('id')} JOIN vendas v ON v.chave = ? WHERE ${x('s')} > 0 ORDER BY j.key`)
      .bind(`${cliente}: ${motivo}`, cliente, data, t, j, chave),
  ];
  if (ext?.id) cmds.push(env.DB.prepare("UPDATE solicitacoes SET status = 'convertida', venda_id = (SELECT id FROM vendas WHERE chave = ?) WHERE id = ?").bind(chave, ext.id));
  cmds.push(...extras);
  // O batch é uma transação: ou grava tudo, ou nada.
  try { await env.DB.batch(cmds); } catch (e) {
    if (falhou(e, 'CHECK')) throw new Erro(409, 'O estoque mudou agora há pouco e não é mais suficiente. Confira o pedido.');
    if (falhou(e, 'UNIQUE')) return vendaPorChave(env, chave);
    throw e;
  }
  return vendaPorChave(env, chave);
}
/* Corrige os dados de um pedido já gravado, sem mexer em produtos nem no estoque.
   O histórico em Movimentos acompanha o nome do cliente e a data da venda. */
async function corrigirVenda(env, id, c) {
  const v = await env.DB.prepare('SELECT * FROM vendas WHERE id = ?').bind(id).first();
  if (!v) throw new Erro(404, 'Pedido não encontrado.');
  if (v.status !== 'ok') throw new Erro(409, 'Este pedido foi cancelado.');
  const vendedor = escolha(c.vendedor, VENDEDORES, 'vendedor'), cliente = texto(c.cliente, 'nome do cliente', 120), data = dataValida(c.data), observacao = texto(c.observacao, 'Observação', 1000, false);
  const pagamento = v.subtotal_cent ? escolha(c.pagamento, PAGAMENTOS, 'forma de pagamento') : v.pagamento; // só bonificação: não há o que pagar
  const desconto = inteiro(c.desconto_cent ?? 0, 'Desconto', 0, v.subtotal_cent), total = v.subtotal_cent - desconto;
  if (total && v.vence && v.vence < data && !v.recebido_em) throw new Erro(400, 'A data combinada para o pagamento ficou antes da venda. Corrija em Recebimento primeiro.');
  const recebido = !total ? null : v.recebido_em === v.data ? data : v.recebido_em; // pago no ato: acompanha a data da venda
  await env.DB.batch([
    env.DB.prepare("UPDATE vendas SET vendedor = ?, cliente = ?, data = ?, pagamento = ?, observacao = ?, desconto_cent = ?, total_cent = ?, recebido_em = ?, vence = ? WHERE id = ? AND status = 'ok'")
      .bind(vendedor, cliente, data, pagamento, observacao, desconto, total, recebido, total ? v.vence : null, id),
    env.DB.prepare(`UPDATE movimentos SET data = CASE WHEN criado_em = ?1 AND tipo IN ('venda', 'bonificacao') THEN ?2 ELSE data END,
      motivo = CASE WHEN motivo = ?3 THEN ?4 WHEN motivo = 'Produzido para ' || ?3 THEN 'Produzido para ' || ?4 WHEN tipo = 'bonificacao' AND substr(motivo, 1, length(?3) + 2) = ?3 || ': ' THEN ?4 || substr(motivo, length(?3) + 1) ELSE motivo END
      WHERE venda_id = ?5 AND tipo <> 'cancelamento'`).bind(v.criado_em, data, v.cliente, cliente, id),
  ]);
  return { ok: true };
}
async function cancelarVenda(env, id, c) {
  const motivo = texto(c.motivo, 'motivo do cancelamento', 200);
  const data = dataValida(c.data);
  const v = await env.DB.prepare('SELECT status FROM vendas WHERE id = ?').bind(id).first();
  if (!v) throw new Erro(404, 'Pedido não encontrado.');
  if (v.status !== 'ok') throw new Erro(409, 'Este pedido já foi cancelado.');
  // Só volta ao estoque o que já existe: nem o que faltava produzir, nem peça personalizada.
  // Tudo depende de o pedido ainda estar 'ok', para nunca devolver o estoque duas vezes.
  const aindaOk = "EXISTS (SELECT 1 FROM vendas WHERE id = ? AND status = 'ok')";
  await env.DB.batch([
    env.DB.prepare(`UPDATE produtos SET estoque = estoque + (SELECT SUM(qtd - a_produzir) FROM venda_itens WHERE venda_id = ? AND produto_id = produtos.id)
      WHERE id IN (SELECT produto_id FROM venda_itens WHERE venda_id = ? AND personalizado = 0) AND ${aindaOk}`).bind(id, id, id),
    env.DB.prepare(`INSERT INTO movimentos (produto_id, tipo, qtd, saldo, motivo, venda_id, data, criado_em)
      SELECT p.id, 'cancelamento', SUM(i.qtd - i.a_produzir), p.estoque, ?, i.venda_id, ?, ? FROM venda_itens i JOIN produtos p ON p.id = i.produto_id
      WHERE i.venda_id = ? AND i.personalizado = 0 AND ${aindaOk} GROUP BY p.id HAVING SUM(i.qtd - i.a_produzir) > 0`).bind(motivo, data, agora(), id, id),
    env.DB.prepare(`UPDATE vendas SET status = 'cancelada', motivo_cancelamento = ? WHERE id = ? AND status = 'ok'`).bind(motivo, id),
  ]);
  return { ok: true };
}
// vendedor: quando informado, só os pedidos dessa pessoa e sem nenhum custo
async function buscarVendas(env, filtro, params, vendedor) {
  const onde = `v.id > ${env.corte.venda} AND ${filtro} AND (? IS NULL OR v.vendedor = ?)`, b = [...params, vendedor, vendedor];
  const [v, i] = await env.DB.batch([
    env.DB.prepare(`SELECT v.* FROM vendas v WHERE ${onde} ORDER BY v.data DESC, v.id DESC`).bind(...b),
    env.DB.prepare(`SELECT i.* FROM venda_itens i JOIN vendas v ON v.id = i.venda_id WHERE ${onde} ORDER BY i.id`).bind(...b),
  ]);
  const limpar = (x) => { delete x.chave; if (vendedor) delete x.custo_cent; return x; };
  const porVenda = new Map(v.results.map((x) => [x.id, Object.assign(limpar(x), { itens: [] })]));
  for (const x of i.results) porVenda.get(x.venda_id)?.itens.push(limpar(x));
  return { vendas: v.results };
}
const listarVendas = (env, q, vendedor = null) => buscarVendas(env, 'v.data BETWEEN ? AND ?', [dataValida(q.get('de')), dataValida(q.get('ate'))], vendedor);
// Encomendas ainda não entregues, de qualquer data
const listarProducao = (env, vendedor = null) => buscarVendas(env, "v.status = 'ok' AND v.etapa IN ('fila', 'produzindo', 'pronto')", [], vendedor);

// Vendas confirmadas que ainda não foram pagas, de qualquer data
const listarReceber = (env, vendedor = null) => buscarVendas(env, "v.status = 'ok' AND v.total_cent > 0 AND v.recebido_em IS NULL", [], vendedor);
async function mudarRecebimento(env, id, c) { // recebido_em vazio volta para "a receber"
  const recebido = c.recebido_em ? dataValida(c.recebido_em) : null, vence = c.vence ? dataValida(c.vence) : null;
  const r = await env.DB.prepare("UPDATE vendas SET recebido_em = ?, vence = ? WHERE id = ? AND status = 'ok' AND total_cent > 0").bind(recebido, vence, id).run();
  if (!r.meta.changes) throw new Erro(409, 'Este pedido foi cancelado ou não tem valor a receber.');
  return { ok: true };
}

async function mudarProducao(env, id, c) {
  const etapa = escolha(c.etapa, ['fila', 'produzindo', 'pronto', 'entregue'], 'etapa');
  const entrega = c.entrega_prevista ? dataValida(c.entrega_prevista) : null;
  const data = dataValida(c.data);
  const v = await env.DB.prepare('SELECT status, etapa FROM vendas WHERE id = ?').bind(id).first();
  if (!v) throw new Erro(404, 'Pedido não encontrado.');
  if (v.status !== 'ok') throw new Erro(409, 'Este pedido foi cancelado.');
  if (!v.etapa) throw new Erro(400, 'Este pedido é de pronta entrega.');
  const { results } = await env.DB.prepare('SELECT id, produto_id, a_produzir, bonificado, personalizado FROM venda_itens WHERE venda_id = ? AND a_produzir > 0 ORDER BY id').bind(id).all();
  const mudar = env.DB.prepare("UPDATE vendas SET etapa = ?, entrega_prevista = ? WHERE id = ? AND status = 'ok'").bind(etapa, entrega, id);
  if (etapa === 'fila' || etapa === 'produzindo') {
    if (!results.length) throw new Erro(409, 'As peças deste pedido já ficaram prontas.');
    // se outra pessoa marcou como pronto neste instante, não volta para a produção
    const r = await env.DB.prepare("UPDATE vendas SET etapa = ?, entrega_prevista = ? WHERE id = ? AND status = 'ok' AND EXISTS (SELECT 1 FROM venda_itens WHERE venda_id = vendas.id AND a_produzir > 0)").bind(etapa, entrega, id).run();
    if (!r.meta.changes) throw new Erro(409, 'As peças deste pedido já ficaram prontas.');
    return { ok: true };
  }
  // Ficou pronto: cada item foi produzido para o pedido ou separado do estoque.
  const linhas = results.map((i) => ({ item: i.id, id: i.produto_id, n: i.a_produzir, bonus: i.bonificado, est: !i.personalizado && c.origem?.[i.id] === 'estoque' ? 1 : 0 }));
  linhas.forEach((l, k) => { l.depois = linhas.slice(k + 1).reduce((a, x) => a + (x.id === l.id && x.est ? x.n : 0), 0); });
  const j = JSON.stringify(linhas), x = (k) => `json_extract(j.value, '$.${k}')`;
  // Só vale para o que ainda está pendente: repetir o envio não mexe no estoque de novo.
  const pend = `FROM json_each(?) j JOIN venda_itens i ON i.id = ${x('item')} AND i.a_produzir = ${x('n')} JOIN vendas v ON v.id = i.venda_id AND v.status = 'ok'`;
  try {
    await env.DB.batch([
      env.DB.prepare(`UPDATE produtos SET estoque = estoque - (SELECT SUM(${x('n')}) ${pend} WHERE ${x('est')} = 1 AND i.produto_id = produtos.id)
        WHERE id IN (SELECT i.produto_id ${pend} WHERE ${x('est')} = 1)`).bind(j, j),
      env.DB.prepare(`INSERT INTO movimentos (produto_id, tipo, qtd, saldo, motivo, venda_id, data, criado_em)
        SELECT p.id, 'producao', ${x('n')}, p.estoque + ${x('depois')} + ${x('n')}, 'Produzido para ' || v.cliente, v.id, ?, ? ${pend} JOIN produtos p ON p.id = i.produto_id
        WHERE ${x('est')} = 0 ORDER BY j.key`).bind(data, agora(), j),
      env.DB.prepare(`INSERT INTO movimentos (produto_id, tipo, qtd, saldo, motivo, venda_id, data, criado_em)
        SELECT p.id, CASE i.bonificado WHEN 1 THEN 'bonificacao' ELSE 'venda' END, -${x('n')}, p.estoque + ${x('depois')}, v.cliente, v.id, ?, ? ${pend} JOIN produtos p ON p.id = i.produto_id
        ORDER BY j.key`).bind(data, agora(), j),
      env.DB.prepare(`UPDATE venda_itens SET a_produzir = 0 WHERE venda_id = ? AND EXISTS (SELECT 1 FROM vendas WHERE id = ? AND status = 'ok')`).bind(id, id),
      mudar,
    ]);
  } catch (e) {
    if (falhou(e, 'CHECK')) throw new Erro(409, 'O estoque não tem peças suficientes para separar. Marque como produzido ou lance a entrada antes.');
    throw e;
  }
  return { ok: true };
}

// ---------- solicitações de orçamento (peças sob medida) ----------
async function criarSolicitacao(env, c, deVendedor = false) {
  const chave = texto(c.chave, 'chave', 64);
  const jaFoi = () => env.DB.prepare('SELECT id FROM solicitacoes WHERE chave = ?').bind(chave).first();
  if (await jaFoi()) return { ok: true, ...(await jaFoi()) };
  const vendedor = escolha(c.vendedor, VENDEDORES, 'vendedor');
  const pecas = Array.isArray(c.pecas) ? c.pecas : [], catalogo = Array.isArray(c.catalogo) ? c.catalogo : [];
  if (!pecas.length || pecas.length > 5) throw new Erro(400, 'Inclua de 1 a 5 peças sob medida.');
  if (catalogo.length > 10) throw new Erro(400, 'Inclua no máximo 10 produtos do catálogo.');
  const item = env.DB.prepare(`INSERT INTO solicitacao_itens (solicitacao_id, ordem, produto_id, nome, qtd, altura, largura, espessura, cor, cor_detalhe, necessaria_em, observacao)
    SELECT id, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? FROM solicitacoes WHERE chave = ?`);
  const cmds = [env.DB.prepare('INSERT INTO solicitacoes (chave, data, vendedor, cliente, observacao, criado_em) VALUES (?,?,?,?,?,?)')
    .bind(chave, dataValida(c.data), vendedor, texto(c.cliente, 'nome do cliente', 120), texto(c.observacao, 'Observação', 1000, false), agora())];
  pecas.forEach((p, k) => {
    const m = [medida(p.altura, 'Altura'), medida(p.largura, 'Largura'), medida(p.espessura, 'Profundidade')];
    if (!m.some(Boolean)) throw new Erro(400, 'Informe pelo menos uma medida aproximada de cada peça.');
    cmds.push(item.bind(k, null, texto(p.nome, 'nome da peça', 120), inteiro(p.qtd, 'Quantidade', 1, 10000), ...m,
      escolha(p.cor, ['multicor', 'monocromatica'], 'cor da peça'), texto(p.cor_detalhe, 'Detalhe da cor', 120, false), dataValida(p.necessaria_em), texto(p.observacao, 'Observação da peça', 1000, false), chave));
    const fotos = Array.isArray(p.fotos) ? p.fotos : [];
    if (fotos.length > 3) throw new Erro(400, 'Envie no máximo 3 fotos por peça.');
    for (const f of fotos) {
      cmds.push(env.DB.prepare(`INSERT INTO solicitacao_fotos (item_id, tipo, imagem, mini)
        SELECT i.id, 'referencia', ?, ? FROM solicitacao_itens i JOIN solicitacoes s ON s.id = i.solicitacao_id WHERE s.chave = ? AND i.ordem = ?`).bind(foto(f?.imagem, 900000), foto(f?.mini, 60000), chave, k));
    }
  });
  catalogo.forEach((p, k) => cmds.push(env.DB.prepare(`INSERT INTO solicitacao_itens (solicitacao_id, ordem, produto_id, nome, qtd)
    SELECT s.id, ?, p.id, p.nome, ? FROM solicitacoes s JOIN produtos p ON p.id = ? WHERE s.chave = ?`).bind(100 + k, inteiro(p.qtd, 'Quantidade', 1, 10000), inteiro(p.produto_id, 'Produto', 1), chave)));
  try { await env.DB.batch(cmds); } catch (e) { if (!falhou(e, 'UNIQUE')) throw e; return { ok: true, ...(await jaFoi()) }; }
  const nova = await jaFoi(), n = pecas.length + catalogo.length;
  if (deVendedor) await notificar(env, 'gestao', { titulo: 'Nova solicitação de orçamento', texto: `${vendedor}, para ${String(c.cliente).trim()}: ${n} ${n > 1 ? 'itens' : 'item'}.`, tela: 'orcar', marca: `sol-${nova.id}` });
  return { ok: true, ...nova };
}
// id: uma só; sem id: as últimas 200 e todas as que ainda estão em aberto
async function listarSolicitacoes(env, vendedor = null, id = null) {
  const onde = `s.id > ${env.corte.sol} AND (? IS NULL OR s.id = ?) AND (? IS NULL OR s.vendedor = ?) AND (s.status IN ('nova', 'respondida') OR s.id = ? OR s.id > (SELECT COALESCE(MAX(id), 0) - 200 FROM solicitacoes))`;
  const b = [id, id, vendedor, vendedor, id];
  const [s, i, f] = await env.DB.batch([
    env.DB.prepare(`SELECT s.* FROM solicitacoes s WHERE ${onde} ORDER BY s.id DESC`).bind(...b),
    env.DB.prepare(`SELECT i.*, p.venda_cent AS preco_catalogo, p.custo_cent AS custo_catalogo FROM solicitacao_itens i JOIN solicitacoes s ON s.id = i.solicitacao_id LEFT JOIN produtos p ON p.id = i.produto_id WHERE ${onde} ORDER BY i.ordem`).bind(...b),
    env.DB.prepare(`SELECT f.id, f.item_id, f.tipo, f.mini FROM solicitacao_fotos f JOIN solicitacao_itens i ON i.id = f.item_id JOIN solicitacoes s ON s.id = i.solicitacao_id WHERE ${onde} ORDER BY f.id`).bind(...b),
  ]);
  const itens = new Map(), sols = new Map(s.results.map((x) => { delete x.chave; delete x.edicao_chave; x.itens = []; return [x.id, x]; }));
  for (const x of i.results) {
    const dona = sols.get(x.solicitacao_id);
    if (x.produto_id) { x.venda_cent = x.preco_catalogo; x.custo_cent = x.custo_catalogo; }
    delete x.preco_catalogo; delete x.custo_catalogo;
    if (vendedor) {
      delete x.custo_cent; delete x.orcamento_id;
      if (dona.status === 'nova' && !x.produto_id) { // o rascunho é só da gestão: até ela enviar, o vendedor vê o que pediu
        if (x.acrescentada && !x.enviada) continue;
        x.venda_cent = null; if (!x.enviada) x.fora = 0; x.nome = x.nome_pedido || x.nome; x.qtd = x.qtd_pedida || x.qtd;
      }
    }
    x.fotos = []; itens.set(x.id, x); dona.itens.push(x);
  }
  for (const x of f.results) {
    const it = itens.get(x.item_id);
    if (it && !(vendedor && x.tipo === 'estimada' && sols.get(it.solicitacao_id).status === 'nova')) it.fotos.push(x);
  }
  return s.results;
}
async function umaSolicitacao(env, id, vendedor) {
  const [s] = await listarSolicitacoes(env, vendedor, id);
  if (!s) throw new Erro(404, 'Solicitação não encontrada.');
  return s;
}
// pronto: false guarda um rascunho (a solicitação volta para análise)
const MAX_PECAS = 20;
const abertaOuErro = (s) => { if (!['nova', 'respondida'].includes(s.status)) throw new Erro(409, 'Esta solicitação já foi encerrada ou virou pedido.'); return s; };
const pecasDe = (s) => s.itens.filter((i) => !i.produto_id);
// um comando só para todas as peças: o plano gratuito limita as consultas por acesso
const COLS_PECA = ['nome', 'nome_pedido', 'qtd_pedida', 'qtd', 'custo_cent', 'venda_cent', 'altura', 'largura', 'espessura', 'orcamento_id', 'fora'];
const gravarPecas = (env, l) => env.DB.prepare(`UPDATE solicitacao_itens SET ${COLS_PECA.map((k) => `${k} = json_extract(j.value, '$.${k}')`).join(', ')} FROM json_each(?) j WHERE solicitacao_itens.id = json_extract(j.value, '$.id')`)
  .bind(JSON.stringify(l.map((i) => Object.fromEntries(['id', ...COLS_PECA].map((k) => [k, i[k] ?? null])))));
const voltarAnalise = (env, id) => env.DB.prepare("UPDATE solicitacoes SET status = 'nova' WHERE id = ? AND status = 'respondida'").bind(id);
async function responderSolicitacao(env, id, c) {
  const s = abertaOuErro(await umaSolicitacao(env, id, null));
  if (c.revisao !== undefined && c.revisao !== s.revisao) throw new Erro(409, 'O vendedor alterou esta solicitação agora há pouco. Feche e abra de novo para ver o que mudou.');
  const cmds = [], pecas = new Map(pecasDe(s).map((i) => [i.id, i])), mudou = [], semFoto = [];
  if (!Array.isArray(c.itens) || c.itens.length > MAX_PECAS) throw new Erro(400, 'Dados inválidos.');
  for (const n of c.itens) {
    const i = pecas.get(n.id);
    if (!i) throw new Erro(400, 'Peça não encontrada nesta solicitação.');
    const v = (k, f) => { if (n[k] !== undefined) i[k] = n[k] === null ? null : f(n[k]); };
    if (!i.orcamento_id) { // com orçamento vinculado, quem manda é o orçamento
      v('custo_cent', (x) => inteiro(x, 'Custo', 0)); v('venda_cent', (x) => inteiro(x, 'Preço', 0));
      v('altura', (x) => medida(x, 'Altura')); v('largura', (x) => medida(x, 'Largura')); v('espessura', (x) => medida(x, 'Profundidade'));
      mudou.push(i);
    }
    if (n.imagem !== undefined) semFoto.push(i.id);
    if (n.imagem) cmds.push(env.DB.prepare("INSERT INTO solicitacao_fotos (item_id, tipo, imagem, mini) VALUES (?, 'estimada', ?, ?)").bind(i.id, foto(n.imagem.imagem, 900000), foto(n.imagem.mini, 60000)));
  }
  if (semFoto.length) cmds.unshift(env.DB.prepare("DELETE FROM solicitacao_fotos WHERE tipo = 'estimada' AND item_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(semFoto)));
  if (mudou.length) cmds.push(gravarPecas(env, mudou));
  const validade = c.validade === undefined ? s.validade : c.validade && dataValida(c.validade);
  const entrega = c.entrega_prevista === undefined ? s.entrega_prevista : c.entrega_prevista && dataValida(c.entrega_prevista);
  const recado = c.recado === undefined ? s.recado : texto(c.recado, 'Recado', 1000, false);
  if (c.pronto) {
    if (s.itens.every((i) => i.fora)) throw new Erro(400, 'Inclua pelo menos uma peça no orçamento.');
    for (const i of pecas.values()) if (!i.fora && (!i.venda_cent || i.custo_cent === null)) throw new Erro(400, `Preencha o custo e o preço de "${i.nome}", ou toque em "Deixar fora".`);
    if (!validade) throw new Erro(400, 'Informe até quando o orçamento vale.');
  }
  cmds.push(env.DB.prepare("UPDATE solicitacoes SET status = ?, validade = ?, entrega_prevista = ?, recado = ? WHERE id = ? AND status IN ('nova', 'respondida')").bind(c.pronto ? 'respondida' : 'nova', validade || null, entrega || null, recado || null, id));
  if (c.pronto) cmds.push(env.DB.prepare('UPDATE solicitacao_itens SET enviada = 1, alterada = 0 WHERE solicitacao_id = ?').bind(id), env.DB.prepare('UPDATE solicitacoes SET mudancas = NULL WHERE id = ?').bind(id));
  await env.DB.batch(cmds);
  if (!c.pronto) return { ok: true };
  const total = s.itens.reduce((a, i) => a + (i.fora ? 0 : (i.venda_cent || 0) * i.qtd), 0);
  return { ok: true, avisados: !COM_LINK.includes(s.vendedor) ? null : await notificar(env, s.vendedor, { titulo: s.status === 'respondida' ? 'Orçamento atualizado' : 'Orçamento pronto!', texto: `${s.cliente}: ${dinheiro(total)}. Toque para ver e enviar ao cliente.`, tela: 'orcar', marca: `sol-${id}` }) };
}
// o orçamento guarda as medidas como foram digitadas ("12,5")
const medidaDigitada = (v) => { const n = Number(String(v ?? '').trim().replace(',', '.')); return n > 0 && n <= 10000 ? n : null; };
function levarOrcamento(i, o) { // a peça da solicitação passa a ter o que está no orçamento
  const d = typeof o.dados === 'string' ? JSON.parse(o.dados) : o.dados || {}, m = ['altura', 'largura', 'espessura'].map((k) => medidaDigitada(d[k]));
  if (m.some(Boolean)) [i.altura, i.largura, i.espessura] = m;
  if (i.id && !i.acrescentada) { i.nome_pedido ??= i.nome; i.qtd_pedida ??= i.qtd; }
  return Object.assign(i, { nome: o.descricao, qtd: o.qtd, custo_cent: o.custo_cent, venda_cent: o.unit_cent, orcamento_id: o.id, fora: 0 });
}
/* Mudanças nas peças enquanto a gestão analisa:
   vincular { orcamentos: [{ id, item }] } (sem item entra como peça nova), desvincular, fora, incluir e retirar { item } */
async function mudarPecas(env, id, c) {
  const s = abertaOuErro(await umaSolicitacao(env, id, null)), pecas = pecasDe(s), cmds = [];
  if (c.acao === 'vincular') {
    const l = lista(c.orcamentos, 'Orçamentos', 1, MAX_PECAS), ids = l.map((x) => inteiro(x?.id, 'Orçamento', 1));
    if (new Set(ids).size !== ids.length) throw new Erro(400, 'O mesmo orçamento foi escolhido duas vezes.');
    const alvos = l.map((x) => x.item).filter(Boolean);
    if (new Set(alvos).size !== alvos.length) throw new Erro(400, 'Dois orçamentos foram para a mesma peça. Escolha uma peça para cada um.');
    const { results } = await env.DB.prepare(`SELECT o.*, (SELECT i.solicitacao_id FROM solicitacao_itens i JOIN solicitacoes x ON x.id = i.solicitacao_id WHERE i.orcamento_id = o.id AND x.status <> 'encerrada') AS outra,
      (SELECT MAX(id) FROM vendas WHERE orcamento_id = o.id AND status = 'ok') AS pedido
      FROM orcamentos o WHERE o.id > ? AND o.id IN (SELECT value FROM json_each(?))`).bind(env.corte.orc, JSON.stringify(ids)).all();
    const mudou = [], novas = [];
    for (const x of l) {
      const o = results.find((r) => r.id === x.id);
      if (!o) throw new Erro(404, 'Orçamento não encontrado. Atualize a tela.');
      if (o.outra === id) continue; // reenvio por queda de internet
      if (o.outra) throw new Erro(409, `O orçamento nº ${o.id} já está na solicitação nº ${o.outra}.`);
      if (o.pedido) throw new Erro(409, `O orçamento nº ${o.id} já virou o pedido nº ${o.pedido}.`);
      if (!x.item) { novas.push(levarOrcamento({}, o)); continue; }
      const i = pecas.find((p) => p.id === x.item);
      if (!i) throw new Erro(400, 'Peça não encontrada nesta solicitação.');
      if (i.orcamento_id) throw new Erro(409, `"${i.nome}" já tem um orçamento vinculado.`);
      mudou.push(levarOrcamento(i, o));
    }
    if (pecas.length + novas.length > MAX_PECAS) throw new Erro(400, `Cada solicitação aceita até ${MAX_PECAS} peças.`);
    if (mudou.length) cmds.push(gravarPecas(env, mudou));
    if (novas.length) cmds.push(novasPecas(env, id, novas));
    if (cmds.length) cmds.push(...levarFotos(env, id, [...mudou, ...novas].map((i) => i.orcamento_id)));
  } else {
    const i = pecas.find((p) => p.id === c.item);
    if (!i) throw new Erro(404, 'Peça não encontrada nesta solicitação.');
    if (c.acao === 'retirar') { // só o que a gestão acrescentou; o orçamento continua na lista
      if (!i.acrescentada) throw new Erro(409, 'Esta peça foi pedida pelo vendedor. Use "Deixar fora".');
      cmds.push(env.DB.prepare('DELETE FROM solicitacao_fotos WHERE item_id = ?').bind(i.id), env.DB.prepare('DELETE FROM solicitacao_itens WHERE id = ?').bind(i.id));
    } else if (c.acao === 'desvincular') cmds.push(env.DB.prepare("DELETE FROM solicitacao_fotos WHERE tipo = 'estimada' AND item_id = ? AND EXISTS (SELECT 1 FROM orcamento_fotos WHERE orcamento_id = ?)").bind(i.id, i.orcamento_id), gravarPecas(env, [Object.assign(i, { orcamento_id: null, custo_cent: null, venda_cent: null, nome: i.nome_pedido || i.nome, qtd: i.qtd_pedida || i.qtd })]));
    else cmds.push(gravarPecas(env, [Object.assign(i, { fora: escolha(c.acao, ['fora', 'incluir'], 'o que fazer com a peça') === 'fora' ? 1 : 0 })]));
  }
  // o vendedor só vê a mudança quando a gestão enviar de novo
  if (cmds.length) await env.DB.batch([...cmds, voltarAnalise(env, id)]);
  return umaSolicitacao(env, id, null);
}
// a foto do orçamento passa a ser a foto da peça na solicitação, que o vendedor vê e envia
function levarFotos(env, id, orcs) {
  const quais = 'FROM solicitacao_itens i JOIN orcamento_fotos o ON o.orcamento_id = i.orcamento_id WHERE i.solicitacao_id = ? AND i.orcamento_id IN (SELECT value FROM json_each(?))', b = [id, JSON.stringify(orcs)];
  return [env.DB.prepare(`DELETE FROM solicitacao_fotos WHERE tipo = 'estimada' AND item_id IN (SELECT i.id ${quais})`).bind(...b),
    env.DB.prepare(`INSERT INTO solicitacao_fotos (item_id, tipo, imagem, mini) SELECT i.id, 'estimada', o.imagem, o.mini ${quais}`).bind(...b)];
}
const novasPecas = (env, id, l) => env.DB.prepare(`INSERT INTO solicitacao_itens (solicitacao_id, ordem, nome, qtd, custo_cent, venda_cent, altura, largura, espessura, orcamento_id, acrescentada)
  SELECT ?, (SELECT COALESCE(MAX(ordem), -1) + 1 FROM solicitacao_itens WHERE solicitacao_id = ? AND produto_id IS NULL) + j.key, ${['nome', 'qtd', 'custo_cent', 'venda_cent', 'altura', 'largura', 'espessura', 'orcamento_id'].map((k) => `json_extract(j.value, '$.${k}')`).join(', ')}, 1 FROM json_each(?) j`)
  .bind(id, id, JSON.stringify(l));
/* O vendedor altera o que pediu, enquanto não virou pedido. A solicitação volta para análise e a gestão vê o que mudou.
   Custos, preços e orçamentos já feitos não são apagados. Peças que a gestão deixou fora não entram aqui e continuam como estão. */
async function alterarSolicitacao(env, id, c, dono) {
  const chave = texto(c.chave, 'chave', 64), s = await umaSolicitacao(env, id, dono);
  if ((await env.DB.prepare('SELECT edicao_chave AS k FROM solicitacoes WHERE id = ?').bind(id).first()).k === chave) return { ok: true, id }; // reenvio por queda de internet
  abertaOuErro(s);
  if (c.status !== s.status || c.revisao !== s.revisao) throw new Erro(409, c.status === 'nova' && s.status === 'respondida' ? 'O orçamento ficou pronto enquanto você alterava. Veja o orçamento antes de mudar.' : 'Esta solicitação mudou enquanto você alterava. Abra de novo.');
  const antes = new Map(pecasDe(s).filter((i) => !i.fora).map((i) => [i.id, i])), l = lista(c.pecas, 'Peças', 1, MAX_PECAS), cat = Array.isArray(c.catalogo) ? c.catalogo : [];
  if (cat.length > 10) throw new Erro(400, 'Inclua no máximo 10 produtos do catálogo.');
  if (l.filter((p) => !p.id).length > 5) throw new Erro(400, 'Inclua até 5 peças novas por vez.');
  const cliente = texto(c.cliente, 'nome do cliente', 120), observacao = texto(c.observacao, 'Observação', 1000, false), mudou = [], novas = [], fotos = [], semFoto = [], resumo = [], vistos = new Set();
  for (const p of l) {
    const i = p.id ? antes.get(p.id) : null;
    if (p.id && (!i || vistos.has(p.id))) throw new Erro(400, 'Peça não encontrada nesta solicitação.');
    const livre = i?.acrescentada; // incluída pela gestão: pode não ter cor, data nem medida
    const n = { nome: texto(p.nome, 'nome da peça', 120), qtd: inteiro(p.qtd, 'Quantidade', 1, 10000), altura: medida(p.altura, 'Altura'), largura: medida(p.largura, 'Largura'), espessura: medida(p.espessura, 'Profundidade'),
      cor: livre && !p.cor ? null : escolha(p.cor, ['multicor', 'monocromatica'], 'cor da peça'), cor_detalhe: texto(p.cor_detalhe, 'Detalhe da cor', 120, false), necessaria_em: livre && !p.necessaria_em ? null : dataValida(p.necessaria_em), observacao: texto(p.observacao, 'Observação da peça', 1000, false) };
    if (!livre && !(n.altura || n.largura || n.espessura)) throw new Erro(400, 'Informe pelo menos uma medida aproximada de cada peça.');
    const fs = Array.isArray(p.fotos) ? p.fotos : [], fn = fs.filter((x) => !x?.id).map((x) => [foto(x?.imagem, 900000), foto(x?.mini, 60000)]);
    if (fs.length > 3) throw new Erro(400, 'Envie no máximo 3 fotos por peça.');
    if (!i) { novas.push({ ...n, fotos: fn }); resumo.push(`incluiu ${n.qtd} × ${n.nome}`); continue; }
    vistos.add(i.id);
    const ref = i.fotos.filter((x) => x.tipo === 'referencia').map((x) => x.id), ficam = new Set(fs.filter((x) => x?.id).map((x) => x.id)), saem = ref.filter((x) => !ficam.has(x));
    const dif = (...k) => k.some((x) => (n[x] ?? '') !== (i[x] ?? ''));
    const o = [dif('nome') && `nome (era "${i.nome}")`, dif('qtd') && `quantidade de ${i.qtd} para ${n.qtd}`, dif('altura', 'largura', 'espessura') && 'tamanho', dif('cor', 'cor_detalhe') && 'cor', dif('necessaria_em') && 'data', dif('observacao') && 'detalhes', (saem.length || fn.length) && 'fotos'].filter(Boolean);
    if (!o.length) continue;
    mudou.push({ id: i.id, ...n }); resumo.push(`mudou ${n.nome}: ${o.join(', ')}`); semFoto.push(...saem); fotos.push(...fn.map((x) => [i.id, ...x]));
  }
  if (fotos.length + novas.reduce((a, x) => a + x.fotos.length, 0) > 15) throw new Erro(400, 'São muitas fotos de uma vez. Salve com até 15 e depois inclua as outras.');
  const tirar = [...antes.values()].filter((i) => !vistos.has(i.id));
  for (const i of tirar) resumo.push(`tirou ${i.qtd} × ${i.nome}`);
  const catN = cat.map((p) => [inteiro(p.produto_id, 'Produto', 1), inteiro(p.qtd, 'Quantidade', 1, 10000)]), mudouCat = JSON.stringify(catN) !== JSON.stringify(s.itens.filter((i) => i.produto_id).map((i) => [i.produto_id, i.qtd]));
  if (mudouCat) resumo.push('mudou os produtos do catálogo');
  if (cliente !== s.cliente) resumo.push(`mudou o cliente (era "${s.cliente}")`);
  if (observacao !== (s.observacao || '')) resumo.push('mudou a observação geral');
  if (!resumo.length) throw new Erro(400, 'Nada foi alterado.');
  const db = (q, ...b) => env.DB.prepare(q).bind(...b), J = JSON.stringify, ids = J(tirar.map((i) => i.id)), campos = ['altura', 'largura', 'espessura', 'cor', 'cor_detalhe', 'necessaria_em', 'observacao'], v = (k) => `json_extract(j.value, '$.${k}')`;
  const cmds = [db("UPDATE solicitacoes SET status = 'nova', revisao = revisao + 1, edicao_chave = ?, cliente = ?, observacao = ?, mudancas = substr(CASE WHEN mudancas IS NULL THEN '' ELSE mudancas || char(10) END || ?, -3000) WHERE id = ? AND status IN ('nova', 'respondida')", chave, cliente, observacao, resumo.join('\n'), id)];
  if (tirar.length) cmds.push(db('DELETE FROM solicitacao_fotos WHERE item_id IN (SELECT value FROM json_each(?))', ids), db('DELETE FROM solicitacao_itens WHERE id IN (SELECT value FROM json_each(?))', ids));
  if (semFoto.length) cmds.push(db("DELETE FROM solicitacao_fotos WHERE tipo = 'referencia' AND id IN (SELECT value FROM json_each(?))", J(semFoto)));
  // com orçamento vinculado, o nome e a quantidade dele ficam; o que o vendedor quer agora aparece como "Pedida como"
  if (mudou.length) cmds.push(db(`UPDATE solicitacao_itens SET ${campos.map((k) => `${k} = ${v(k)}`).join(', ')}, alterada = MAX(alterada, 1),
    nome_pedido = CASE WHEN orcamento_id IS NULL THEN NULL ELSE ${v('nome')} END, qtd_pedida = CASE WHEN orcamento_id IS NULL THEN NULL ELSE ${v('qtd')} END,
    nome = CASE WHEN orcamento_id IS NULL THEN ${v('nome')} ELSE nome END, qtd = CASE WHEN orcamento_id IS NULL THEN ${v('qtd')} ELSE qtd END FROM json_each(?) j WHERE solicitacao_itens.id = ${v('id')}`, J(mudou)));
  for (const [item, im, mini] of fotos) cmds.push(db("INSERT INTO solicitacao_fotos (item_id, tipo, imagem, mini) VALUES (?, 'referencia', ?, ?)", item, im, mini));
  for (const n of novas) {
    cmds.push(db(`INSERT INTO solicitacao_itens (solicitacao_id, ordem, nome, qtd, ${campos.join(', ')}, alterada) SELECT ?, COALESCE(MAX(ordem), -1) + 1, ?, ?, ${campos.map(() => '?').join(', ')}, 2 FROM solicitacao_itens WHERE solicitacao_id = ? AND produto_id IS NULL`, id, n.nome, n.qtd, ...campos.map((k) => n[k]), id));
    for (const [im, mini] of n.fotos) cmds.push(db("INSERT INTO solicitacao_fotos (item_id, tipo, imagem, mini) SELECT MAX(id), 'referencia', ?, ? FROM solicitacao_itens WHERE solicitacao_id = ? AND produto_id IS NULL", im, mini, id));
  }
  if (mudouCat) {
    cmds.push(db('DELETE FROM solicitacao_itens WHERE solicitacao_id = ? AND produto_id IS NOT NULL', id));
    catN.forEach(([p, q], k) => cmds.push(db('INSERT INTO solicitacao_itens (solicitacao_id, ordem, produto_id, nome, qtd) SELECT ?, ?, id, nome, ? FROM produtos WHERE id = ?', id, 100 + k, q, p)));
  }
  await env.DB.batch(cmds);
  await notificar(env, 'gestao', { titulo: 'Solicitação alterada', texto: `${s.vendedor} mudou o pedido de ${cliente}. Confira o que mudou.`, tela: 'orcar', marca: `sol-${id}` });
  return { ok: true, id };
}
async function converterSolicitacao(env, id, c, quem) {
  const s = await umaSolicitacao(env, id, null), chave = `solicitacao-${id}`;
  if (!quem.gestor && s.vendedor !== quem.vendedor) throw new Erro(404, 'Solicitação não encontrada.');
  if (s.status === 'convertida') { const v = await vendaPorChave(env, chave); if (v) return v; }
  if (s.status !== 'respondida') throw new Erro(409, 'Este orçamento ainda não está pronto ou já foi encerrado.');
  if (s.validade < dataValida(c.data)) throw new Erro(409, 'A validade deste orçamento passou. Peça ao Jellison para atualizar.');
  return criarVenda(env, {
    chave, vendedor: s.vendedor, cliente: s.cliente, data: c.data, pagamento: c.pagamento, observacao: c.observacao, total_cent: c.total_cent, a_produzir: c.a_produzir, a_receber: c.a_receber, vence: c.vence,
    itens: s.itens.filter((i) => i.produto_id).map((i) => ({ produto_id: i.produto_id, qtd: i.qtd })),
  }, quem.gestor, { id, entrega: s.entrega_prevista, linhas: pecasDe(s).filter((i) => !i.fora).map((i) => ({ nome: i.nome, q: i.qtd, venda: i.venda_cent, custo: i.custo_cent })) });
}
async function encerrarSolicitacao(env, id, c, vendedor) {
  const r = await env.DB.prepare("UPDATE solicitacoes SET status = 'encerrada', motivo = ? WHERE id = ? AND status IN ('nova', 'respondida') AND (? IS NULL OR vendedor = ?)")
    .bind(texto(c.motivo, 'motivo', 200), id, vendedor, vendedor).run();
  if (!r.meta.changes) throw new Erro(409, 'Esta solicitação já foi encerrada ou virou pedido.');
  return { ok: true };
}
async function verFotoSolicitacao(env, id, vendedor) {
  const r = await env.DB.prepare(`SELECT f.imagem FROM solicitacao_fotos f JOIN solicitacao_itens i ON i.id = f.item_id JOIN solicitacoes s ON s.id = i.solicitacao_id
    WHERE f.id = ? AND (? IS NULL OR (s.vendedor = ? AND NOT (f.tipo = 'estimada' AND s.status = 'nova')))`).bind(id, vendedor, vendedor).first();
  if (!r) throw new Erro(404, 'Foto não encontrada.');
  return r;
}

// ---------- calculadora e orçamentos ----------
function numero(v, nome, min, max) {
  if (typeof v !== 'number' || !isFinite(v) || v < min || v > max) throw new Erro(400, `${nome}: valor inválido.`);
  return v;
}
function lista(v, nome, min, max) {
  if (!Array.isArray(v) || v.length < min || v.length > max) throw new Erro(400, `${nome}: quantidade de linhas inválida.`);
  return v;
}
async function salvarConfig(env, c) {
  const dados = {
    hora_maquina: numero(c.hora_maquina, 'Hora de máquina', 0, 10000),
    hora_manual: numero(c.hora_manual, 'Hora de trabalho', 0, 10000),
    falha: numero(c.falha, 'Reserva para falhas', 0, 200),
    lucro: numero(c.lucro, 'Lucro sobre o custo', 0, 10000),
    arredondar: escolha(c.arredondar, ['nao', '50', '90'], 'arredondamento'),
    validade_dias: inteiro(c.validade_dias, 'Validade', 1, 365),
    canais: lista(c.canais, 'Canais', 1, 20).map((x) => ({ nome: texto(x?.nome, 'nome do canal', 60), taxa: numero(x.taxa, 'Taxa do canal', 0, 90), fixa: numero(x.fixa, 'Taxa fixa', 0, 10000) })),
    filamentos: lista(c.filamentos, 'Filamentos', 1, 200).map((x) => ({ nome: texto(x?.nome, 'nome do filamento', 100), kg: numero(x.kg, 'Preço por kg', 0, 100000) })),
    insumos: lista(c.insumos, 'Insumos', 0, 200).map((x) => ({ nome: texto(x?.nome, 'nome do insumo', 100), custo: numero(x.custo, 'Custo do insumo', 0, 100000) })),
  };
  await env.DB.prepare('INSERT INTO config (id, dados) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET dados = excluded.dados').bind(JSON.stringify(dados)).run();
  return { ok: true };
}
function camposOrcamento(c) {
  const dados = JSON.stringify(c.dados ?? {});
  if (dados.length > 20000) throw new Erro(400, 'Orçamento muito grande.');
  return { validade: dataValida(c.validade), vendedor: escolha(c.vendedor, VENDEDORES, 'vendedor'), cliente: texto(c.cliente, 'nome do cliente', 120), descricao: texto(c.descricao, 'nome da peça', 120),
    qtd: inteiro(c.qtd, 'Quantidade', 1, 100000), unit_cent: inteiro(c.unit_cent, 'Preço', 1), custo_cent: inteiro(c.custo_cent, 'Custo', 0), dados };
}
// c.solicitacao { id, item }: já entra na solicitação do vendedor, na peça pedida ou como peça nova
async function criarOrcamento(env, c) {
  const chave = texto(c.chave, 'chave', 64), o = camposOrcamento(c), alvo = c.solicitacao;
  if (alvo) { // confere antes de gravar, para não sobrar orçamento solto
    const i = pecasDe(abertaOuErro(await umaSolicitacao(env, inteiro(alvo.id, 'Solicitação', 1), null)));
    if (alvo.item && !i.some((p) => p.id === alvo.item)) throw new Erro(404, 'Esta peça não está mais na solicitação.');
    if (!alvo.item && i.length >= MAX_PECAS) throw new Erro(400, `Cada solicitação aceita até ${MAX_PECAS} peças.`);
  }
  const im = c.foto ? [foto(c.foto.imagem, 900000), foto(c.foto.mini, 60000)] : null;
  const cmds = [env.DB.prepare(`INSERT INTO orcamentos (chave, data, ${Object.keys(o).join(', ')}, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT (chave) DO NOTHING`)
    .bind(chave, dataValida(c.data), ...Object.values(o), agora())];
  if (im) cmds.push(env.DB.prepare('INSERT INTO orcamento_fotos (orcamento_id, imagem, mini) SELECT id, ?, ? FROM orcamentos WHERE chave = ? ON CONFLICT (orcamento_id) DO NOTHING').bind(...im, chave));
  await env.DB.batch(cmds);
  const { id } = await env.DB.prepare('SELECT id FROM orcamentos WHERE chave = ?').bind(chave).first();
  if (alvo) await mudarPecas(env, alvo.id, { acao: 'vincular', orcamentos: [{ id, item: alvo.item || null }] });
  return { ok: true, id };
}
// pedido valendo de cada orçamento: feito direto dele ou pela solicitação em que ele entrou
const PEDIDO_DO_ORCAMENTO = `(SELECT oid, MAX(vid) AS pedido_id FROM (SELECT orcamento_id AS oid, id AS vid FROM vendas WHERE status = 'ok' AND orcamento_id IS NOT NULL
  UNION ALL SELECT i.orcamento_id, x.id FROM vendas x JOIN solicitacao_itens i ON i.solicitacao_id = x.solicitacao_id WHERE x.status = 'ok' AND i.orcamento_id IS NOT NULL AND i.fora = 0) GROUP BY oid)`;
async function converterOrcamento(env, id, c) {
  const o = await env.DB.prepare(`SELECT o.*, w.pedido_id, (SELECT MAX(s.id) FROM solicitacao_itens i JOIN solicitacoes s ON s.id = i.solicitacao_id WHERE i.orcamento_id = o.id AND s.status IN ('nova', 'respondida')) AS aberta,
    (SELECT MAX(id) FROM vendas WHERE orcamento_id = o.id) AS anterior, (SELECT chave FROM vendas WHERE orcamento_id = o.id AND status = 'ok') AS direto FROM orcamentos o LEFT JOIN ${PEDIDO_DO_ORCAMENTO} w ON w.oid = o.id WHERE o.id = ?`).bind(id).first();
  if (!o) throw new Erro(404, 'Este orçamento foi excluído.');
  if (o.direto) return vendaPorChave(env, o.direto); // reenvio por queda de internet, ou outra pessoa transformou antes
  if (o.pedido_id) throw new Erro(409, `Este orçamento já virou o pedido nº ${o.pedido_id}.`);
  if (o.aberta) throw new Erro(409, `Este orçamento faz parte da solicitação nº ${o.aberta}. Transforme em pedido por lá.`);
  if (o.status !== 'aprovado') throw new Erro(409, 'Marque o orçamento como aprovado antes de transformar em pedido.');
  const etapa = escolha(c.etapa, ['fila', 'pronto', 'entregue'], 'situação da peça'), d = JSON.parse(o.dados);
  const chave = `orcamento-${id}-${o.anterior || 0}`; // dois envios ao mesmo tempo disputam a mesma chave; cancelado o pedido, a chave muda
  return criarVenda(env, { chave, vendedor: o.vendedor, cliente: o.cliente, data: c.data, pagamento: c.pagamento, observacao: c.observacao, total_cent: c.total_cent, a_produzir: c.a_produzir, a_receber: c.a_receber, vence: c.vence, itens: [] },
    true, { orcamento: id, etapa, entrega: /^\d{4}-\d{2}-\d{2}$/.test(d.entrega || '') ? d.entrega : null, linhas: [{ nome: o.descricao, q: o.qtd, venda: o.unit_cent, custo: o.custo_cent }] });
}
async function listarOrcamentos(env) {
  const r = await env.DB.prepare(`SELECT o.*, v.sid AS solicitacao_id, v.aberta AS solicitacao_aberta, w.pedido_id, f.mini AS foto_mini FROM orcamentos o LEFT JOIN ${PEDIDO_DO_ORCAMENTO} w ON w.oid = o.id LEFT JOIN orcamento_fotos f ON f.orcamento_id = o.id
    LEFT JOIN (SELECT i.orcamento_id, MAX(s.id) AS sid, MAX(s.status IN ('nova', 'respondida')) AS aberta FROM solicitacao_itens i JOIN solicitacoes s ON s.id = i.solicitacao_id
      WHERE i.orcamento_id IS NOT NULL AND s.status <> 'encerrada' GROUP BY i.orcamento_id) v ON v.orcamento_id = o.id WHERE o.id > ? ORDER BY o.id DESC LIMIT 500`).bind(env.corte.orc).all();
  return { orcamentos: r.results.map(({ chave, dados, ...o }) => ({ ...o, dados: JSON.parse(dados) })) };
}
// v: { imagem, mini } troca; null tira. A solicitação em aberto acompanha.
function comandosFoto(env, id, v) {
  const abertas = "FROM solicitacao_itens i JOIN solicitacoes s ON s.id = i.solicitacao_id WHERE i.orcamento_id = ? AND s.status IN ('nova', 'respondida')";
  const cmds = [env.DB.prepare(`DELETE FROM solicitacao_fotos WHERE tipo = 'estimada' AND item_id IN (SELECT i.id ${abertas})`).bind(id)];
  if (!v) return [...cmds, env.DB.prepare('DELETE FROM orcamento_fotos WHERE orcamento_id = ?').bind(id)];
  const im = [foto(v.imagem, 900000), foto(v.mini, 60000)];
  return [...cmds, env.DB.prepare('INSERT INTO orcamento_fotos (orcamento_id, imagem, mini) VALUES (?,?,?) ON CONFLICT (orcamento_id) DO UPDATE SET imagem = excluded.imagem, mini = excluded.mini').bind(id, ...im),
    env.DB.prepare(`INSERT INTO solicitacao_fotos (item_id, tipo, imagem, mini) SELECT i.id, 'estimada', ?, ? ${abertas}`).bind(...im, id)];
}
async function trocarFotoOrcamento(env, id, c) {
  if (!await env.DB.prepare('SELECT 1 AS n FROM orcamentos WHERE id = ?').bind(id).first()) throw new Erro(404, 'Este orçamento foi excluído.');
  await env.DB.batch(comandosFoto(env, id, c.foto));
  return { ok: true };
}
async function verFotoOrcamento(env, id) {
  const r = await env.DB.prepare('SELECT imagem FROM orcamento_fotos WHERE orcamento_id = ?').bind(id).first();
  if (!r) throw new Erro(404, 'Este orçamento não tem foto.');
  return r;
}
async function mudarOrcamento(env, id, c) {
  if (c.descricao !== undefined) return editarOrcamento(env, id, c);
  const r = await env.DB.prepare('UPDATE orcamentos SET status = ? WHERE id = ?').bind(escolha(c.status, ['aberto', 'aprovado', 'recusado'], 'situação'), id).run();
  if (!r.meta.changes) throw new Erro(404, 'Orçamento não encontrado.');
  return { ok: true };
}
async function editarOrcamento(env, id, c) {
  const o = camposOrcamento(c);
  if (!await env.DB.prepare('SELECT 1 AS n FROM orcamentos WHERE id = ?').bind(id).first()) throw new Erro(404, 'Este orçamento foi excluído.');
  // a peça da solicitação acompanha, enquanto ela não virou pedido
  const { results } = await env.DB.prepare("SELECT i.* FROM solicitacao_itens i JOIN solicitacoes s ON s.id = i.solicitacao_id WHERE i.orcamento_id = ? AND s.status IN ('nova', 'respondida')").bind(id).all();
  const cmds = [env.DB.prepare(`UPDATE orcamentos SET ${Object.keys(o).map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...Object.values(o), id)];
  if (results.length) cmds.push(gravarPecas(env, results.map((i) => { const { fora } = i; return Object.assign(levarOrcamento(i, { ...o, id }), { fora }); })));
  if (c.foto !== undefined) cmds.push(...comandosFoto(env, id, c.foto));
  await env.DB.batch(cmds);
  return { ok: true, id };
}
async function excluirOrcamento(env, id) { // na solicitação, a peça fica com o custo e o preço que já tinha
  const [, r] = await env.DB.batch([
    env.DB.prepare('UPDATE solicitacao_itens SET orcamento_id = NULL WHERE orcamento_id = ?').bind(id),
    env.DB.prepare('DELETE FROM orcamentos WHERE id = ?').bind(id),
    env.DB.prepare('DELETE FROM orcamento_fotos WHERE orcamento_id = ?').bind(id),
  ]);
  if (!r.meta.changes) throw new Erro(404, 'Este orçamento já foi excluído.');
  return { ok: true };
}

// ---------- pedidos de teste ----------
// Apaga de vez um pedido já cancelado e desfaz qualquer efeito que ele tenha deixado no estoque.
async function apagarVenda(env, id) {
  const v = await env.DB.prepare('SELECT status FROM vendas WHERE id = ?').bind(id).first();
  if (!v) throw new Erro(404, 'Pedido não encontrado.');
  if (v.status !== 'cancelada') throw new Erro(409, 'Cancele o pedido antes de apagar.');
  try {
    await env.DB.batch([
      env.DB.prepare('UPDATE produtos SET estoque = estoque - (SELECT SUM(qtd) FROM movimentos WHERE venda_id = ? AND produto_id = produtos.id) WHERE id IN (SELECT produto_id FROM movimentos WHERE venda_id = ?)').bind(id, id),
      env.DB.prepare('DELETE FROM movimentos WHERE venda_id = ?').bind(id),
      env.DB.prepare('DELETE FROM venda_itens WHERE venda_id = ?').bind(id),
      env.DB.prepare("UPDATE solicitacoes SET status = 'encerrada', motivo = 'O pedido era teste e foi apagado', venda_id = NULL WHERE venda_id = ?").bind(id),
      env.DB.prepare("UPDATE pedidos_loja SET status = 'recusado', motivo = 'Pedido de teste', venda_id = NULL WHERE venda_id = ?").bind(id),
      env.DB.prepare('DELETE FROM vendas WHERE id = ?').bind(id),
    ]);
  } catch (e) {
    if (falhou(e, 'CHECK')) throw new Erro(409, 'As peças que este pedido deixou no estoque já foram usadas. Não dá para apagar.');
    throw e;
  }
  return { ok: true };
}
async function apagarSolicitacao(env, id) {
  const s = await env.DB.prepare('SELECT status FROM solicitacoes WHERE id = ?').bind(id).first();
  if (!s) throw new Erro(404, 'Solicitação não encontrada.');
  if (s.status !== 'encerrada') throw new Erro(409, 'Encerre a solicitação antes de apagar.');
  await env.DB.batch([
    env.DB.prepare('DELETE FROM solicitacao_fotos WHERE item_id IN (SELECT id FROM solicitacao_itens WHERE solicitacao_id = ?)').bind(id),
    env.DB.prepare('DELETE FROM solicitacao_itens WHERE solicitacao_id = ?').bind(id),
    env.DB.prepare('DELETE FROM solicitacoes WHERE id = ?').bind(id),
  ]);
  return { ok: true };
}
// ---------- vitrine: parte pública (sem login) ----------
// Só sai daqui o que o cliente pode ver: nada de custo, quantidade em estoque ou dados de outras pessoas.
const NA_LOJA = "p.loja = 1 AND p.venda_cent > 0 AND (p.data_fim IS NULL OR p.data_fim > date('now', '-3 hours'))";
const MAX_ENVIOS_LOJA = 10; // pedidos por IP, por hora
const MAX_NOVOS_LOJA = 300; // pedidos esperando confirmação, para ninguém lotar o banco
let vitrineGuardada = null; // evita reler o banco a cada visita
async function vitrine(env) {
  if (vitrineGuardada && Date.now() - vitrineGuardada.em < 20000) return vitrineGuardada.dados;
  const [p, c] = await env.DB.batch([
    env.DB.prepare(`SELECT p.id, p.codigo, p.nome, p.venda_cent, p.altura, p.largura, p.espessura, p.categoria_id, p.imagem_em, p.personalizado, (p.estoque > 0 AND p.personalizado = 0) AS pronta,
      EXISTS (SELECT 1 FROM midias x WHERE x.produto_id = p.id AND x.tipo = 'video' AND x.pronta = 1) AS video FROM produtos p WHERE ${NA_LOJA} ORDER BY p.nome COLLATE NOCASE`),
    env.DB.prepare(`SELECT id, nome FROM categorias WHERE id IN (SELECT categoria_id FROM produtos p WHERE ${NA_LOJA}) ORDER BY nome COLLATE NOCASE`),
  ]);
  const dados = { produtos: p.results, categorias: c.results };
  vitrineGuardada = { em: Date.now(), dados };
  return dados;
}
async function fotoLoja(env, id, inteira) {
  const r = await env.DB.prepare(`SELECT ${inteira ? 'i.imagem' : 'COALESCE(i.capa, i.imagem)'} AS f FROM imagens i JOIN produtos p ON p.id = i.produto_id WHERE p.id = ? AND ${NA_LOJA}`).bind(id).first();
  if (!r) throw new Erro(404, 'Foto não encontrada.');
  return imagemHTTP(r.f, 2592000);
}
async function midiasLoja(env, id) {
  return { midias: (await env.DB.prepare(`SELECT m.id, m.tipo, m.mime, m.tamanho, m.partes FROM midias m JOIN produtos p ON p.id = m.produto_id WHERE p.id = ? AND m.pronta = 1 AND ${NA_LOJA} ORDER BY m.tipo DESC, m.id`).bind(id).all()).results };
}
async function miniLoja(env, id) {
  const r = await env.DB.prepare(`SELECT m.mini FROM midias m JOIN produtos p ON p.id = m.produto_id WHERE m.id = ? AND m.pronta = 1 AND ${NA_LOJA}`).bind(id).first();
  if (!r) throw new Erro(404, 'Foto não encontrada.');
  return imagemHTTP(r.mini, 2592000);
}
async function fotoExtraLoja(env, id) {
  const { results } = await env.DB.prepare(`SELECT x.dados FROM midia_partes x JOIN midias m ON m.id = x.midia_id JOIN produtos p ON p.id = m.produto_id WHERE m.id = ? AND m.tipo = 'foto' AND m.pronta = 1 AND ${NA_LOJA} ORDER BY x.n`).bind(id).all();
  if (!results.length) throw new Erro(404, 'Foto não encontrada.');
  return imagemHTTP('data:image/jpeg;base64,' + results.map((x) => x.dados).join(''), 2592000); // cada parte é múltipla de 3 bytes: juntar o texto funciona
}
async function parteLoja(env, id, n) {
  const r = await env.DB.prepare(`SELECT x.dados FROM midia_partes x JOIN midias m ON m.id = x.midia_id JOIN produtos p ON p.id = m.produto_id WHERE m.id = ? AND x.n = ? AND m.pronta = 1 AND ${NA_LOJA}`).bind(id, n).first();
  if (!r) throw new Erro(404, 'Vídeo não encontrado.');
  return r;
}
async function criarPedidoLoja(req, env, c) {
  const chave = texto(c.chave, 'chave', 64);
  const ja = () => env.DB.prepare('SELECT id, codigo FROM pedidos_loja WHERE chave = ?').bind(chave).first();
  const antes = await ja();
  if (antes) return antes; // reenvio por queda de internet
  const ip = req.headers.get('CF-Connecting-IP') || 'local', corte = Date.now() - 36e5;
  const [n, t] = await env.DB.batch([
    env.DB.prepare('SELECT COUNT(*) AS n FROM envios_loja WHERE ip = ? AND quando > ?').bind(ip, corte),
    env.DB.prepare("SELECT COUNT(*) AS n FROM pedidos_loja WHERE status = 'novo'"),
  ]);
  if (n.results[0].n >= MAX_ENVIOS_LOJA || t.results[0].n >= MAX_NOVOS_LOJA) throw new Erro(429, 'Recebemos muitos pedidos agora. Chame a gente no WhatsApp.');
  const nome = texto(c.nome, 'seu nome', 80);
  let zap = String(c.whatsapp ?? '').replace(/\D/g, '');
  if (/^55\d{10,11}$/.test(zap)) zap = zap.slice(2);
  if (!/^[1-9][1-9]\d{8,9}$/.test(zap)) throw new Erro(400, 'Informe o WhatsApp com DDD, por exemplo (37) 99999-9999.');
  const vendedor = VENDEDORES.find((v) => v.toLowerCase() === String(c.vendedor ?? '').toLowerCase()) || null;
  if (!Array.isArray(c.itens) || !c.itens.length || c.itens.length > 40) throw new Erro(400, 'Escolha pelo menos um produto.');
  const pedidos = new Map();
  for (const i of c.itens) pedidos.set(inteiro(i?.id, 'Produto', 1), { qtd: inteiro(i.qtd, 'Quantidade', 1, 500), detalhe: texto(i.detalhe, 'Detalhe', 300, false) });
  const ids = [...pedidos.keys()];
  const { results } = await env.DB.prepare(`SELECT p.id, p.codigo, p.nome, p.venda_cent FROM produtos p WHERE ${NA_LOJA} AND p.id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
  if (results.length !== ids.length) throw new Erro(409, 'Um dos produtos saiu da vitrine. Confira o pedido e envie de novo.');
  const itens = results.map((p) => ({ ...p, ...pedidos.get(p.id) })), total = itens.reduce((a, i) => a + i.venda_cent * i.qtd, 0);
  if (total !== c.total_cent) throw new Erro(409, 'O preço de um produto mudou. Confira o pedido e envie de novo.');
  try {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM envios_loja WHERE quando <= ?').bind(corte),
      env.DB.prepare('INSERT INTO envios_loja (ip, quando) VALUES (?, ?)').bind(ip, Date.now()),
      env.DB.prepare('INSERT INTO pedidos_loja (chave, codigo, nome, whatsapp, observacao, vendedor, itens, total_cent, criado_em) VALUES (?,?,?,?,?,?,?,?,?)')
        .bind(chave, hex(crypto.getRandomValues(new Uint8Array(12))), nome, zap, texto(c.observacao, 'Observação', 600, false), vendedor, JSON.stringify(itens), total, agora()),
    ]);
  } catch (e) { if (!falhou(e, 'UNIQUE')) throw e; return ja(); }
  await notificar(env, 'gestao', { titulo: 'Pedido novo na vitrine', texto: `${nome}: ${dinheiro(total)}. Toque para confirmar.`, tela: 'vendas', marca: `loja-${chave}` });
  return ja();
}
// acompanhamento: quem tem o código vê só este pedido, sem telefone
async function verPedidoLoja(env, codigo) {
  const r = await env.DB.prepare(`SELECT l.id, l.nome, l.itens, l.total_cent, l.status, l.motivo, l.criado_em, v.status AS venda, v.etapa, v.entrega_prevista, v.total_cent AS total_venda
    FROM pedidos_loja l LEFT JOIN vendas v ON v.id = l.venda_id WHERE l.codigo = ?`).bind(codigo).first();
  if (!r) throw new Erro(404, 'Pedido não encontrado.');
  const situacao = r.status === 'novo' ? 'recebido' : r.status === 'recusado' ? 'recusado' : r.venda !== 'ok' ? 'cancelado' : r.etapa || 'confirmado';
  return { numero: r.id, nome: r.nome.split(/\s+/)[0], criado_em: r.criado_em, situacao, motivo: r.status === 'recusado' ? r.motivo : null, entrega_prevista: situacao === 'entregue' ? null : r.entrega_prevista, total_cent: r.total_venda ?? r.total_cent,
    itens: JSON.parse(r.itens).map((i) => ({ nome: i.nome, qtd: i.qtd, venda_cent: i.venda_cent, detalhe: i.detalhe })) };
}
async function rotaLoja(req, env, rota, corpo) {
  let m;
  if (rota === 'GET /loja') return vitrine(env);
  if ((m = /^GET \/loja\/produtos\/(\d+)\/(capa|foto)$/.exec(rota))) return fotoLoja(env, +m[1], m[2] === 'foto');
  if ((m = /^GET \/loja\/produtos\/(\d+)\/midias$/.exec(rota))) return midiasLoja(env, +m[1]);
  if ((m = /^GET \/loja\/midias\/(\d+)\/mini$/.exec(rota))) return miniLoja(env, +m[1]);
  if ((m = /^GET \/loja\/midias\/(\d+)\/foto$/.exec(rota))) return fotoExtraLoja(env, +m[1]);
  if ((m = /^GET \/loja\/midias\/(\d+)\/partes\/(\d+)$/.exec(rota))) return parteLoja(env, +m[1], +m[2]);
  if ((m = /^GET \/loja\/pedidos\/([0-9a-f]{24})$/.exec(rota))) return verPedidoLoja(env, m[1]);
  if (rota === 'POST /loja/pedidos') return criarPedidoLoja(req, env, corpo);
  throw new Erro(404, 'Endereço não encontrado.');
}

// ---------- vitrine: parte da gestão ----------
const contarLoja = (env) => env.DB.prepare("SELECT COUNT(*) AS n FROM pedidos_loja WHERE status = 'novo'");
async function listarPedidosLoja(env) { // os que esperam confirmação e os últimos 50
  const { results } = await env.DB.prepare("SELECT * FROM pedidos_loja WHERE status = 'novo' OR id > (SELECT COALESCE(MAX(id), 0) - 50 FROM pedidos_loja) ORDER BY id DESC").all();
  return { pedidos: results.map(({ chave, itens, ...p }) => ({ ...p, itens: JSON.parse(itens) })) };
}
async function confirmarPedidoLoja(env, c) {
  if (env.corte.ligado) throw new Erro(409, 'Este pedido é de um cliente de verdade. Encerre o modo de teste para confirmar.');
  const id = inteiro(c.loja_id, 'Pedido da vitrine', 1), chave = `loja-${id}`; // a chave fixa impede confirmar duas vezes
  const p = await env.DB.prepare('SELECT status FROM pedidos_loja WHERE id = ?').bind(id).first();
  if (!p) throw new Erro(404, 'Pedido da vitrine não encontrado.');
  if (p.status === 'recusado') throw new Erro(409, 'Este pedido da vitrine já foi recusado.');
  return criarVenda(env, { ...c, chave }, true, null, [env.DB.prepare("UPDATE pedidos_loja SET status = 'confirmado', venda_id = (SELECT id FROM vendas WHERE chave = ?) WHERE id = ?").bind(chave, id)]);
}
async function recusarPedidoLoja(env, id, c) {
  const r = await env.DB.prepare("UPDATE pedidos_loja SET status = 'recusado', motivo = ? WHERE id = ? AND status = 'novo'").bind(texto(c.motivo, 'motivo', 200), id).run();
  if (!r.meta.changes) throw new Erro(409, 'Este pedido já foi confirmado ou recusado.');
  return { ok: true };
}
async function apagarPedidoLoja(env, id) {
  const r = await env.DB.prepare("DELETE FROM pedidos_loja WHERE id = ? AND status = 'recusado'").bind(id).run();
  if (!r.meta.changes) throw new Erro(409, 'Recuse o pedido antes de apagar.');
  return { ok: true };
}
async function guardarCapa(env, id, c) {
  await env.DB.prepare('UPDATE imagens SET capa = ? WHERE produto_id = ?').bind(foto(c.capa, 120000), id).run();
  return { ok: true };
}

/* Modo de teste: enquanto ligado, só se mexe no que foi criado nele (id maior que o corte).
   Ao encerrar, tudo isso é apagado e o estoque volta ao que era. */
async function lerCorte(env) {
  const m = await env.DB.prepare('SELECT * FROM modo_teste WHERE id = 1').first();
  return m ? { ligado: true, desde: m.desde, mov: Number(m.mov), venda: Number(m.venda), sol: Number(m.sol), orc: Number(m.orc) } : { ligado: false, mov: 0, venda: 0, sol: 0, orc: 0 };
}
async function ligarTeste(env) {
  const max = (t) => `(SELECT COALESCE(MAX(id), 0) FROM ${t})`;
  await env.DB.prepare(`INSERT INTO modo_teste (id, desde, mov, venda, sol, orc) SELECT 1, ?, ${max('movimentos')}, ${max('vendas')}, ${max('solicitacoes')}, ${max('orcamentos')} WHERE NOT EXISTS (SELECT 1 FROM modo_teste)`).bind(agora()).run();
  return { ok: true };
}
async function resumoTeste(env) {
  const c = env.corte, n = async (t, k) => (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE id > ?`).bind(k).first()).n;
  if (!c.ligado) return { ligado: false };
  const { results } = await env.DB.prepare('SELECT id, cliente, vendedor, total_cent FROM vendas WHERE id > ? ORDER BY id').bind(c.venda).all();
  return { ligado: true, desde: c.desde, vendas: results, movimentos: await n('movimentos', c.mov), solicitacoes: await n('solicitacoes', c.sol), orcamentos: await n('orcamentos', c.orc) };
}
async function encerrarTeste(env) {
  const c = (k) => `(SELECT ${k} FROM modo_teste WHERE id = 1)`; // sem a linha dá NULL, e nada é apagado
  const novas = `SELECT id FROM solicitacao_itens WHERE solicitacao_id > ${c('sol')}`;
  await env.DB.batch([
    `UPDATE produtos SET estoque = estoque - (SELECT SUM(qtd) FROM movimentos WHERE produto_id = produtos.id AND id > ${c('mov')}) WHERE id IN (SELECT produto_id FROM movimentos WHERE id > ${c('mov')})`,
    `DELETE FROM movimentos WHERE id > ${c('mov')}`,
    `DELETE FROM venda_itens WHERE venda_id > ${c('venda')}`,
    `DELETE FROM vendas WHERE id > ${c('venda')}`,
    `DELETE FROM solicitacao_fotos WHERE item_id IN (${novas})`,
    `DELETE FROM solicitacao_itens WHERE solicitacao_id > ${c('sol')}`,
    `DELETE FROM solicitacoes WHERE id > ${c('sol')}`,
    `DELETE FROM orcamentos WHERE id > ${c('orc')}`,
    `DELETE FROM orcamento_fotos WHERE orcamento_id > ${c('orc')}`,
    'DELETE FROM modo_teste',
  ].map((s) => env.DB.prepare(s)));
  return { ok: true };
}
function conferirModo(req, rota, corte) {
  if (req.method === 'GET' || rota.startsWith('POST /teste/')) return;
  // a tela precisa saber em que modo está, para ninguém perder uma venda de verdade
  if ((req.headers.get('X-Modo') === 'teste') !== corte.ligado) {
    throw new Erro(409, corte.ligado ? 'O modo de teste foi ligado. Confira o aviso no alto da tela antes de continuar.' : 'O modo de teste foi encerrado. A partir de agora, o que você gravar vale. Confira e tente de novo.');
  }
  if (!corte.ligado) return;
  const m = /^\w+ \/(vendas|solicitacoes|orcamentos)\/(\d+)/.exec(rota);
  if (/^\w+ \/(produtos|config|categorias|midias|pedidos-loja)/.test(rota)) throw new Erro(409, 'Encerre o modo de teste para mexer no cadastro de produtos, nas categorias, na vitrine ou nos parâmetros.');
  if (m && +m[2] <= corte[{ vendas: 'venda', solicitacoes: 'sol', orcamentos: 'orc' }[m[1]]]) throw new Erro(409, 'Este registro é de verdade. Encerre o modo de teste para mexer nele.');
}

// ---------- rotas ----------
let tabelasProntas = false;
async function rotear(req, ambiente, ctx) {
  let env = { DB: ambiente.DB, APP_SENHA: ambiente.APP_SENHA, ctx };
  const url = new URL(req.url);
  const rota = req.method + ' ' + url.pathname.replace(/\/+$/, '');
  if (rota === 'GET ') return { servico: 'Coisas 3D Gestão', ok: true };
  if (!env.DB) throw new Erro(500, 'Falta ligar o banco D1 ao Worker com o nome DB.');
  if (!tabelasProntas) {
    await prepararBanco(env);
    tabelasProntas = true;
  }
  let corpo = {};
  if (req.method !== 'GET') {
    try { corpo = await req.json(); } catch { corpo = null; }
    if (!corpo || typeof corpo !== 'object') throw new Erro(400, 'Dados inválidos.');
  }
  if (rota === 'POST /entrar') return entrar(req, env, corpo);
  if (/^\w+ \/loja(\/|$)/.test(rota)) return rotaLoja(req, env, rota, corpo);
  const quem = await exigirLogin(req, env);
  env = { DB: env.DB, APP_SENHA: env.APP_SENHA, ctx, corte: await lerCorte(env) };
  conferirModo(req, rota, env.corte);
  if (req.method !== 'GET') vitrineGuardada = null;
  let m;
  if (rota === 'GET /minis') return listarMinis(env);
  if ((m = /^GET \/produtos\/(\d+)\/imagem$/.exec(rota))) return verImagem(env, +m[1]);
  if ((m = /^GET \/produtos\/(\d+)\/midias$/.exec(rota))) return listarMidias(env, +m[1]);
  if ((m = /^GET \/midias\/(\d+)\/partes\/(\d+)$/.exec(rota))) return lerParte(env, +m[1], +m[2]);
  const dono = quem.gestor ? null : quem.vendedor; // o acesso por link só alcança o que é dele
  const eu = dono || 'gestao';
  if (rota === 'GET /push') return { chave: (await chavePush(env)).publica };
  if (rota === 'POST /push') return ligarPush(env, eu, corpo);
  if (rota === 'POST /push/sair') return desligarPush(env, eu, corpo);
  if (rota === 'POST /push/teste') return testarPush(env, eu, corpo);
  if (rota === 'GET /avisos') return { avisos: (await contarAvisos(env, dono).first()).n, ...(dono ? {} : { loja: (await contarLoja(env).first()).n }) };
  if (rota === 'GET /solicitacoes') return { solicitacoes: await listarSolicitacoes(env, dono) };
  if (rota === 'POST /solicitacoes') return criarSolicitacao(env, dono ? { ...corpo, vendedor: dono } : corpo, !!dono);
  if ((m = /^GET \/solicitacoes\/(\d+)$/.exec(rota))) return umaSolicitacao(env, +m[1], dono);
  if (dono && (m = /^PUT \/solicitacoes\/(\d+)$/.exec(rota))) return alterarSolicitacao(env, +m[1], corpo, dono);
  if ((m = /^POST \/solicitacoes\/(\d+)\/converter$/.exec(rota))) return converterSolicitacao(env, +m[1], corpo, quem);
  if ((m = /^POST \/solicitacoes\/(\d+)\/encerrar$/.exec(rota))) return encerrarSolicitacao(env, +m[1], corpo, dono);
  if ((m = /^GET \/fotos\/(\d+)$/.exec(rota))) return verFotoSolicitacao(env, +m[1], dono);
  if (!quem.gestor) {
    if (rota === 'GET /inicio') return inicioVendedor(env, quem.vendedor);
    if (rota === 'GET /vendas') return listarVendas(env, url.searchParams, quem.vendedor);
    if (rota === 'GET /producao') return listarProducao(env, quem.vendedor);
    if (rota === 'GET /receber') return listarReceber(env, quem.vendedor);
    if (rota === 'POST /vendas') return criarVenda(env, { ...corpo, vendedor: quem.vendedor, desconto_cent: 0 }, false);
    throw new Erro(403, 'Esta área é só para a gestão.');
  }
  if (rota === 'GET /teste') return resumoTeste(env);
  if (rota === 'POST /teste/ligar') return ligarTeste(env);
  if (rota === 'POST /teste/encerrar') return encerrarTeste(env);
  if ((m = /^POST \/vendas\/(\d+)\/apagar$/.exec(rota))) return apagarVenda(env, +m[1]);
  if ((m = /^POST \/solicitacoes\/(\d+)\/apagar$/.exec(rota))) return apagarSolicitacao(env, +m[1]);
  if (rota === 'GET /acessos') return listarAcessos(env);
  if (rota === 'POST /acessos') return criarAcesso(env, corpo);
  if (rota === 'POST /acessos/cancelar') return cancelarAcesso(env, corpo);
  if (rota === 'GET /inicio') return inicio(env);
  if (rota === 'POST /categorias') return salvarCategoria(env, null, corpo);
  if ((m = /^PUT \/categorias\/(\d+)$/.exec(rota))) return salvarCategoria(env, +m[1], corpo);
  if ((m = /^POST \/categorias\/(\d+)\/excluir$/.exec(rota))) return excluirCategoria(env, +m[1]);
  if (rota === 'POST /produtos') return criarProduto(env, corpo);
  if ((m = /^PUT \/produtos\/(\d+)$/.exec(rota))) return editarProduto(env, +m[1], corpo);
  if ((m = /^PUT \/produtos\/(\d+)\/data-fim$/.exec(rota))) return mudarDataFim(env, +m[1], corpo);
  if ((m = /^POST \/produtos\/(\d+)\/excluir$/.exec(rota))) return excluirProduto(env, +m[1]);
  if ((m = /^POST \/produtos\/(\d+)\/midias$/.exec(rota))) return criarMidia(env, +m[1], corpo);
  if ((m = /^PUT \/midias\/(\d+)\/partes\/(\d+)$/.exec(rota))) return gravarParte(env, +m[1], +m[2], corpo);
  if ((m = /^POST \/midias\/(\d+)\/concluir$/.exec(rota))) return concluirMidia(env, +m[1]);
  if ((m = /^POST \/midias\/(\d+)\/excluir$/.exec(rota))) return excluirMidia(env, +m[1]);
  if (rota === 'POST /movimentos') return movimentar(env, corpo);
  if (rota === 'GET /movimentos') return listarMovimentos(env, url.searchParams);
  if (rota === 'POST /vendas') return corpo.loja_id === undefined ? criarVenda(env, corpo, true) : confirmarPedidoLoja(env, corpo);
  if (rota === 'GET /pedidos-loja') return listarPedidosLoja(env);
  if ((m = /^POST \/pedidos-loja\/(\d+)\/recusar$/.exec(rota))) return recusarPedidoLoja(env, +m[1], corpo);
  if ((m = /^POST \/pedidos-loja\/(\d+)\/apagar$/.exec(rota))) return apagarPedidoLoja(env, +m[1]);
  if ((m = /^PUT \/produtos\/(\d+)\/capa$/.exec(rota))) return guardarCapa(env, +m[1], corpo);
  if (rota === 'GET /vendas') return listarVendas(env, url.searchParams);
  if (rota === 'GET /producao') return listarProducao(env);
  if (rota === 'GET /receber') return listarReceber(env);
  if ((m = /^PUT \/vendas\/(\d+)$/.exec(rota))) return corrigirVenda(env, +m[1], corpo);
  if ((m = /^PUT \/vendas\/(\d+)\/recebimento$/.exec(rota))) return mudarRecebimento(env, +m[1], corpo);
  if ((m = /^PUT \/vendas\/(\d+)\/producao$/.exec(rota))) return mudarProducao(env, +m[1], corpo);
  if ((m = /^POST \/vendas\/(\d+)\/cancelar$/.exec(rota))) return cancelarVenda(env, +m[1], corpo);
  if ((m = /^PUT \/solicitacoes\/(\d+)\/resposta$/.exec(rota))) return responderSolicitacao(env, +m[1], corpo);
  if ((m = /^PUT \/solicitacoes\/(\d+)\/pecas$/.exec(rota))) return mudarPecas(env, +m[1], corpo);
  if (rota === 'PUT /config') return salvarConfig(env, corpo);
  if (rota === 'GET /orcamentos') return listarOrcamentos(env);
  if ((m = /^GET \/orcamentos\/(\d+)\/foto$/.exec(rota))) return verFotoOrcamento(env, +m[1]);
  if ((m = /^PUT \/orcamentos\/(\d+)\/foto$/.exec(rota))) return trocarFotoOrcamento(env, +m[1], corpo);
  if (rota === 'POST /orcamentos') return criarOrcamento(env, corpo);
  if ((m = /^PUT \/orcamentos\/(\d+)$/.exec(rota))) return mudarOrcamento(env, +m[1], corpo);
  if ((m = /^POST \/orcamentos\/(\d+)\/converter$/.exec(rota))) return converterOrcamento(env, +m[1], corpo);
  if ((m = /^POST \/orcamentos\/(\d+)\/excluir$/.exec(rota))) return excluirOrcamento(env, +m[1]);
  throw new Erro(404, 'Endereço não encontrado.');
}

export default {
  async fetch(req, env, ctx) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CABECALHOS });
    try {
      const d = await rotear(req, env, ctx), r = d instanceof Response ? d : json(d);
      // o conteúdo de uma parte nunca muda: o aparelho guarda e não gasta internet de novo
      if (req.method === 'GET' && /\/partes\/\d+$/.test(new URL(req.url).pathname)) r.headers.set('Cache-Control', 'private, max-age=2592000, immutable');
      return r;
    } catch (e) {
      if (e instanceof Erro) return json({ erro: e.message }, e.status);
      console.error(e);
      return json({ erro: 'Erro inesperado no servidor. Tente de novo.' }, 500);
    }
  },
};
