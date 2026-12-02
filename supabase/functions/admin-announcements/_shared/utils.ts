import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const API_ENCRYPTION_KEY_B64 = Deno.env.get('API_ENCRYPTION_KEY') ?? '';
export const DEFAULT_CREDIT_COSTS: Record<string, number> = {
  'gemini-3.8-flash': 3, 'gemini-3.6-flash': 2, 'gemini-3.5-flash-lite': 1,
  'gemini-3.8-flash-tts': 3, 'gemini-3.8-flash-lite-tts': 2,
};
export function adminClient(): SupabaseClient {
  if (!SUPABASE_URL || !SERVICE_KEY) throw new Error('Supabase server credentials not configured');
  return createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}
export async function requireAuth(req: Request, sb: SupabaseClient): Promise<{userId:string;email?:string}> {
  const h=req.headers.get('Authorization'); if(!h?.startsWith('Bearer ')) throw new Error('Missing or invalid Authorization header');
  const {data,error}=await sb.auth.getUser(h.substring(7));
  if(error||!data.user) throw new Error('Authentication failed');
  const {data:p,error:pe}=await sb.from('profiles').select('suspended').eq('id',data.user.id).maybeSingle();
  if(pe||!p) throw new Error('Account provisioning could not be verified');
  if(p.suspended) throw new Error('Account is suspended');
  return {userId:data.user.id,email:data.user.email};
}
export async function requireAdmin(req:Request,sb:SupabaseClient) {
  const u=await requireAuth(req,sb);
  const {data,error}=await sb.from('admin_roles').select('role').eq('user_id',u.userId).maybeSingle();
  if(error||!data||!['admin','super_admin'].includes(data.role)) throw new Error('Administrator authorization required');
  return u;
}
function keyBytes():Uint8Array {
  if(!API_ENCRYPTION_KEY_B64) throw new Error('Server encryption key not configured');
  let b:Uint8Array; try{b=Uint8Array.from(atob(API_ENCRYPTION_KEY_B64),(c)=>c.charCodeAt(0));}catch{throw new Error('Server encryption key must be valid base64');}
  if(b.byteLength!==32) throw new Error('Server encryption key must decode to exactly 32 bytes'); return b;
}
export async function encryptKey(plaintext:string) {
  const k=await crypto.subtle.importKey('raw',keyBytes(),{name:'AES-GCM'},false,['encrypt']);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(plaintext));
  return {ciphertextB64:btoa(String.fromCharCode(...new Uint8Array(ct))),ivB64:btoa(String.fromCharCode(...iv))};
}
export async function decryptKey(ciphertextB64:string,ivB64:string) {
  const k=await crypto.subtle.importKey('raw',keyBytes(),{name:'AES-GCM'},false,['decrypt']);
  const iv=Uint8Array.from(atob(ivB64),(c)=>c.charCodeAt(0));
  const ct=Uint8Array.from(atob(ciphertextB64),(c)=>c.charCodeAt(0));
  return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},k,ct));
}
export function maskKey(key:string){return !key||key.length<8?'****':key.slice(0,4)+'****'+key.slice(-4);}
const H={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'GET, POST, PUT, DELETE, OPTIONS','Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'};
export function json(data:unknown,status=200){return new Response(JSON.stringify(data),{status,headers:H});}
export function errorResponse(message:string,status=400){return json({error:message},status);}
export type CreditMutationResult={success:boolean;idempotent?:boolean;error?:'credit_account_missing'|'insufficient_credits';transactionId?:string;amount?:number;balanceAfter?:number};
export async function applyCreditTransaction(sb:SupabaseClient,input:{userId:string;amount:number;type:string;idempotencyKey:string;description?:string}):Promise<CreditMutationResult>{
  const {data,error}=await sb.rpc('apply_credit_transaction',{p_user_id:input.userId,p_amount:input.amount,p_type:input.type,p_idempotency_key:input.idempotencyKey,p_description:input.description??null});
  if(error) throw new Error('Atomic credit transaction failed');
  if(!data||typeof data!=='object'||typeof data.success!=='boolean') throw new Error('Credit transaction returned an invalid response');
  return data as CreditMutationResult;
}
export function creditCostFor(modelId:string,capability:'text'|'tts'='text'){return DEFAULT_CREDIT_COSTS[modelId]??(capability==='tts'?2:1);}
export function voiceoverCredits(chars:number,ratePer1000:number){return chars<=0?0:Math.max(1,Math.ceil((chars/1000)*ratePer1000));}
