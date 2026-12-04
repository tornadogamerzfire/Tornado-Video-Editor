import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { adminErrorResponse } from '../_shared/utils.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }
  try {
    const { adminClient, requireAdmin, json, errorResponse } = await import('../_shared/utils.ts');
    const sb = adminClient();
    await requireAdmin(req, sb);

    const url = new URL(req.url);
    const pageNum = Number.parseInt(url.searchParams.get('page') ?? '0', 10);
    const limitNum = Number.parseInt(url.searchParams.get('limit') ?? '50', 10);
    const page = Number.isFinite(pageNum) ? Math.min(100000, Math.max(0, pageNum)) : 0;
    const limit = Number.isFinite(limitNum) ? Math.min(100, Math.max(1, limitNum)) : 50;
    const action = (url.searchParams.get('action') ?? '').trim().slice(0, 120);

    let query = sb
      .from('admin_audit_logs')
      .select('id, admin_user_id, action, target_table, target_id, before_value, after_value, created_at', { count: 'exact' })
      .order('created_at', { ascending: false });
    if (action) query = query.eq('action', action);
    const { data, error, count } = await query.range(page * limit, (page + 1) * limit - 1);
    if (error) throw new Error('Unable to read audit logs');
    return json({ logs: data ?? [], total: count ?? 0, page, limit });
  } catch (error) {
    return adminErrorResponse(error, 'Administrator audit-log request could not be completed');
  }
});
