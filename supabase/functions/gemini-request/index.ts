import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const MAX_PROMPT_CHARS = 20_000;
const GEMINI_TIMEOUT_MS = 45_000;
const TEXT_MODELS = new Set(['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite']);
const TTS_MODELS = new Set(['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']);

function extractText(payload: any): string {
  const parts = payload?.candidates?.[0]?.content?.parts;
  return Array.isArray(parts)
    ? parts.filter((part: any) => typeof part?.text === 'string').map((part: any) => part.text).join('')
    : '';
}

function extractAudioBase64(payload: any): string | null {
  if (typeof payload?.output_audio?.data === 'string') return payload.output_audio.data;
  for (const step of Array.isArray(payload?.steps) ? payload.steps : []) {
    for (const part of Array.isArray(step?.content) ? step.content : []) {
      if (part?.type === 'audio' && typeof part?.data === 'string') return part.data;
    }
  }
  return null;
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  try {
    const {
      adminClient,
      requireAuth,
      json,
      errorResponse,
      decryptKey,
      applyCreditTransaction,
      voiceoverCredits,
    } = await import('../_shared/utils.ts');

    const sb = adminClient();
    const { userId } = await requireAuth(req, sb);

    const contentLength = Number(req.headers.get('content-length') ?? '0');
    if (Number.isFinite(contentLength) && contentLength > 1_000_000) {
      return errorResponse('Request body is too large', 413);
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return errorResponse('Request body must be valid JSON', 400);
    }

    const modelId = typeof body?.modelId === 'string' ? body.modelId : '';
    const capability = body?.capability ?? 'text';
    const prompt = typeof body?.prompt === 'string' ? body.prompt : '';
    const idempotencyKey = typeof body?.idempotencyKey === 'string' ? body.idempotencyKey : '';
    const voice = typeof body?.voice === 'string' ? body.voice : 'Kore';
    const style = typeof body?.style === 'string' ? body.style.slice(0, 500) : 'clear, natural narration';
    const responseFormat = body?.responseFormat === 'editing_plan' ? 'editing_plan' : 'text';
    const availableAssets = Array.isArray(body?.availableAssets) ? body.availableAssets : [];
    if (availableAssets.length > 200) return errorResponse('Too many asset labels', 400);
    const availableVisualLabels = new Set<string>(availableAssets
      .filter((asset: any) => asset && (asset.type === 'image' || asset.type === 'video') && typeof asset.label === 'string')
      .map((asset: any) => asset.label.slice(0, 80)));

    if (!modelId || !idempotencyKey) {
      return errorResponse('modelId and idempotencyKey are required', 400);
    }
    if (idempotencyKey.length < 8 || idempotencyKey.length > 200) {
      return errorResponse('idempotencyKey must be 8 to 200 characters', 400);
    }
    if (capability !== 'text' && capability !== 'tts') {
      return errorResponse('Unsupported capability. Use text or tts.', 400);
    }
    if (!prompt.trim() || prompt.length > MAX_PROMPT_CHARS) {
      return errorResponse(`prompt must contain 1 to ${MAX_PROMPT_CHARS} characters`, 400);
    }

    const isTts = capability === 'tts';
    if (responseFormat === 'editing_plan' && isTts) return errorResponse('Editing plans require text generation', 400);
    if (responseFormat === 'editing_plan' && availableVisualLabels.size === 0) return errorResponse('An editing plan requires imported image or video assets', 400);
    if ((isTts && !TTS_MODELS.has(modelId)) || (!isTts && !TEXT_MODELS.has(modelId))) {
      return errorResponse('Requested model does not support this capability', 400);
    }

    const { data: modelCfg, error: cfgErr } = await sb
      .from('ai_model_configs')
      .select('model_id, capability, thinking, credit_cost, enabled')
      .eq('model_id', modelId)
      .eq('enabled', true)
      .maybeSingle();
    if (cfgErr) throw new Error('Model configuration lookup failed');
    if (!modelCfg) return errorResponse('Model not available or disabled', 400);
    if (modelCfg.capability !== capability && !(capability === 'text' && modelCfg.capability === 'brain')) {
      return errorResponse('Model capability does not match its server configuration', 400);
    }

    // A duplicate key never creates another ledger debit. A response body is not
    // persisted by this version, so reject repeats rather than silently returning
    // a new model output as though it were the original response.
    const { data: existing, error: idemErr } = await sb
      .from('credit_transactions')
      .select('id, amount, balance_after, type')
      .eq('user_id', userId)
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();
    if (idemErr) throw new Error('Idempotency lookup failed');
    if (existing) {
      return errorResponse('This request ID has already been processed. Create a new idempotencyKey for a new request.', 409);
    }

    // Prefer the signed-in user's saved key. Only use the server key when the
    // user has no personal key configured. Never return either key to the client.
    const { data: keyRow, error: keyErr } = await sb
      .from('user_api_keys')
      .select('encrypted_key, iv_b64')
      .eq('user_id', userId)
      .eq('provider', 'gemini')
      .maybeSingle();
    if (keyErr) throw new Error('API-key lookup failed');

    let apiKey: string | null = null;
    let keySource: 'user' | 'server' = 'server';
    if (keyRow) {
      apiKey = await decryptKey(keyRow.encrypted_key, keyRow.iv_b64);
      keySource = 'user';
    } else {
      apiKey = Deno.env.get('GEMINI_API_KEY') ?? null;
    }
    if (!apiKey) return errorResponse('No Gemini API key configured for this user or server', 400);

    const cost = isTts
      ? voiceoverCredits(prompt.length, Number(modelCfg.credit_cost))
      : Number(modelCfg.credit_cost);
    if (!Number.isInteger(cost) || cost < 1 || cost > 1000) {
      return errorResponse('Invalid model credit configuration', 500);
    }

    const { data: account, error: accountErr } = await sb
      .from('credit_accounts')
      .select('balance')
      .eq('user_id', userId)
      .maybeSingle();
    if (accountErr) throw new Error('Credit account lookup failed');
    if (!account) return errorResponse('Credit account is not available', 409);
    if (account.balance < cost) return errorResponse('Insufficient credits. No request was sent to Gemini.', 402);

    // Reserve credits atomically before calling Gemini so concurrent requests
    // cannot all pass the preflight check and incur unbilled provider usage.
    // Any timeout, rejection, or unusable response below restores the balance
    // through a separate auditable compensating ledger entry.
    const reservation = await applyCreditTransaction(sb, {
      userId, amount: -cost, type: isTts ? 'voiceover' : 'ai_request',
      idempotencyKey, description: `Gemini ${modelId} ${capability} request reservation`,
    });
    if (!reservation.success) {
      if (reservation.error === 'insufficient_credits') return errorResponse('Insufficient credits. No request was sent to Gemini.', 402);
      return errorResponse('Credit account is unavailable. No request was sent to Gemini.', 409);
    }
    if (reservation.idempotent) {
      return errorResponse('This request ID is already being processed or was processed before. Use a new idempotencyKey for a new request.', 409);
    }

    const refundReservation = async (errorCode: string): Promise<boolean> => {
      try {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(idempotencyKey));
        const refundKey = `refund:${Array.from(new Uint8Array(digest)).map((value) => value.toString(16).padStart(2, '0')).join('')}`;
        const refund = await applyCreditTransaction(sb, {
          userId, amount: cost, type: 'refund', idempotencyKey: refundKey,
          description: `Refund unsuccessful Gemini ${modelId} ${capability} request (${errorCode})`,
        });
        if (!refund.success) return false;
        await sb.from('ai_usage_events').insert({ user_id: userId, model_id: modelId, capability, success: false, credits_charged: 0, error_code: errorCode });
        return true;
      } catch {
        return false;
      }
    };
    const failReservedRequest = async (message: string, status: number, errorCode: string): Promise<Response> => {
      const refunded = await refundReservation(errorCode);
      return errorResponse(refunded ? `${message} No credits were charged.` : `${message} Credit restoration could not be confirmed; contact support before retrying.`, status);
    };

    const timeout = AbortSignal.timeout(GEMINI_TIMEOUT_MS);
    let geminiResp: Response;
    let result: any;
    try {
      if (isTts) {
        const ttsBody = {
          model: modelId,
          input: [{
            type: 'user_input',
            content: [{
              type: 'text',
              text: prompt,
              annotations: [{ type: 'speech_metadata', style }],
            }],
          }],
          response_format: { type: 'audio' },
          generation_config: { speech_config: [{ voice }] },
        };
        geminiResp = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(ttsBody),
          signal: timeout,
        });
      } else {
        const generationConfig: Record<string, unknown> = {
          temperature: 0.7,
          maxOutputTokens: 4096,
        };
        if (responseFormat === 'editing_plan') {
          generationConfig.responseMimeType = 'application/json';
          generationConfig.responseSchema = {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING' },
              duration: { type: 'NUMBER' },
              clips: {
                type: 'ARRAY',
                items: { type: 'OBJECT', properties: {
                  assetLabel: { type: 'STRING' }, start: { type: 'NUMBER' }, duration: { type: 'NUMBER' },
                }, required: ['assetLabel', 'start', 'duration'] },
              },
              captions: {
                type: 'ARRAY',
                items: { type: 'OBJECT', properties: {
                  text: { type: 'STRING' }, start: { type: 'NUMBER' }, duration: { type: 'NUMBER' },
                }, required: ['text', 'start', 'duration'] },
              },
            },
            required: ['title', 'duration', 'clips'],
          };
        }
        // Gemini 3+ uses thinkingLevel, not the legacy thinkingBudget setting.
        // All configured text models in TEXT_MODELS support high thinking in the
        // current model catalogue; the model-config flag controls whether to request it.
        if (modelCfg.thinking && TEXT_MODELS.has(modelId)) {
          generationConfig.thinkingConfig = { thinkingLevel: 'high' };
        }
        geminiResp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              generationConfig,
            }),
            signal: timeout,
          },
        );
      }
      result = await geminiResp.json().catch(() => null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'TimeoutError') {
        return await failReservedRequest('Gemini request timed out.', 504, 'timeout');
      }
      return await failReservedRequest('Gemini service is unavailable.', 502, 'network_error');
    }

    if (!geminiResp.ok) {
      if (geminiResp.status === 429) return await failReservedRequest('Gemini rate limit reached.', 429, 'rate_limit');
      if (geminiResp.status === 401 || geminiResp.status === 403) {
        return await failReservedRequest('Gemini rejected the configured API key or its permissions.', 502, 'invalid_api_key');
      }
      if (geminiResp.status === 400 && /model|not found|unsupported/i.test(JSON.stringify(result?.error ?? ''))) {
        return await failReservedRequest('Gemini model or request configuration is unsupported.', 400, 'unsupported_model_or_request');
      }
      return await failReservedRequest(`Gemini request failed (${geminiResp.status}).`, 502, 'provider_error');
    }

    let responsePayload: Record<string, unknown>;
    if (isTts) {
      const audioBase64 = extractAudioBase64(result);
      if (!audioBase64) {
        return await failReservedRequest('Gemini returned no audio data.', 502, 'empty_audio_response');
      }
      responsePayload = {
        success: true,
        model: modelId,
        capability,
        audio: { mimeType: 'audio/wav', data: audioBase64, encoding: 'base64' },
      };
    } else {
      const generatedText = extractText(result);
      if (!generatedText.trim()) {
        return await failReservedRequest('Gemini returned no usable text.', 502, 'empty_text_response');
      }
      if (responseFormat === 'editing_plan') {
        let plan: any;
        try { plan = JSON.parse(generatedText); } catch {
          return await failReservedRequest('Gemini returned an invalid editing plan.', 502, 'invalid_editing_plan_json');
        }
        const validClip = (clip: any) => clip && typeof clip.assetLabel === 'string' && clip.assetLabel.trim().length > 0 && clip.assetLabel.length <= 80 && availableVisualLabels.has(clip.assetLabel) &&
          Number.isFinite(clip.start) && clip.start >= 0 && clip.start <= 3600 &&
          Number.isFinite(clip.duration) && clip.duration > 0 && clip.duration <= 3600;
        const validCaption = (caption: any) => caption && typeof caption.text === 'string' && caption.text.length <= 500 &&
          Number.isFinite(caption.start) && caption.start >= 0 && caption.start <= 3600 &&
          Number.isFinite(caption.duration) && caption.duration > 0 && caption.duration <= 3600;
        if (!plan || typeof plan !== 'object' || typeof plan.title !== 'string' || plan.title.length > 300 ||
            !Number.isFinite(plan.duration) || plan.duration < 1 || plan.duration > 3600 ||
            !Array.isArray(plan.clips) || plan.clips.length < 1 || plan.clips.length > 200 || !plan.clips.every(validClip) ||
            (plan.captions !== undefined && (!Array.isArray(plan.captions) || plan.captions.length > 200 || !plan.captions.every(validCaption)))) {
          return await failReservedRequest('Gemini returned an invalid editing plan.', 502, 'invalid_editing_plan_schema');
        }
      }
      responsePayload = { success: true, model: modelId, capability, text: generatedText, result };
    }

    const { error: usageErr } = await sb.from('ai_usage_events').insert({
      user_id: userId,
      model_id: modelId,
      capability,
      success: true,
      credits_charged: cost,
    });
    if (usageErr) {
      // The debit is already committed atomically with its ledger. Do not undo a
      // successful charge here; operational monitoring must catch usage write issues.
    }

    return json({
      ...responsePayload,
      creditsCharged: cost,
      balanceAfter: reservation.balanceAfter,
      transactionId: reservation.transactionId,
      keySource,
      ...(isTts ? { audioFileName: 'tornado-voiceover.wav' } : {}),
    });
  } catch (err) {
    // Keep backend details, auth tokens, and credential-related error payloads private.
    return new Response(JSON.stringify({ error: 'Request could not be completed. No credentials were returned.' }), {
      status: 500,
      headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
});
