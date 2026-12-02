import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const REWARD_CREDITS_PER_AD = 10;
const MAX_ADS_PER_DAY = 6;
const MAX_AD_CREDITS_PER_DAY = 60;
const MAX_PENDING_ATTEMPTS = 5;
const ATTEMPT_TTL_MINUTES = 30;
const PACIFIC_TZ = 'America/Los_Angeles';
const localDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: PACIFIC_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
});
const zonedDateTimeFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: PACIFIC_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

function dateParts(formatter: Intl.DateTimeFormat, date: Date): { year: number; month: number; day: number } {
  const parts = Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]));
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) };
}

// Convert a wall-clock time in America/Los_Angeles to UTC by solving the
// timezone offset from Intl. This avoids assuming every local day is 24 hours.
function pacificWallTimeToUtc(year: number, month: number, day: number, hour = 0): Date {
  const target = Date.UTC(year, month - 1, day, hour, 0, 0);
  let guess = target;
  for (let i = 0; i < 4; i += 1) {
    const parts = Object.fromEntries(zonedDateTimeFormatter.formatToParts(new Date(guess)).map((p) => [p.type, p.value]));
    const observedAsUtc = Date.UTC(
      Number(parts.year), Number(parts.month) - 1, Number(parts.day),
      Number(parts.hour), Number(parts.minute), Number(parts.second),
    );
    guess += target - observedAsUtc;
  }
  return new Date(guess);
}

function getPacificDayBounds(now = new Date()): { start: Date; end: Date } {
  const local = dateParts(localDateFormatter, now);
  const start = pacificWallTimeToUtc(local.year, local.month, local.day, 0);
  const nextDay = new Date(Date.UTC(local.year, local.month - 1, local.day + 1));
  const end = pacificWallTimeToUtc(nextDay.getUTCFullYear(), nextDay.getUTCMonth() + 1, nextDay.getUTCDate(), 0);
  return { start, end };
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { adminClient, requireAuth, json, errorResponse } = await import('../_shared/utils.ts');
    const sb = adminClient();
    const { userId } = await requireAuth(req, sb);

    if (req.method === 'GET') {
      const { start, end } = getPacificDayBounds();
      const { data: txs, error } = await sb.from('credit_transactions')
        .select('amount, created_at')
        .eq('user_id', userId)
        .eq('type', 'reward_ad')
        .gte('created_at', start.toISOString())
        .lt('created_at', end.toISOString());
      if (error) throw new Error('Unable to read ad reward status');

      const { data: attempts, error: attemptsError } = await sb
        .from('rewarded_ad_attempts')
        .select('id, status, created_at, expires_at')
        .eq('user_id', userId)
        .in('status', ['pending', 'verified'])
        .order('created_at', { ascending: false })
        .limit(20);
      if (attemptsError) throw new Error('Unable to read ad attempts');

      const adsToday = (txs ?? []).length;
      const creditsEarnedToday = (txs ?? []).reduce((sum, t) => sum + t.amount, 0);
      const canWatchAd = adsToday < MAX_ADS_PER_DAY && creditsEarnedToday < MAX_AD_CREDITS_PER_DAY;

      return json({
        adsToday,
        maxAdsPerDay: MAX_ADS_PER_DAY,
        creditsEarnedToday,
        maxAdCreditsPerDay: MAX_AD_CREDITS_PER_DAY,
        canWatchAd,
        rewardCreditsPerAd: REWARD_CREDITS_PER_AD,
        rewardVerificationConfigured: true,
        attempts: (attempts ?? []).map((a) => ({
          id: a.id,
          status: a.status,
          createdAt: a.created_at,
          expiresAt: a.expires_at,
        })),
      });
    }

    if (req.method === 'POST') {
      // Create a one-time, user-bound attempt. The attempt key (UUID) is used
      // as the AdMob SSV custom_data. Credits are granted only after the SSV
      // callback verifies the attempt.
      const { start, end } = getPacificDayBounds();
      const { data: txs, error } = await sb.from('credit_transactions')
        .select('amount')
        .eq('user_id', userId)
        .eq('type', 'reward_ad')
        .gte('created_at', start.toISOString())
        .lt('created_at', end.toISOString());
      if (error) throw new Error('Unable to read ad reward status');

      const adsToday = (txs ?? []).length;
      const creditsEarnedToday = (txs ?? []).reduce((sum, t) => sum + t.amount, 0);
      if (adsToday >= MAX_ADS_PER_DAY) {
        return errorResponse('Daily rewarded-ad limit reached (6 per day).', 429);
      }
      if (creditsEarnedToday + REWARD_CREDITS_PER_AD > MAX_AD_CREDITS_PER_DAY) {
        return errorResponse('Daily ad-earned credit limit reached (60 credits).', 429);
      }

      const { data: pending, error: pendingError } = await sb
        .from('rewarded_ad_attempts')
        .select('id')
        .eq('user_id', userId)
        .eq('status', 'pending')
        .limit(MAX_PENDING_ATTEMPTS + 1);
      if (pendingError) throw new Error('Unable to check pending attempts');
      if ((pending ?? []).length >= MAX_PENDING_ATTEMPTS) {
        return errorResponse('Too many pending ad attempts. Wait for verification or retry later.', 429);
      }

      const attemptKey = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      const expiresAt = new Date(Date.now() + ATTEMPT_TTL_MINUTES * 60 * 1000).toISOString();
      const { data: attempt, error: insertError } = await sb
        .from('rewarded_ad_attempts')
        .insert({
          user_id: userId,
          attempt_key: attemptKey,
          status: 'pending',
          reward_amount: REWARD_CREDITS_PER_AD,
          reward_item: 'credits',
          created_at: nowIso,
          expires_at: expiresAt,
        })
        .select('id, attempt_key, expires_at')
        .maybeSingle();
      if (insertError) throw new Error('Unable to create ad attempt');
      if (!attempt) throw new Error('Ad attempt was not created');

      return json({
        success: true,
        attemptId: attempt.id,
        customData: attempt.attempt_key,
        expiresAt: attempt.expires_at,
        rewardCreditsPerAd: REWARD_CREDITS_PER_AD,
      }, 201);
    }

    return errorResponse('Method not allowed', 405);
  } catch {
    return errorResponse('Reward status request could not be completed', 500);
  }
});
