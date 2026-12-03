import { describe, expect, it } from 'vitest';
import { b64urlDecode, b64urlEncode, encryptPayload, generateVapidKeys, handle, vapidAuthorization, type Deps, type VapidKeys } from './index';

const enc = new TextEncoder();
const dec = new TextDecoder();

const buf = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

/** Chave P-256 a partir do ponto público e do escalar privado (base64url). */
async function importPair(publicB64: string, privateB64: string, alg: 'ECDH' | 'ECDSA'): Promise<CryptoKeyPair> {
  const pub = b64urlDecode(publicB64);
  const jwk = { kty: 'EC', crv: 'P-256', x: b64urlEncode(pub.slice(1, 33)), y: b64urlEncode(pub.slice(33, 65)), ext: true };
  const usages: KeyUsage[] = alg === 'ECDH' ? ['deriveBits'] : ['sign'];
  const privateKey = await crypto.subtle.importKey('jwk', { ...jwk, d: privateB64 }, { name: alg, namedCurve: 'P-256' }, true, usages);
  const publicKey = await crypto.subtle.importKey('jwk', jwk, { name: alg, namedCurve: 'P-256' }, true, alg === 'ECDH' ? [] : ['verify']);
  return { privateKey, publicKey };
}

async function hmac(key: Uint8Array, data: Uint8Array) {
  const k = await crypto.subtle.importKey('raw', buf(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, buf(data)));
}

const cat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

/** O lado do navegador: decifra a mensagem com a chave privada do aparelho. */
async function decrypt(body: Uint8Array, ua: CryptoKeyPair, authB64: string): Promise<string> {
  const salt = body.slice(0, 16);
  const rs = new DataView(body.buffer, body.byteOffset).getUint32(16);
  const idlen = body[20];
  const asPublic = body.slice(21, 21 + idlen);
  const ciphertext = body.slice(21 + idlen);
  expect(rs).toBe(4096);
  const uaPublic = new Uint8Array(await crypto.subtle.exportKey('raw', ua.publicKey));
  const asKey = await crypto.subtle.importKey('raw', buf(asPublic), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, ua.privateKey, 256));
  const prkKey = await hmac(b64urlDecode(authB64), secret);
  const ikm = await hmac(prkKey, cat(enc.encode('WebPush: info\0'), uaPublic, asPublic, new Uint8Array([1])));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const key = await crypto.subtle.importKey('raw', buf(cek), 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf(nonce) }, key, buf(ciphertext)));
  expect(plain[plain.length - 1]).toBe(2);
  return dec.decode(plain.slice(0, -1));
}

// RFC 8291, apêndice A.
const RFC = {
  plaintext: 'When I grow up, I want to be a watermelon',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  asPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  body:
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

describe('base64url', () => {
  it('ida e volta sem preenchimento', () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    const text = b64urlEncode(bytes);
    expect(text).not.toMatch(/[+/=]/);
    expect(b64urlDecode(text)).toEqual(bytes);
    expect(b64urlDecode('BTBZMqHH6r4Tts7J_aSIgg==')).toEqual(b64urlDecode('BTBZMqHH6r4Tts7J_aSIgg'));
  });
});

describe('criptografia da mensagem (RFC 8291)', () => {
  it('reproduz o exemplo da RFC byte a byte', async () => {
    const serverKeys = await importPair(RFC.asPublic, RFC.asPrivate, 'ECDH');
    const body = await encryptPayload(enc.encode(RFC.plaintext), RFC.uaPublic, RFC.auth, { serverKeys, salt: b64urlDecode(RFC.salt) });
    expect(b64urlEncode(body)).toBe(RFC.body);
  });

  it('o aparelho consegue decifrar uma mensagem com chaves aleatórias', async () => {
    const ua = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const uaPublic = b64urlEncode(new Uint8Array(await crypto.subtle.exportKey('raw', ua.publicKey)));
    const auth = b64urlEncode(crypto.getRandomValues(new Uint8Array(16)));
    const message = JSON.stringify({ title: 'Estudo em 10 min', body: '08:00 às 09:00 · vale 14 XP' });
    const body = await encryptPayload(enc.encode(message), uaPublic, auth);
    expect(await decrypt(body, ua, auth)).toBe(message);
  });
});

