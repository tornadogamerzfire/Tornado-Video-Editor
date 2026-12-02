import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS, DELETE',
};

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { adminClient, requireAuth, json, errorResponse, encryptKey } = await import('../_shared/utils.ts');
    const sb = adminClient();
    const { userId } = await requireAuth(req, sb);

    if (req.method === 'GET') {
      const { data, error } = await sb.from('user_api_keys')
        .select('provider, key_prefix, created_at, updated_at')
        .eq('user_id', userId)
        .eq('provider', 'gemini')
        .maybeSingle();
      if (error) throw new Error('Unable to read API-key status');
      return json({ hasKey: Boolean(data), key: data ?? null });
    }

    if (req.method === 'POST') {
      const contentLength = Number(req.headers.get('content-length') ?? '0');
      if (Number.isFinite(contentLength) && contentLength > 16_384) return errorResponse('Request body is too large', 413);
      let body: any;
      try { body = await req.json(); } catch { return errorResponse('Request body must be valid JSON', 400); }
      const provider = body?.provider ?? 'gemini';
      const apiKey = typeof body?.apiKey === 'string' ? body.apiKey.trim() : '';
      if (provider !== 'gemini') return errorResponse('Only the Gemini provider is supported', 400);
      if (apiKey.length < 20 || apiKey.length > 256 || !apiKey.startsWith('AIza')) {
        return errorResponse('Invalid Gemini API key format', 400);
      }

      const { ciphertextB64, ivB64 } = await encryptKey(apiKey);
      const prefix = `${apiKey.slice(0, 4)}****${apiKey.slice(-4)}`;
      const { error } = await sb.from('user_api_keys').upsert({
        user_id: userId,
        provider,
        encrypted_key: ciphertextB64,
        iv_b64: ivB64,
        key_prefix: prefix,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id, provider' });
      if (error) throw new Error('Unable to save the encrypted API key');
      return json({ success: true, key_prefix: prefix });
    }

    if (req.method === 'DELETE') {
      const { error } = await sb.from('user_api_keys').delete().eq('user_id', userId).eq('provider', 'gemini');
      if (error) throw new Error('Unable to delete API key');
      return json({ success: true });
    }
    return errorResponse('Method not allowed', 405);
  } catch {
    return errorResponse('API-key operation could not be completed', 500);
  }
});
