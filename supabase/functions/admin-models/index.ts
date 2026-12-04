import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { isModelIdConflict, validateModelFields } from './modelValidation.ts';

const MAX_BODY_BYTES = 32 * 1024;

async function readJsonBody(req: Request): Promise<Record<string, unknown>> {
  const contentLength = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    throw new Error('Request body too large');
  }
  const raw = await req.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
    throw new Error('Request body too large');
  }
  const value = JSON.parse(raw);
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Expected a JSON object');
  }
  return value as Record<string, unknown>;
}

function safeErrorResponse(err: unknown, errorResponse: (message: string, status?: number) => Response): Response {
  const message = err instanceof Error ? err.message : '';
  if (message === 'Request body too large') return errorResponse(message, 413);
  if (message === 'Expected a JSON object' || err instanceof SyntaxError) return errorResponse('Invalid JSON request body', 400);
  if (message.startsWith('Missing or invalid Authorization') || message.startsWith('Authentication failed')) return errorResponse('Authentication required', 401);
  if (message.includes('authorization required') || message.includes('suspended')) return errorResponse('Access denied', 403);
  if (isModelIdConflict((err as { code?: unknown } | null) ?? null)) return errorResponse('A model with this identifier already exists.', 409);
  // Never expose database/provider/internal exception text to clients.
  return errorResponse('Request failed. Check server logs using the request timestamp.', 500);
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
};

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: cors });
  }

  try {
    const { adminClient, requireAdmin, json, errorResponse } =
      await import('../_shared/utils.ts');

    const sb = adminClient();
    const { userId: adminUserId } = await requireAdmin(req, sb);

    if (req.method === 'GET') {
      const { data, error } = await sb
        .from('ai_model_configs')
        .select('*')
        .order('name', { ascending: true });
      if (error) throw error;
      return json({ models: data ?? [] });
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const validationError = validateModelFields(body, true);
      if (validationError) return errorResponse(validationError, 400);
      const { name, capability, thinking, enabled } = body;
      const modelId = 'modelId' in body ? body.modelId : body.model_id;
      const creditCost = 'creditCost' in body ? body.creditCost : body.credit_cost;
      const fallbackModelId = 'fallbackModelId' in body ? body.fallbackModelId : body.fallback_model_id;
      const { data: existingModel, error: existingModelError } = await sb
        .from('ai_model_configs')
        .select('id')
        .eq('model_id', modelId as string)
        .maybeSingle();
      if (existingModelError) throw existingModelError;
      if (existingModel) return errorResponse('A model with this identifier already exists.', 409);
      const { data, error } = await sb
        .from('ai_model_configs')
        .insert({
          name,
          model_id: modelId,
          capability: capability ?? 'text',
          thinking: thinking ?? false,
          credit_cost: creditCost ?? 1,
          enabled: enabled ?? true,
          fallback_model_id: fallbackModelId ?? null,
          version: 1,
          created_by: adminUserId,
        })
        .select()
        .maybeSingle();
      if (error) {
        if (isModelIdConflict(error)) return errorResponse('A model with this identifier already exists.', 409);
        throw error;
      }

      const { error: auditError } = await sb.from('admin_audit_logs').insert({
        admin_user_id: adminUserId,
        action: 'create_model',
        target_table: 'ai_model_configs',
        target_id: data.id as any,
        after_value: { name, modelId, enabled },
      });
      if (auditError) return json({ success: true, model: data, auditWarning: true });

      return json({ success: true, model: data });
    }

    if (req.method === 'PUT') {
      const body = await readJsonBody(req);
      const { id, ...patch } = body;
      if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
        return errorResponse('id must be a valid UUID', 400);
      }
      const validationError = validateModelFields(patch, false);
      if (validationError) return errorResponse(validationError, 400);
      const { data: before, error: readError } = await sb
        .from('ai_model_configs')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (readError) throw readError;
      if (!before) {
        return errorResponse('Model not found', 404);
      }
      const resultingConfig = { ...before, ...patch };
      if ('modelId' in patch) {
        resultingConfig.model_id = patch.modelId;
        delete resultingConfig.modelId;
      }
      if ('creditCost' in patch) {
        resultingConfig.credit_cost = patch.creditCost;
        delete resultingConfig.creditCost;
      }
      if ('fallbackModelId' in patch) {
        resultingConfig.fallback_model_id = patch.fallbackModelId;
        delete resultingConfig.fallbackModelId;
      }
      const configError = validateModelFields(resultingConfig, false);
      if (configError) return errorResponse(configError, 400);

      const updateData: Record<string, unknown> = {};
      const allowed = [
        'name', 'capability', 'thinking', 'enabled',
      ];
      for (const k of allowed) {
        if (k in patch) updateData[k] = (patch as any)[k];
      }
      if ('modelId' in patch) updateData['model_id'] = patch.modelId;
      if ('model_id' in patch) updateData['model_id'] = patch.model_id;
      if ('creditCost' in patch) updateData['credit_cost'] = patch.creditCost;
      if ('credit_cost' in patch) updateData['credit_cost'] = patch.credit_cost;
      if ('fallbackModelId' in patch) updateData['fallback_model_id'] = patch.fallbackModelId;
      if ('fallback_model_id' in patch) updateData['fallback_model_id'] = patch.fallback_model_id;
      if (Object.keys(updateData).length === 0) return errorResponse('No supported fields supplied', 400);
      const requestedModelId = updateData['model_id'];
      if (typeof requestedModelId === 'string' && requestedModelId !== before.model_id) {
        const { data: conflictingModel, error: conflictCheckError } = await sb
          .from('ai_model_configs')
          .select('id')
          .eq('model_id', requestedModelId)
          .neq('id', id)
          .maybeSingle();
        if (conflictCheckError) throw conflictCheckError;
        if (conflictingModel) return errorResponse('A model with this identifier already exists.', 409);
      }
      updateData['version'] = (before as any).version + 1;
      updateData['updated_at'] = new Date().toISOString();

      const { data, error } = await sb
        .from('ai_model_configs')
        .update(updateData)
        .eq('id', id)
        .select()
        .maybeSingle();
      if (error) {
        if (isModelIdConflict(error)) return errorResponse('A model with this identifier already exists.', 409);
        throw error;
      }
      if (!data) return errorResponse('Model update did not affect a row', 409);

      const { error: auditError } = await sb.from('admin_audit_logs').insert({
        admin_user_id: adminUserId,
        action: 'update_model',
        target_table: 'ai_model_configs',
        target_id: id as any,
        before_value: before,
        after_value: data,
      });
      if (auditError) return json({ success: true, model: data, auditWarning: true });

      return json({ success: true, model: data });
    }

    return errorResponse('Method not allowed', 405);
  } catch (err) {
    // Import only a response helper here to keep error payloads sanitized.
    const { errorResponse } = await import('../_shared/utils.ts');
    return safeErrorResponse(err, errorResponse);
  }
});
