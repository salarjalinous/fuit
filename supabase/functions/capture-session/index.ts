// Opens a one-time camera session (docs/specs/capture.md section 2, step 1).
import { createClient } from '@supabase/supabase-js';

import { handleSession } from './handler.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

const embedderUrl = Deno.env.get('EMBEDDER_URL')?.replace(/\/$/, '');
type Runtime = { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } };

Deno.serve((req) =>
  handleSession(req, {
    async userFromRequest(r) {
      const jwt = r.headers.get('authorization')?.replace(/^Bearer /i, '');
      if (!jwt) return null;
      const { data } = await admin.auth.getUser(jwt);
      return data.user ? { id: data.user.id } : null;
    },
    async start(userId) {
      const { data, error } = await admin.rpc('start_capture_session', { p_user_id: userId });
      if (error) throw new Error(error.message);
      return data[0];
    },
    warmEmbedder() {
      if (!embedderUrl) return;
      // The embedder scales to zero after 5 idle minutes and takes longer than a shutter press to
      // load the model. A health check now starts it while the user frames the work; nobody waits.
      const wake = fetch(`${embedderUrl}/healthz`, { signal: AbortSignal.timeout(60_000) })
        .then((r) => r.body?.cancel())
        .catch(() => {});
      (globalThis as Runtime).EdgeRuntime?.waitUntil(wake);
    },
  })
);
