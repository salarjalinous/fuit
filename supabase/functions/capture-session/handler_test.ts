import { assertEquals } from '@std/assert';

import { handleSession } from './handler.ts';

const deps = {
  userFromRequest: (r: Request) => Promise.resolve(r.headers.get('authorization') ? { id: 'u1' } : null),
  start: (id: string) => Promise.resolve({ session_id: `s-${id}`, nonce: 'n', expires_at: 'later' }),
};

Deno.test('opens a session for the signed-in user', async () => {
  const res = await handleSession(
    new Request('http://x', { method: 'POST', headers: { authorization: 'Bearer t' } }),
    deps,
  );
  assertEquals((await res.json()).session_id, 's-u1');
});

Deno.test('refuses anonymous callers and GET', async () => {
  assertEquals((await handleSession(new Request('http://x', { method: 'POST' }), deps)).status, 401);
  assertEquals((await handleSession(new Request('http://x'), deps)).status, 405);
});

Deno.test('wakes the embedder for a signed-in user only, after the session opens', async () => {
  const calls: string[] = [];
  const d = {
    ...deps,
    start: (id: string) => {
      calls.push('start');
      return deps.start(id);
    },
    warmEmbedder: () => calls.push('warm'),
  };
  await handleSession(new Request('http://x', { method: 'POST', headers: { authorization: 'Bearer t' } }), d);
  await handleSession(new Request('http://x', { method: 'POST' }), d);
  assertEquals(calls, ['start', 'warm']);
});
