// Opens a one-time camera session (docs/specs/capture.md section 2, step 1).
import { createClient } from '@supabase/supabase-js';

import { handleSession } from './handler.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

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
  })
);
