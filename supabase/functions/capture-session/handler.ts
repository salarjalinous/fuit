export interface SessionDeps {
  userFromRequest(req: Request): Promise<{ id: string } | null>;
  start(userId: string): Promise<{ session_id: string; nonce: string; expires_at: string }>;
  /** Wakes the image embedder while the user frames the shot. Must not throw or block. */
  warmEmbedder?(): void;
}

export async function handleSession(req: Request, deps: SessionDeps): Promise<Response> {
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  const user = await deps.userFromRequest(req);
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const session = await deps.start(user.id);
  deps.warmEmbedder?.();
  return Response.json(session);
}
