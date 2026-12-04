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
      status: 405, headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }
  try {
    const { adminClient, requireAdmin, json, errorResponse } = await import('../_shared/utils.ts');
    const sb = adminClient();
    try {
      await requireAdmin(req, sb);
    } catch (error) {
      return adminErrorResponse(error, 'Administrator authorization could not be verified');
    }
    const now = new Date().toISOString();
    const [profiles, devices, releases, announcements, models] = await Promise.all([
      sb.from('profiles').select('id', { count: 'exact', head: true }),
      sb.from('user_devices').select('id', { count: 'exact', head: true }),
      sb.from('app_releases').select('*').eq('status', 'published').order('created_at', { ascending: false }).limit(50),
      sb.from('announcements').select('*').lte('published_at', now).or(`expires_at.is.null,expires_at.gt.${now}`).order('published_at', { ascending: false }).limit(50),
      sb.from('ai_model_configs').select('*').order('name', { ascending: true }),
    ]);
    if (profiles.error || devices.error || releases.error || announcements.error || models.error) {
      return errorResponse('Dashboard data could not be loaded completely', 502);
    }
    return json({
      totalAccounts: profiles.count ?? 0,
      totalDevices: devices.count ?? 0,
      recentReleases: releases.data ?? [],
      announcements: announcements.data ?? [],
      models: models.data ?? [],
    });
  } catch (error) {
    return adminErrorResponse(error, 'Dashboard data request failed');
  }
});
