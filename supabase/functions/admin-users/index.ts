import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { adminErrorResponse } from '../_shared/utils.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { adminClient, requireAdmin, json, errorResponse } = await import('../_shared/utils.ts');
    const sb = adminClient();
    const { userId: adminUserId } = await requireAdmin(req, sb);

    if (req.method === 'GET') {
      const url = new URL(req.url);
      const pageNum = Number.parseInt(url.searchParams.get('page') ?? '0', 10);
      const limitNum = Number.parseInt(url.searchParams.get('limit') ?? '20', 10);
      const page = Number.isFinite(pageNum) ? Math.max(0, pageNum) : 0;
      const limit = Number.isFinite(limitNum) ? Math.min(100, Math.max(1, limitNum)) : 20;
      const search = (url.searchParams.get('search') ?? '').trim().slice(0, 120);
      let query = sb.from('profiles')
        .select('id, email, full_name, suspended, created_at, updated_at', { count: 'exact' })
        .order('created_at', { ascending: false });
      if (search) query = query.ilike('email', `%${search.replace(/[%,()]/g, '')}%`);
      const { data, error, count } = await query.range(page * limit, (page + 1) * limit - 1);
      if (error) throw new Error('Unable to list users');
      return json({ users: data ?? [], total: count ?? 0, page, limit });
    }

    if (req.method === 'POST') {
      let body: any;
      try { body = await req.json(); } catch { return errorResponse('Request body must be valid JSON', 400); }
      const { targetUserId, suspend } = body ?? {};
      if (!UUID_RE.test(targetUserId ?? '') || typeof suspend !== 'boolean') {
        return errorResponse('targetUserId must be a UUID and suspend must be a boolean', 400);
      }
      if (targetUserId === adminUserId) return errorResponse('Cannot suspend your own account', 400);

      const { data: targetRoles, error: roleErr } = await sb.from('admin_roles')
        .select('role').eq('user_id', targetUserId).limit(1);
      if (roleErr) throw new Error('Unable to validate target account permissions');
      if (targetRoles?.some((r) => r.role === 'super_admin')) {
        return errorResponse('A super administrator cannot be suspended from this operation', 403);
      }

      const { data: profile, error: profErr } = await sb.from('profiles')
        .select('id, suspended').eq('id', targetUserId).maybeSingle();
      if (profErr) throw new Error('Unable to read target account');
      if (!profile) return errorResponse('User not found', 404);

      const { data: updated, error: updateErr } = await sb.from('profiles')
        .update({ suspended, updated_at: new Date().toISOString() })
        .eq('id', targetUserId)
        .select('id, suspended')
        .maybeSingle();
      if (updateErr) throw new Error('Unable to update target account');
      if (!updated) return errorResponse('User update did not affect exactly one row', 409);

      const { error: auditErr } = await sb.from('admin_audit_logs').insert({
        admin_user_id: adminUserId,
        action: suspend ? 'suspend_user' : 'reactivate_user',
        target_table: 'profiles',
        target_id: targetUserId,
        before_value: { suspended: profile.suspended },
        after_value: { suspended: updated.suspended },
      });
      if (auditErr) return json({ success: true, suspended: updated.suspended, auditWarning: true });
      return json({ success: true, suspended: updated.suspended });
    }

    return errorResponse('Method not allowed', 405);
  } catch (error) {
    return adminErrorResponse(error, 'Administrator user operation could not be completed');
  }
});
