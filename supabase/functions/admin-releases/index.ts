import {serve} from 'https://deno.land/std@0.208.0/http/server.ts';
import {adminErrorResponse} from '../_shared/utils.ts';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'GET, POST, PUT, OPTIONS'};
function validUrl(v:unknown){if(v==null||v==='')return true;if(typeof v!=='string')return false;try{const u=new URL(v);return u.protocol==='https:'&&Boolean(u.hostname)&&!u.username&&!u.password&&u.pathname.toLowerCase().endsWith('.apk');}catch{return false;}}
function completeRelease(v:{download_url?:unknown;file_size_bytes?:unknown;checksum_sha256?:unknown}){
 return validUrl(v.download_url)&&typeof v.download_url==='string'&&v.download_url.length>0&&
  Number.isSafeInteger(v.file_size_bytes)&&Number(v.file_size_bytes)>0&&
  typeof v.checksum_sha256==='string'&&/^[a-f0-9]{64}$/i.test(v.checksum_sha256);
}
serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 try{
  const {adminClient,requireAdmin,json,errorResponse}=await import('./_shared/utils.ts');const sb=adminClient();const {userId:adminUserId}=await requireAdmin(req,sb);
  if(req.method==='GET'){const {data,error}=await sb.from('app_releases').select('*').order('created_at',{ascending:false});if(error)throw error;return json({releases:data??[]});}
  if(req.method==='POST'){
   const b=await req.json();const {platform,version,status,releaseNotes,downloadUrl,fileSizeBytes,checksumSha256,minSupportedVersion}=b??{};
   if(platform!=='android'||typeof version!=='string'||!version.trim()||version.length>40)return errorResponse('Android platform and a valid version are required',400);
   if(status!==undefined&&!['draft','staged','published','paused','superseded'].includes(status))return errorResponse('Invalid release status',400);
   if(!validUrl(downloadUrl))return errorResponse('downloadUrl must be a direct HTTPS APK URL',400);
   if(fileSizeBytes!=null&&(!Number.isSafeInteger(fileSizeBytes)||fileSizeBytes<0))return errorResponse('Invalid file size',400);
   if(checksumSha256!=null&&!/^[a-f0-9]{64}$/i.test(checksumSha256))return errorResponse('Invalid SHA-256 checksum',400);
   if(status==='published'&&!completeRelease({download_url:downloadUrl,file_size_bytes:fileSizeBytes,checksum_sha256:checksumSha256}))return errorResponse('A published release requires a direct HTTPS APK URL, positive file size, and valid SHA-256 checksum',400);
   const {data,error}=await sb.from('app_releases').insert({platform,version:version.trim(),status:status??'draft',release_notes:releaseNotes??null,download_url:downloadUrl??null,file_size_bytes:fileSizeBytes??null,checksum_sha256:checksumSha256??null,min_supported_version:minSupportedVersion??null,published_at:status==='published'?new Date().toISOString():null}).select().maybeSingle();
   if(error)throw error;const {error:auditError}=await sb.from('admin_audit_logs').insert({admin_user_id:adminUserId,action:'create_release',target_table:'app_releases',target_id:data.id,after_value:{platform,version,status}});if(auditError)return json({success:true,release:data,auditWarning:true});
   return json({success:true,release:data});
  }
  if(req.method==='PUT'){
   const b=await req.json();const {id,...patch}=b??{};if(typeof id!=='string')return errorResponse('id is required',400);
   const {data:existing,error:existingError}=await sb.from('app_releases').select('id,platform,version,status,download_url,file_size_bytes,checksum_sha256').eq('id',id).maybeSingle();
   if(existingError)throw existingError;if(!existing)return errorResponse('Release not found',404);
   const u:Record<string,unknown>={};for(const k of ['platform','version','status','release_notes','download_url','file_size_bytes','checksum_sha256','min_supported_version'])if(k in patch)u[k]=patch[k];
   const resultingRelease={...existing,...u};
   if(resultingRelease.status==='published'&&!completeRelease(resultingRelease))return errorResponse('A published release requires a direct HTTPS APK URL, positive file size, and valid SHA-256 checksum',400);
   if('platform'in u&&u.platform!=='android')return errorResponse('Only Android releases are supported',400);
   if('status'in u&&!['draft','staged','published','paused','superseded'].includes(String(u.status)))return errorResponse('Invalid status',400);
   if('download_url'in u&&!validUrl(u.download_url))return errorResponse('download_url must be a direct HTTPS APK URL',400);
   if('checksum_sha256'in u&&u.checksum_sha256!=null&&!/^[a-f0-9]{64}$/i.test(String(u.checksum_sha256)))return errorResponse('Invalid checksum',400);
   if(patch.status==='published'&&!patch.published_at)u.published_at=new Date().toISOString();
   u.updated_at=new Date().toISOString();
   const {data,error}=await sb.from('app_releases').update(u).eq('id',id).select().maybeSingle();if(error)throw error;if(!data)return errorResponse('Release not found',404);
   const {error:auditError}=await sb.from('admin_audit_logs').insert({admin_user_id:adminUserId,action:'update_release',target_table:'app_releases',target_id:id,after_value:data});if(auditError)return json({success:true,release:data,auditWarning:true});
   return json({success:true,release:data});
  }
  return errorResponse('Method not allowed',405);
 }catch(error){return adminErrorResponse(error,'Administrator release operation could not be completed');}
});
