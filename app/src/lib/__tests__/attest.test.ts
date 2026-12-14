import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  type AttestDeps,
  assertCapture,
  buildClientData,
  captureClientData,
  ensureAttestKey,
  type RegisterOutcome,
} from '@/lib/capture/attest';
import { stripJpegMetadata, toHex } from '@/lib/capture/jpeg';

// Written by the server side (supabase/functions/_shared/testdata); verify-capture's tests check the same file.
const vectors = JSON.parse(
  readFileSync(join(__dirname, '../../../../supabase/functions/_shared/testdata/capture-attest-vectors.json'), 'utf8'),
);
const fromHex = (h: string) => new Uint8Array(h.match(/../g)!.map((x) => parseInt(x, 16)));
const sha256Hex = async (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

describe('App Attest clientData', () => {
  it('strips the photo exactly like the server', () => {
    expect(toHex(stripJpegMetadata(fromHex(vectors.jpegHex)))).toBe(vectors.strippedHex);
  });

  it('builds the same string verify-capture builds', async () => {
    const data = await captureClientData(vectors.nonce, fromHex(vectors.jpegHex), vectors.rawSignals, sha256Hex);
    expect(data).toBe(vectors.clientData);
    expect(buildClientData(vectors.nonce, vectors.imageSha256, vectors.signalsSha256)).toBe(vectors.clientData);
  });

  it('hashes the signals as UTF-8', async () => {
    expect(await sha256Hex(new TextEncoder().encode(vectors.rawSignals))).toBe(vectors.signalsSha256);
  });
});

function fakeDeps(outcome: RegisterOutcome = 'ok') {
  const kv = new Map<string, string>();
  const calls: string[] = [];
  let t = 1_000;
  const deps: AttestDeps = {
    integrity: {
      isSupported: true,
      generateKeyAsync: async () => {
        calls.push('generate');
        return `key${calls.filter((c) => c === 'generate').length}`;
      },
      attestKeyAsync: async (keyId, challenge) => {
        calls.push(`attest ${keyId} ${challenge}`);
        return 'ATT';
      },
      generateAssertionAsync: async (keyId, challenge) => {
        calls.push(`assert ${keyId} ${challenge}`);
        return 'ASSERTION';
      },
    },
    store: { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v) },
    startSession: async () => ({ session_id: 's1', nonce: 'n1' }),
    register: async (body) => {
      calls.push(`register ${body.key_id} ${body.session_id}`);
      return outcome;
    },
    now: () => t,
  };
  return { deps, calls, kv, advance: (ms: number) => (t += ms) };
}

describe('App Attest key flow', () => {
  it('registers once with the session nonce as the challenge, then signs captures', async () => {
    const f = fakeDeps();
    expect(await ensureAttestKey('u1', f.deps)).toBe('key1');
    expect(await ensureAttestKey('u1', f.deps)).toBe('key1');
    expect(f.calls).toEqual(['generate', 'attest key1 n1', 'register key1 s1']);
    const a = await assertCapture('u1', async () => 'CLIENTDATA', f.deps);
    expect(a).toEqual({ key_id: 'key1', assertion: 'ASSERTION' });
    expect(f.calls.at(-1)).toBe('assert key1 CLIENTDATA');
  });

  it('keeps keys per account', async () => {
    const f = fakeDeps();
    await ensureAttestKey('u1', f.deps);
    expect(await assertCapture('u2', async () => 'x', f.deps)).toBeNull();
  });

  it('does not sign before the key is registered', async () => {
    const f = fakeDeps('retry');
    expect(await ensureAttestKey('u1', f.deps)).toBeNull();
    expect(await assertCapture('u1', async () => 'x', f.deps)).toBeNull();
  });

  it('backs off after a server rejection, then starts over with a new key', async () => {
    const f = fakeDeps('rejected');
    expect(await ensureAttestKey('u1', f.deps)).toBeNull();
    expect(await ensureAttestKey('u1', f.deps)).toBeNull();
    expect(f.calls.filter((c) => c === 'generate')).toHaveLength(1);
    f.advance(25 * 3600_000);
    await ensureAttestKey('u1', f.deps);
    expect(f.calls).toContain('attest key2 n1');
  });

  it('a key that can no longer sign is dropped', async () => {
    const f = fakeDeps();
    await ensureAttestKey('u1', f.deps);
    f.deps.integrity.generateAssertionAsync = async () => {
      throw new Error('ERR_APP_INTEGRITY_INVALID_KEY');
    };
    expect(await assertCapture('u1', async () => 'x', f.deps)).toBeNull();
    expect(JSON.parse(f.kv.get('fuit.attest.v2.u1')!)).toEqual({ keyId: null, registered: false });
  });

  it('after a failed registration, retries later with a new key, never the attested one', async () => {
    const f = fakeDeps('retry');
    expect(await ensureAttestKey('u1', f.deps)).toBeNull();
    expect(await ensureAttestKey('u1', f.deps)).toBeNull();
    expect(f.calls.filter((c) => c === 'generate')).toHaveLength(1);
    f.advance(3600_000 + 1);
    await ensureAttestKey('u1', f.deps);
    expect(f.calls.filter((c) => c.startsWith('attest '))).toEqual(['attest key1 n1', 'attest key2 n1']);
  });

  it('drops the attested key when the network fails during registration', async () => {
    const f = fakeDeps();
    f.deps.register = async () => {
      throw new Error('offline');
    };
    await expect(ensureAttestKey('u1', f.deps)).resolves.toBeNull();
    expect(JSON.parse(f.kv.get('fuit.attest.v2.u1')!)).toEqual({ keyId: null, registered: false });
  });

  it('ignores state saved by builds before the register-attest fix', async () => {
    const f = fakeDeps();
    f.kv.set('fuit.attest.u1', JSON.stringify({ keyId: 'old', registered: false, retryAfter: Date.now() + 3600_000 }));
    expect(await ensureAttestKey('u1', f.deps)).toBe('key1');
  });

  it('never throws when Apple or the network fails', async () => {
    const f = fakeDeps();
    f.deps.startSession = async () => {
      throw new Error('offline');
    };
    await expect(ensureAttestKey('u1', f.deps)).resolves.toBeNull();
  });
});
