/*
 * Duna: envia os lembretes (Web Push).
 *
 * O agendador do banco (pg_cron) chama esta função nos minutos em que há
 * lembrete na hora, com a senha dele no cabeçalho `x-duna-token`. A função:
 * 1. pede ao banco os lembretes da vez e as chaves VAPID;
 * 2. na primeira vez, cria as chaves VAPID e guarda no banco;
 * 3. criptografa a mensagem para cada aparelho (RFC 8291) e entrega ao serviço
 *    de push do navegador, assinada com VAPID (RFC 8292);
 * 4. apaga as inscrições que o serviço disse que não existem mais.
 *
 * É um arquivo só e sem dependências, para colar no editor do painel do
 * Supabase. A chave do projeto abaixo é a PÚBLICA (a mesma do site); o acesso
 * aos dados depende da senha do agendador, que nunca sai do banco.
 */

const SUPABASE_URL = 'https://hccbndvaesmoygqzzqfc.supabase.co';
const PUBLISHABLE_KEY = 'sb_publishable_Dv0auH95Vl4P5n5EhT9CcA_n_e5yTit';
/** Contato que os serviços de push exigem no VAPID. */
const VAPID_SUBJECT = 'https://meuduna.com';
/** Quantos envios ao mesmo tempo. */
const CONCURRENCY = 16;
/** Tempo máximo de cada entrega (um serviço travado não segura os outros). */
const SEND_TIMEOUT_MS = 10_000;
/** Depois disso, não começa entregas novas (a função tem limite de tempo no Supabase). */
const DEADLINE_MS = 100_000;

/**
 * Serviços de notificação dos navegadores (Chrome, Edge, Firefox, Safari e os
 * baseados neles). Endereço fora desta lista não recebe nada: a função só fala
 * com eles (a mesma lista vale no banco, ao registrar um aparelho).
 */
const PUSH_HOST =
  /^(fcm\.googleapis\.com|android\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;

export function knownPushService(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && url.port === '' && url.username === '' && url.password === '' && PUSH_HOST.test(url.hostname);
  } catch {
    return false;
  }
}

const encoder = new TextEncoder();

// ---------------------------------------------------------------------------
// Bytes e base64url
// ---------------------------------------------------------------------------

export function b64urlEncode(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64urlDecode(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Cópia num ArrayBuffer próprio (é o que a Web Crypto aceita em qualquer versão). */
function buf(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', buf(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, buf(data)));
}

// ---------------------------------------------------------------------------
// Criptografia da mensagem (RFC 8291, aes128gcm)
// ---------------------------------------------------------------------------

export interface EncryptOptions {
  /** Par de chaves ECDH do servidor (aleatório se não vier; só os testes passam). */
  serverKeys?: CryptoKeyPair;
  /** Sal de 16 bytes (aleatório se não vier). */
  salt?: Uint8Array;
}

export async function encryptPayload(
  payload: Uint8Array,
  p256dh: string,
  authSecret: string,
  options: EncryptOptions = {},
): Promise<Uint8Array> {
  const uaPublic = b64urlDecode(p256dh);
  const auth = b64urlDecode(authSecret);
  const serverKeys =
    options.serverKeys ?? (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']));
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', serverKeys.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', buf(uaPublic), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, serverKeys.privateKey, 256));

  const prkKey = await hmac(auth, ecdhSecret);
  const keyInfo = concat(encoder.encode('WebPush: info\0'), uaPublic, asPublic);
  const ikm = await hmac(prkKey, concat(keyInfo, new Uint8Array([1])));
  const salt = options.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(encoder.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(encoder.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);

  const key = await crypto.subtle.importKey('raw', buf(cek), 'AES-GCM', false, ['encrypt']);
  // Um registro só, terminado pelo delimitador 0x02.
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: buf(nonce) }, key, buf(concat(payload, new Uint8Array([2])))),
  );

  const header = new Uint8Array(16 + 4 + 1 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concat(header, ciphertext);
}

// ---------------------------------------------------------------------------
// VAPID (RFC 8292)
// ---------------------------------------------------------------------------

export interface VapidKeys {
  /** Ponto público P-256 não comprimido (65 bytes), em base64url. */
  publica: string;
  /** Escalar privado (32 bytes), em base64url. */
  privada: string;
}

export async function generateVapidKeys(): Promise<VapidKeys> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  return { publica: b64urlEncode(raw), privada: jwk.d as string };
}

function vapidPrivateJwk(keys: VapidKeys): JsonWebKey {
  const pub = b64urlDecode(keys.publica);
  return {
    kty: 'EC',
    crv: 'P-256',
    x: b64urlEncode(pub.slice(1, 33)),
    y: b64urlEncode(pub.slice(33, 65)),
    d: keys.privada,
    ext: true,
  };
}

/** Cabeçalho Authorization para um serviço de push (origem do endpoint). */
export async function vapidAuthorization(endpoint: string, keys: VapidKeys, now = Date.now()): Promise<string> {
  const header = b64urlEncode(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64urlEncode(
    encoder.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: VAPID_SUBJECT })),
  );
  const key = await crypto.subtle.importKey('jwk', vapidPrivateJwk(keys), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const signature = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, buf(encoder.encode(`${header}.${claims}`))),
  );
  return `vapid t=${header}.${claims}.${b64urlEncode(signature)}, k=${keys.publica}`;
}

