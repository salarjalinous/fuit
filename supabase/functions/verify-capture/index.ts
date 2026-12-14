// Supabase Edge Function entry point. Wiring only; the flow is in handler.ts.
import { createClient } from '@supabase/supabase-js';

import { handleVerify } from './handler.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const embedderUrl = Deno.env.get('EMBEDDER_URL');
const embedderToken = Deno.env.get('EMBEDDER_TOKEN');
// Comma-separated auth user ids allowed to reach "verified" before App Attest verification ships (task C6).
const trustedTesters = new Set(
  (Deno.env.get('TRUSTED_TESTER_IDS') ?? '').split(',').map((s) => s.trim()).filter(Boolean),
);
const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

Deno.serve((req) =>
  handleVerify(req, {
    now: () => new Date(),
    async userFromRequest(r) {
      const jwt = r.headers.get('authorization')?.replace(/^Bearer /i, '');
      if (!jwt) return null;
      const { data } = await admin.auth.getUser(jwt);
      return data.user ? { id: data.user.id } : null;
    },
    async rpc(fn, args) {
      const { data, error } = await admin.rpc(fn, args);
      if (error) throw new Error(`${fn}: ${error.message}`);
      return data;
    },
    async embed(jpeg) {
      if (!embedderUrl || !embedderToken) return null;
      const res = await fetch(`${embedderUrl.replace(/\/$/, '')}/embed`, {
        method: 'POST',
        headers: { authorization: `Bearer ${embedderToken}`, 'content-type': 'image/jpeg' },
        body: jpeg,
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return null;
      return await res.json();
    },
    async uploadPhoto(path, jpeg) {
      const { error } = await admin.storage.from('captures').upload(path, jpeg, { contentType: 'image/jpeg' });
      if (error) throw new Error(`upload: ${error.message}`);
    },
    async removePhoto(path) {
      await admin.storage.from('captures').remove([path]);
    },
    isTrustedTester: (id) => trustedTesters.has(id),
    // App Attest verification lands in task C6; until then every device scores as unavailable.
    verifyAttest: () => Promise.resolve('unavailable'),
    async workSummary(id) {
      const { data } = await admin
        .from('works')
        .select('id, title, artist_display, date_display, venue_id, sensitivity, venues(name)')
        .eq('id', id)
        .maybeSingle();
      if (!data) return null;
      const venue = data.venues as unknown as { name: string } | null;
      return { ...data, venue_name: venue?.name ?? null };
    },
  })
);
