'use client'
import type {MailAccount} from '@/lib/inbox/accounts'
import {useState} from 'react'
import {Download,ExternalLink,FileText,LoaderCircle} from 'lucide-react'
import {isPreviewImage,type InboxAttachment,type InboxEmail,type MailDirection} from '@/lib/inbox/types'
import {attachmentMime,attachmentFilename} from '@/lib/inbox/attachment-file'
import {attachmentBlob} from '@/lib/inbox/download'
import {useFounderLanguage} from './language'
import s from '@/components/workspace/workspace.module.css'

function Attachment({attachment,emailId,direction,account}:{account:MailAccount;attachment:InboxAttachment;emailId:string;direction:MailDirection}){
 const {t}=useFounderLanguage(),[failed,setFailed]=useState(false),[downloading,setDownloading]=useState(false),[error,setError]=useState('')
 const url=`/api/inbox/${emailId}/attachments/${attachment.id}?direction=${direction}&account=${account}`
 const mime=attachmentMime(attachment),image=isPreviewImage(mime),view=image||mime==='application/pdf'
 async function download(){
  if(downloading)return
  setDownloading(true);setError('')
  try{
   const blob=await attachmentBlob(url),objectUrl=URL.createObjectURL(blob),link=document.createElement('a')
   link.href=objectUrl;link.download=attachmentFilename(attachment.filename);document.body.appendChild(link);link.click();link.remove()
   // Give mobile Safari time to consume the blob before releasing it.
   setTimeout(()=>URL.revokeObjectURL(objectUrl),60000)
  }catch{setError('Attachment could not be downloaded. Refresh the inbox and try again.')}
  finally{setDownloading(false)}
 }
 return <div className="min-w-0 overflow-hidden rounded-lg border border-white/10">
  {image&&!failed?<a href={url+'&preview=1'} target="_blank" rel="noopener noreferrer"><img src={attachment.preview_url||url+'&preview=1'} referrerPolicy="no-referrer" loading="lazy" alt={attachment.filename||t('Attached image')} onError={()=>setFailed(true)} className="w-full max-h-44 object-contain bg-white/[.03]"/></a>:<div className="p-4 text-white/45"><FileText size={24}/></div>}
  <div className="p-4"><p className="text-sm [overflow-wrap:anywhere]">{attachment.filename||t('Attachment')}</p><p className={`${s.notice} mt-1`}>{Math.ceil(attachment.size/1024)} KB</p>
   <div className="flex flex-wrap gap-3 mt-3">{view&&<a href={url+'&preview=1'} target="_blank" rel="noopener noreferrer" className={s.secondary}><ExternalLink size={14}/>{t('View attachment')}</a>}
    <button type="button" onClick={()=>void download()} disabled={downloading} className={s.secondary}>{downloading?<LoaderCircle size={14} className="animate-spin"/>:<Download size={14}/>} {t(downloading?'Downloading…':'Download')}</button></div>
   {error&&<p role="alert" className="mt-3 text-sm text-red-400">{t(error)}</p>}
  </div>
 </div>
}
export function InboxAttachments({email}:{email:InboxEmail}){
 const {t}=useFounderLanguage(),[external,setExternal]=useState(false)
 return <>{email.attachments.length>0&&<section className="mt-5 border-t border-white/10 pt-4"><h3 className="text-sm mb-3">{t('Attachments')} ({email.attachments.length})</h3><div className="grid sm:grid-cols-2 gap-4 items-start">{email.attachments.map(attachment=><Attachment account={email.mail_account||'support'} key={attachment.id} emailId={email.id} direction={email.direction||'inbound'} attachment={attachment}/>)}</div></section>}
  {Boolean(email.external_images?.length)&&<section className="mt-6"><button type="button" className={s.secondary} onClick={()=>setExternal(value=>!value)}>{t(external?'Hide external images':'Show external images')}</button>{external&&<div className="grid gap-4 mt-4">{email.external_images?.map((url,index)=><img key={url} src={url} referrerPolicy="no-referrer" loading="lazy" alt={t('Email image')+' '+(index+1)} className="max-w-full max-h-[480px] object-contain"/>)}</div>}</section>}
 </>
}
