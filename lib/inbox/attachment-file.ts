import {isPreviewImage,type MailDirection} from './types'

// Resend's current CDN and its original direction-specific hosts. No arbitrary redirects or subdomains.
export function verifiedAttachmentUrl(value:string,direction:MailDirection){
 const url=new URL(value)
 const hosts=['cdn.resend.app',`${direction==='inbound'?'inbound':'outbound'}-cdn.resend.com`]
 if(url.protocol!=='https:'||url.username||url.password||url.port||!hosts.includes(url.hostname))throw Error('Attachment link could not be verified.')
 return url.toString()
}
export function attachmentMime(file:{content_type:string;filename:string}){
 const mime=(file.content_type||'').split(';')[0].trim().toLowerCase()
 if((!mime||mime==='application/octet-stream')&&/\.pdf$/i.test(file.filename))return 'application/pdf'
 if(isPreviewImage(mime)||mime==='application/pdf'||mime==='application/vnd.apple.pkpass')return mime
 return 'application/octet-stream'
}
export function attachmentFilename(value:string){
 return (value||'attachment').replace(/[\x00-\x1f\x7f/\\]/g,'_').slice(0,240)||'attachment'
}
export function attachmentDisposition(filename:string,inline:boolean){
 const name=attachmentFilename(filename)
 const fallback=name.replace(/[^\x20-\x7e]|[";%]/g,'_')
 const encoded=encodeURIComponent(name).replace(/['()*]/g,char=>'%'+char.charCodeAt(0).toString(16).toUpperCase())
 return `${inline?'inline':'attachment'}; filename="${fallback}"; filename*=UTF-8''${encoded}`
}
export function attachmentRange(value:string|null,size:number){
 if(!value)return null
 const match=/^bytes=(\d*)-(\d*)$/i.exec(value)
 if(!match||(!match[1]&&!match[2])||!size)return false
 const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2])),end=match[1]?(match[2]?Math.min(Number(match[2]),size-1):size-1):size-1
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start||(!match[1]&&Number(match[2])===0))return false
 return {start,end}
}