// ---------------------------------------------------------------------------
// Envio
// ---------------------------------------------------------------------------

export interface Inscricao {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface Envio {
  chave: string;
  titulo: string;
  corpo: string;
  url: string;
  validade: number;
  inscricoes: Inscricao[];
}

interface Lote {
  vapid: VapidKeys | null;
  envios: Envio[];
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface Deps {
  fetch: FetchLike;
  now: () => number;
  log: (...args: unknown[]) => void;
  /** Só nos testes (padrão: SEND_TIMEOUT_MS e DEADLINE_MS). */
  sendTimeoutMs?: number;
  deadlineMs?: number;
}

class RpcError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}

async function pool<T>(items: T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) await work(items[next++]);
  });
  await Promise.all(workers);
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'GET') return json({ ok: true, mensagem: 'A função de lembretes do Duna está no ar.' });
  if (req.method !== 'POST') return json({ erro: 'Método não permitido.' }, 405);
  const token = req.headers.get('x-duna-token');
  if (!token) return json({ erro: 'Falta a senha do agendador.' }, 401);

  const rpc = async <T>(fn: string, args: Record<string, unknown>): Promise<T> => {
    const res = await deps.fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: PUBLISHABLE_KEY, Authorization: `Bearer ${PUBLISHABLE_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
    if (!res.ok) throw new RpcError(`${fn}: ${res.status} ${await res.text()}`, res.status);
    return (await res.json()) as T;
  };

  try {
    let lote = await rpc<Lote>('lembretes_para_enviar', { p_token: token });
    if (!lote.vapid) {
      const created = await generateVapidKeys();
      await rpc<VapidKeys>('lembretes_salvar_vapid', { p_token: token, p_publica: created.publica, p_privada: created.privada });
      deps.log('Chaves VAPID criadas.');
      // Busca de novo: se outra chamada criou as chaves antes, valem as dela.
      lote = await rpc<Lote>('lembretes_para_enviar', { p_token: token });
      if (!lote.vapid) throw new Error('As chaves VAPID não foram salvas.');
    }
    const vapid = lote.vapid as VapidKeys;

    const jwtCache = new Map<string, Promise<string>>();
    const authorization = (endpoint: string) => {
      const origin = new URL(endpoint).origin;
      let value = jwtCache.get(origin);
      if (!value) {
        value = vapidAuthorization(endpoint, vapid, deps.now());
        jwtCache.set(origin, value);
      }
      return value;
    };

    const all = lote.envios.flatMap((envio) => envio.inscricoes.map((inscricao) => ({ envio, inscricao })));
    const jobs = all.filter(({ inscricao }) => knownPushService(inscricao.endpoint));
    const ignored = all.length - jobs.length;
    if (ignored) deps.log(`${ignored} inscrição(ões) com serviço de notificação desconhecido foram ignoradas.`);
    const gone: string[] = [];
    let sent = 0;
    let failed = 0;
    const started = deps.now();
    const deadline = deps.deadlineMs ?? DEADLINE_MS;
    const timeout = deps.sendTimeoutMs ?? SEND_TIMEOUT_MS;

    await pool(jobs, CONCURRENCY, async ({ envio, inscricao }) => {
      const host = new URL(inscricao.endpoint).host;
      if (deps.now() - started > deadline) {
        failed++;
        return;
      }
      try {
        const payload = encoder.encode(JSON.stringify({ title: envio.titulo, body: envio.corpo, url: envio.url, tag: envio.chave }));
        const body = await encryptPayload(payload, inscricao.p256dh, inscricao.auth);
        const res = await deps.fetch(inscricao.endpoint, {
          method: 'POST',
          headers: {
            Authorization: await authorization(inscricao.endpoint),
            'Content-Encoding': 'aes128gcm',
            'Content-Type': 'application/octet-stream',
            TTL: String(envio.validade),
            Urgency: 'high',
          },
          body: buf(body),
          redirect: 'manual',
          signal: AbortSignal.timeout(timeout),
        });
        if (res.status === 404 || res.status === 410) gone.push(inscricao.endpoint);
        else if (res.ok) sent++;
        else {
          failed++;
          deps.log(`Falha ${res.status} em ${host}: ${(await res.text()).slice(0, 200)}`);
        }
      } catch (e) {
        failed++;
        deps.log(`Erro ao enviar para ${host}: ${e instanceof Error ? e.message : String(e)}`);
      }
    });

    if (gone.length) await rpc<number>('lembretes_remover_inscricoes', { p_token: token, p_endpoints: gone });
    const summary = { lembretes: lote.envios.length, enviados: sent, falhas: failed, removidas: gone.length, ignoradas: ignored };
    if (all.length) deps.log('Lembretes:', JSON.stringify(summary));
    return json(summary);
  } catch (e) {
    const status = e instanceof RpcError && (e.status === 401 || e.status === 403) ? 401 : 500;
    deps.log(e instanceof Error ? e.message : String(e));
    return json({ erro: status === 401 ? 'Senha do agendador inválida.' : 'Erro ao enviar os lembretes.' }, status);
  }
}

// No Supabase (Deno), atende os pedidos. Nos testes (Node), só exporta as funções.
const deno = (globalThis as { Deno?: { serve: (handler: (req: Request) => Promise<Response>) => unknown } }).Deno;
if (deno) {
  deno.serve((req) => handle(req, { fetch: (input, init) => fetch(input, init), now: Date.now, log: console.log }));
}
