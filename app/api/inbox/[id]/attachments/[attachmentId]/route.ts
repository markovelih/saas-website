import {attachmentDetails} from '@/lib/inbox/server'
import {isPreviewImage} from '@/lib/inbox/types'
import {attachmentMime,attachmentDisposition,attachmentRange} from '@/lib/inbox/attachment-file'

export const maxDuration=30
const privateHeaders={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}

export async function GET(request:Request,{params}:{params:Promise<{id:string;attachmentId:string}>}){
 try{
  const direction=new URL(request.url).searchParams.get('direction')==='outbound'?'outbound':'inbound'
  const {id,attachmentId}=await params,attachment=await attachmentDetails(id,attachmentId,direction,new URL(request.url).searchParams.get('account'))
  const preview=new URL(request.url).searchParams.get('preview')==='1'
  const mime=attachmentMime(attachment),inline=preview&&(isPreviewImage(mime)||mime==='application/pdf')
  const headers=new Headers({...privateHeaders,'Content-Type':mime,'Content-Disposition':attachmentDisposition(attachment.filename,inline),
   'Content-Security-Policy':`${inline&&mime==='application/pdf'?'':'sandbox; '}default-src 'none'; frame-ancestors 'self'`,'X-Frame-Options':'SAMEORIGIN'})
  const range=request.headers.get('range')
  if('bytes' in attachment){
   const bytes=new Uint8Array(attachment.bytes),part=attachmentRange(range,bytes.byteLength)
   headers.set('Accept-Ranges','bytes')
   if(part===false){headers.set('Content-Range',`bytes */${bytes.byteLength}`);return new Response(null,{status:416,headers})}
   const body=part?bytes.slice(part.start,part.end+1):bytes
   headers.set('Content-Length',String(body.byteLength))
   if(part)headers.set('Content-Range',`bytes ${part.start}-${part.end}/${bytes.byteLength}`)
   return new Response(body,{status:part?206:200,headers})
  }
  if(range&&!/^bytes=(\d*)-(\d*)$/i.test(range))return new Response(null,{status:416,headers:privateHeaders})
  const response=await fetch(attachment.url,{headers:{'Accept-Encoding':'identity',...(range?{Range:range}:{})},cache:'no-store',redirect:'error',signal:AbortSignal.any([request.signal,AbortSignal.timeout(20000)])})
  if(response.status===416)return new Response(null,{status:416,headers:{...privateHeaders,...(response.headers.get('content-range')?{'Content-Range':response.headers.get('content-range')!}:{})}})
  if(!response.ok||!response.body||![200,206].includes(response.status))throw new Error('Attachment is unavailable.')
  for(const key of ['Content-Length','Content-Range','Accept-Ranges']){const value=response.headers.get(key);if(value&&!(key==='Content-Length'&&response.headers.get('content-encoding')&&response.headers.get('content-encoding')!=='identity'))headers.set(key,value)}
  if(Number(headers.get('Content-Length'))>40*1024*1024){await response.body.cancel();throw Error('Attachment is too large.')}
  return new Response(response.body,{status:response.status,headers})
 }catch{return new Response('Attachment could not be opened. Refresh the inbox and try again.',{status:403,headers:{...privateHeaders,'Content-Type':'text/plain; charset=utf-8'}})}
}
