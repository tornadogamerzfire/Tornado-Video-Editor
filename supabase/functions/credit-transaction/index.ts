import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { adminErrorResponse } from '../_shared/utils.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { adminClient, requireAdmin, json, errorResponse, applyCreditTransaction } =
      await import('../_shared/utils.ts');
    const sb = adminClient();
    const { userId: adminUserId } = await requireAdmin(req, sb);
    const url = new URL(req.url);

    if (req.method === 'GET') {
      const targetUserId = url.searchParams.get('user_id') ?? '';
      const requestedLimit = Number.parseInt(url.searchParams.get('limit') ?? '50', 10);
      if (!UUID_RE.test(targetUserId)) return errorResponse('A valid user_id is required', 400);
      const limit = Number.isFinite(requestedLimit) ? Math.min(100, Math.max(1, requestedLimit)) : 50;
      const { data, error } = await sb.from('credit_transactions')
        .select('id, user_id, type, amount, balance_after, idempotency_key, description, created_at')
        .eq('user_id', targetUserId)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) throw new Error('Unable to read credit transactions');
      return json({ transactions: data ?? [] });
    }

    if (req.method === 'POST') {
      let body: any;
      try { body = await req.json(); } catch { return errorResponse('Request body must be valid JSON', 400); }
      const { targetUserId, amount, type, idempotencyKey, description } = body ?? {};
      if (!UUID_RE.test(targetUserId ?? '')) return errorResponse('A valid targetUserId is required', 400);
      if (!Number.isSafeInteger(amount) || amount < 1 || amount > 100_000) {
        return errorResponse('amount must be a positive integer up to 100000', 400);
      }
      if (!['admin_grant', 'refund'].includes(type)) return errorResponse('type must be admin_grant or refund', 400);
      if (typeof idempotencyKey !== 'string' || idempotencyKey.length < 8 || idempotencyKey.length > 200) {
        return errorResponse('idempotencyKey must be 8 to 200 characters', 400);
      }
      if (description !== undefined && (typeof description !== 'string' || description.length > 500)) {
        return errorResponse('description must be at most 500 characters', 400);
      }

      const result = await applyCreditTransaction(sb, {
        userId: targetUserId,
        amount,
        type,
        idempotencyKey,
        description: description ?? `Admin ${type} by ${adminUserId}`,
      });
      if (!result.success) {
        if (result.error === 'credit_account_missing') return errorResponse('No credit account for target user', 404);
        return errorResponse('Credit transaction was not applied', 409);
      }

      if (!result.idempotent) {
        const { error: auditError } = await sb.from('admin_audit_logs').insert({
          admin_user_id: adminUserId,
          action: `${type}_credits`,
          target_table: 'credit_accounts',
          after_value: { target_user_id: targetUserId, amount, balance_after: result.balanceAfter },
        });
        if (auditError) {
          // Credit mutation and ledger are already atomic. Never report a false
          // rollback; return an explicit audit warning for operator follow-up.
          return json({ success: true, transactionId: result.transactionId, balanceAfter: result.balanceAfter, auditWarning: true }, 200);
        }
      }
      return json({ success: true, idempotent: Boolean(result.idempotent), transactionId: result.transactionId, balanceAfter: result.balanceAfter });
    }
    return errorResponse('Method not allowed', 405);
  } catch (error) {
    return adminErrorResponse(error, 'Credit transaction request could not be completed');
  }
});