describe('VAPID', () => {
  it('cria chaves no formato que o banco aceita', async () => {
    const keys = await generateVapidKeys();
    expect(keys.publica).toMatch(/^[A-Za-z0-9_-]{87}$/);
    expect(keys.privada).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(b64urlDecode(keys.publica)[0]).toBe(4);
  });

  it('assina um JWT válido para a origem do serviço de push', async () => {
    const keys = await generateVapidKeys();
    const now = Date.UTC(2026, 11, 3, 12);
    const header = await vapidAuthorization('https://fcm.googleapis.com/fcm/send/abc?x=1', keys, now);
    const match = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(header);
    expect(match).not.toBeNull();
    const [, h, c, s, k] = match!;
    expect(k).toBe(keys.publica);
    expect(JSON.parse(dec.decode(b64urlDecode(h)))).toEqual({ typ: 'JWT', alg: 'ES256' });
    const claims = JSON.parse(dec.decode(b64urlDecode(c)));
    expect(claims.aud).toBe('https://fcm.googleapis.com');
    expect(claims.sub).toBe('https://meuduna.com');
    expect(claims.exp - now / 1000).toBeGreaterThan(3600);
    expect(claims.exp - now / 1000).toBeLessThanOrEqual(24 * 3600);
    const { publicKey } = await importPair(keys.publica, keys.privada, 'ECDSA');
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publicKey, buf(b64urlDecode(s)), buf(enc.encode(`${h}.${c}`)));
    expect(ok).toBe(true);
  });
});

