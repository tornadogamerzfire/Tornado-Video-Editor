import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';

// Production AdMob rewarded ad unit. Google sends the numeric ad-unit id in
// the SSV callback; the full ID is accepted defensively.
const EXPECTED_AD_UNIT_IDS = ['1303589672', 'ca-app-pub-2799689918348394/1303589672'];
const REWARD_AMOUNT = 10;
const REWARD_ITEM = 'credits';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Cache-Control': 'no-store',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'GET') {
    return json({ error: 'Method not allowed' }, 405);
  }

  // SSV callbacks are unauthenticated HTTP(S) GETs from Google. Everything after
  // this point is cryptographically verified before any credit mutation.
  const url = new URL(req.url);
  const rawQuery = url.search.replace(/^\?/, '');
  const params = url.searchParams;

  try {
    const { verifySsvSignature, validateSsvCallbackFields } = await import('../_shared/ssv.ts');
    const fields = validateSsvCallbackFields(params, EXPECTED_AD_UNIT_IDS, REWARD_AMOUNT, REWARD_ITEM);
    if (!fields.ok) {
      return json({ success: false, reason: fields.error }, 400);
    }
    const verified = await verifySsvSignature(rawQuery);
    if (!verified.ok) {
      return json({ success: false, reason: verified.error }, 400);
    }

    const { adminClient, json: serverJson, errorResponse } = await import('../_shared/utils.ts');
    const sb = adminClient();

    // Look up the attempt by its custom_data value (opaque one-time UUID).
    const { data: attempt, error: attemptError } = await sb
      .from('rewarded_ad_attempts')
      .select('id, user_id, status, expires_at, ssv_transaction_id')
      .eq('attempt_key', fields.customData!)
      .maybeSingle();
    if (attemptError) throw new Error('Unable to read ad attempt');
    if (!attempt) {
      return json({ success: false, reason: 'unknown attempt' }, 400);
    }
    if (attempt.status === 'verified') {
      // Idempotent: the same attempt/callback arriving twice is not a new grant.
      return json({ success: true, idempotent: true });
    }
    if (attempt.ssv_transaction_id && attempt.ssv_transaction_id !== fields.transactionId) {
      return json({ success: false, reason: 'attempt already used by another transaction' }, 409);
    }
    if (attempt.status !== 'pending') {
      return json({ success: false, reason: 'attempt is not pending' }, 409);
    }
    if (new Date(attempt.expires_at).getTime() < Date.now()) {
      return serverJson({ success: false, reason: 'attempt expired' }, 410);
    }

    // Atomic grant with idempotency + daily caps inside the database.
    const idempotencyKey = `admob-ssv:${fields.transactionId}`;
    const { data: grant, error: grantError } = await sb.rpc('apply_rewarded_ad_credit', {
      p_user_id: attempt.user_id,
      p_amount: REWARD_AMOUNT,
      p_idempotency_key: idempotencyKey,
      p_description: `Rewarded ad verified via AdMob SSV (${fields.transactionId})`,
    });
    if (grantError) {
      if (String(grantError.code) === '23505') {
        // Unique constraint hit: duplicate transaction — already processed.
        return json({ success: true, idempotent: true });
      }
      throw new Error('Rewarded-ad credit grant failed');
    }
    if (!grant || typeof grant.success !== 'boolean' || !grant.success) {
      const reason = typeof grant?.error === 'string' ? grant.error : 'grant_failed';
      // Returning 200 stops Google retries for deterministic rejections
      // (e.g. daily limit reached). The grant is never partially applied.
      return json({ success: false, reason }, 200);
    }

    const { error: updateError } = await sb
      .from('rewarded_ad_attempts')
      .update({
        status: 'verified',
        ssv_transaction_id: fields.transactionId,
        ad_unit_id: fields.adUnit,
        verified_at: new Date().toISOString(),
      })
      .eq('id', attempt.id)
      .eq('status', 'pending');
    if (updateError) {
      // The credit is already committed atomically; surface a warning but do
      // not reverse it or double-grant.
      return json({ success: true, auditWarning: true, balanceAfter: grant.balanceAfter ?? null });
    }

    return json({ success: true, balanceAfter: grant.balanceAfter ?? null });
  } catch {
    return errorResponse('Ad verification request could not be completed', 500);
  }
});
