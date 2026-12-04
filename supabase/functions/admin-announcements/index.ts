import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { adminErrorResponse } from '../_shared/utils.ts';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'GET, POST, PUT, OPTIONS'};
const ALLOWED_TARGET_PLATFORMS = ['android', 'all', null] as const;
serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 try{
  const {adminClient,requireAdmin,json,errorResponse}=await import('./_shared/utils.ts');
  const sb=adminClient(); const {userId:adminUserId}=await requireAdmin(req,sb);
  if(req.method==='GET'){
   const {data,error}=await sb.from('announcements').select('*').order('published_at',{ascending:false});
   if(error)throw error; return json({announcements:data??[]});
  }
  if(req.method==='POST'){
   const body=await req.json(); const {title,message,targetPlatform,relatedRelease,publishedAt,expiresAt}=body??{};
   if(typeof title!=='string'||!title.trim()||title.length>160||typeof message!=='string'||!message.trim()||message.length>5000)return errorResponse('Valid title and message are required',400);
   if(targetPlatform!==undefined&&!ALLOWED_TARGET_PLATFORMS.includes(targetPlatform))return errorResponse('Invalid target platform. Supported targets are android and all.',400);
   const {data,error}=await sb.from('announcements').insert({title:title.trim(),message:message.trim(),target_platform:targetPlatform??'all',related_release:relatedRelease??null,published_at:publishedAt??new Date().toISOString(),expires_at:expiresAt??null}).select().maybeSingle();
   if(error)throw error;
   const {error:auditError}=await sb.from('admin_audit_logs').insert({admin_user_id:adminUserId,action:'publish_announcement',target_table:'announcements',target_id:data.id,after_value:{title,targetPlatform}}); if(auditError)return json({success:true,announcement:data,auditWarning:true});
   return json({success:true,announcement:data});
  }
  if(req.method==='PUT'){
   const body=await req.json(); const {id,...patch}=body??{}; if(typeof id!=='string')return errorResponse('id is required',400);
   const updateData:Record<string,unknown>={};
   const allowed=['title','message','target_platform','related_release','expires_at'];
   for(const k of allowed){if(k in patch)updateData[k]=patch[k];}
   if('title'in updateData && (typeof updateData.title!=='string'||!String(updateData.title).trim()||String(updateData.title).length>160))return errorResponse('Invalid title',400);
   if('message'in updateData && (typeof updateData.message!=='string'||!String(updateData.message).trim()||String(updateData.message).length>5000))return errorResponse('Invalid message',400);
   if('target_platform'in updateData&&!ALLOWED_TARGET_PLATFORMS.includes(updateData.target_platform as null|'android'|'all'))return errorResponse('Invalid target platform. Supported targets are android and all.',400);
   updateData.updated_at=new Date().toISOString();
   const {data,error}=await sb.from('announcements').update(updateData).eq('id',id).select().maybeSingle();
   if(error)throw error; if(!data)return errorResponse('Announcement not found',404);
   const {error:auditError}=await sb.from('admin_audit_logs').insert({admin_user_id:adminUserId,action:'update_announcement',target_table:'announcements',target_id:id,after_value:data}); if(auditError)return json({success:true,announcement:data,auditWarning:true});
   return json({success:true,announcement:data});
  }
  return errorResponse('Method not allowed',405);
 }catch(error){return adminErrorResponse(error,'Administrator announcement operation could not be completed');}
});
