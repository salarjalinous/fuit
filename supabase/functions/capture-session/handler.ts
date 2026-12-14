export interface SessionDeps {
  userFromRequest(req: Request): Promise<{ id: string } | null>;
  start(userId: string): Promise<{ session_id: string; nonce: string; expires_at: string }>;
}

export async function handleSession(req: Request, deps: SessionDeps): Promise<Response> {
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  const user = await deps.userFromRequest(req);
  if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 });
  return Response.json(await deps.start(user.id));
}
