import { createClient } from '@supabase/supabase-js';

import { handleDelete } from './handler.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

Deno.serve((req) =>
  handleDelete(req, {
    async userFromRequest(r) {
      const jwt = r.headers.get('authorization')?.replace(/^Bearer /i, '');
      if (!jwt) return null;
      const { data } = await admin.auth.getUser(jwt);
      return data.user ? { id: data.user.id } : null;
    },
    async listPhotos(userId) {
      const { data, error } = await admin.storage.from('captures').list(userId, { limit: 1000 });
      if (error) throw new Error(error.message);
      return (data ?? []).map((f) => `${userId}/${f.name}`);
    },
    async removePhotos(paths) {
      const { error } = await admin.storage.from('captures').remove(paths);
      if (error) throw new Error(error.message);
    },
    async deleteUser(userId) {
      const { error } = await admin.auth.admin.deleteUser(userId);
      if (error) throw new Error(error.message);
    },
  })
);