describe('handle', () => {
  interface Call {
    url: string;
    init?: RequestInit;
  }

  async function setup(options: { vapid: boolean; statuses: Record<string, number>; hang?: string[] }) {
    const ua = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const p256dh = b64urlEncode(new Uint8Array(await crypto.subtle.exportKey('raw', ua.publicKey)));
    const auth = b64urlEncode(crypto.getRandomValues(new Uint8Array(16)));
    let stored: VapidKeys | null = options.vapid ? await generateVapidKeys() : null;
    const calls: Call[] = [];
    let claimed = false;
    const envios = [
      {
        chave: 'tarefa:s1:2026-12-03:480',
        titulo: 'Estudo em 10 min',
        corpo: '08:00 às 09:00',
        url: '#/',
        validade: 1200,
        inscricoes: Object.keys(options.statuses).map((endpoint) => ({ endpoint, p256dh, auth })),
      },
    ];
    const deps: Deps = {
      now: () => Date.UTC(2026, 11, 3, 10, 50),
      log: () => {},
      fetch: async (url, init) => {
        calls.push({ url, init });
        if (url.includes('/rest/v1/rpc/')) {
          const fn = url.split('/').pop();
          const args = JSON.parse(String(init?.body));
          if (args.p_token !== 'senha') return new Response('{"message":"Token inválido."}', { status: 403 });
          if (fn === 'lembretes_para_enviar') {
            if (!stored) return Response.json({ vapid: null, envios: [] });
            const out = { vapid: stored, envios: claimed ? [] : envios };
            claimed = true;
            return Response.json(out);
          }
          if (fn === 'lembretes_salvar_vapid') {
            stored = stored ?? { publica: args.p_publica, privada: args.p_privada };
            return Response.json(stored);
          }
          if (fn === 'lembretes_remover_inscricoes') return Response.json(args.p_endpoints.length);
        }
        if (options.hang?.includes(url)) {
          // Serviço travado: só responde quando o tempo acaba (como o fetch de verdade com signal).
          return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('tempo esgotado'))));
        }
        return new Response('', { status: options.statuses[url] ?? 500 });
      },
    };
    return { deps, calls, ua, auth, stored: () => stored };
  }

  const post = (token?: string) =>
    new Request('https://x.supabase.co/functions/v1/enviar-lembretes', {
      method: 'POST',
      headers: token ? { 'x-duna-token': token } : {},
      body: '{}',
    });

  it('responde a uma visita simples, para conferir que está no ar', async () => {
    const { deps } = await setup({ vapid: true, statuses: {} });
    const res = await handle(new Request('https://x/'), deps);
    expect(res.status).toBe(200);
    expect((await res.json()).mensagem).toMatch(/no ar/);
  });

  it('recusa pedido sem senha ou com senha errada', async () => {
    const { deps } = await setup({ vapid: true, statuses: {} });
    expect((await handle(post(), deps)).status).toBe(401);
    expect((await handle(post('errada'), deps)).status).toBe(401);
  });

  it('na primeira vez cria as chaves VAPID e já envia', async () => {
    const { deps, calls, stored } = await setup({ vapid: false, statuses: { 'https://fcm.googleapis.com/fcm/send/a': 201 } });
    const res = await handle(post('senha'), deps);
    expect(await res.json()).toEqual({ lembretes: 1, enviados: 1, falhas: 0, removidas: 0, ignoradas: 0 });
    expect(stored()).not.toBeNull();
    expect(calls.map((c) => c.url.split('/').pop())).toEqual(['lembretes_para_enviar', 'lembretes_salvar_vapid', 'lembretes_para_enviar', 'a']);
  });

  it('entrega cifrado, com VAPID, e apaga inscrições que não existem mais', async () => {
    const { deps, calls, ua, auth, stored } = await setup({
      vapid: true,
      statuses: {
        'https://fcm.googleapis.com/fcm/send/ok': 201,
        'https://updates.push.services.mozilla.com/velha': 410,
        'https://web.push.apple.com/fora': 500,
      },
    });
    const res = await handle(post('senha'), deps);
    expect(await res.json()).toEqual({ lembretes: 1, enviados: 1, falhas: 1, removidas: 1, ignoradas: 0 });

    const push = calls.find((c) => c.url === 'https://fcm.googleapis.com/fcm/send/ok')!;
    const headers = push.init!.headers as Record<string, string>;
    expect(headers['Content-Encoding']).toBe('aes128gcm');
    expect(headers.TTL).toBe('1200');
    expect(headers.Authorization).toMatch(new RegExp(`^vapid t=.+, k=${stored()!.publica}$`));
    const message = JSON.parse(await decrypt(new Uint8Array(push.init!.body as ArrayBuffer), ua, auth));
    expect(message).toEqual({ title: 'Estudo em 10 min', body: '08:00 às 09:00', url: '#/', tag: 'tarefa:s1:2026-12-03:480' });

    const removal = calls.find((c) => c.url.endsWith('lembretes_remover_inscricoes'))!;
    expect(JSON.parse(String(removal.init!.body)).p_endpoints).toEqual(['https://updates.push.services.mozilla.com/velha']);
  });
  it('não fala com endereços fora dos serviços de notificação conhecidos', async () => {
    const { deps, calls } = await setup({
      vapid: true,
      statuses: {
        'https://fcm.googleapis.com/fcm/send/ok': 201,
        'https://169.254.169.254/latest/meta-data': 201,
        'https://fcm.googleapis.com.evil.com/x': 201,
        'https://fcm.googleapis.com:8443/x': 201,
        'http://fcm.googleapis.com/x': 201,
      },
    });
    const res = await handle(post('senha'), deps);
    expect(await res.json()).toEqual({ lembretes: 1, enviados: 1, falhas: 0, removidas: 0, ignoradas: 4 });
    expect(calls.filter((c) => !c.url.includes('/rest/v1/rpc/')).map((c) => c.url)).toEqual(['https://fcm.googleapis.com/fcm/send/ok']);
  });

  it('um serviço travado não segura os outros', async () => {
    const { deps } = await setup({
      vapid: true,
      statuses: { 'https://fcm.googleapis.com/fcm/send/ok': 201, 'https://web.push.apple.com/travado': 201 },
      hang: ['https://web.push.apple.com/travado'],
    });
    deps.sendTimeoutMs = 50;
    const res = await handle(post('senha'), deps);
    expect(await res.json()).toEqual({ lembretes: 1, enviados: 1, falhas: 1, removidas: 0, ignoradas: 0 });
  });
});
