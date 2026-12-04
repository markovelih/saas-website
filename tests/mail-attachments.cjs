const assert=require('node:assert/strict'),{PDFDocument}=require('pdf-lib'),makeDb=require('./helpers/support-mail-db.cjs'),loader=require('./helpers/load-typescript.cjs')
const db=makeDb(),emailId='00000000-0000-4000-8000-000000000011',attachmentId='00000000-0000-4000-8000-000000000012'
let authorized=true,recipient='ceo_artem@koryx.ca',cdn='cdn.resend.app',providerReads=0,pdf,cdnRequests=[]
const load=loader({'@/lib/supabase/admin':{founderClient:async()=>{if(!authorized)throw Error('Unauthorized');return {supabase:db,user:{id:'founder'}}}}})
const mail=load('lib/inbox/server.ts'),files=load('lib/inbox/attachment-file.ts'),{GET}=load('app/api/inbox/[id]/attachments/[attachmentId]/route.ts'),{attachmentBlob}=load('lib/inbox/download.ts')
const filename='Christmas market квиток.pdf',originalFetch=global.fetch,oldKey=process.env.RESEND_INBOUND_API_KEY
const url=`https://koryx.ca/api/inbox/${emailId}/attachments/${attachmentId}?account=ceo`,params={params:Promise.resolve({id:emailId,attachmentId})}
function mockFetch(url,options){
 const address=new URL(String(url))
 if(address.hostname==='api.resend.com'){
  assert.equal(options.headers.Authorization,'Bearer test-only')
  if(address.pathname.endsWith('/attachments/'+attachmentId)){providerReads++;return Response.json({id:attachmentId,filename,size:pdf.length,content_type:'application/pdf',download_url:`https://${cdn}/ticket?signature=fresh-${providerReads}`})}
  if(address.pathname.endsWith('/attachments'))return Response.json({data:[{id:attachmentId,filename,size:pdf.length,content_type:'application/pdf',download_url:`https://${cdn}/ticket?signature=list`}],has_more:false})
  return Response.json({id:emailId,from:'Tickets <tickets@example.com>',to:[recipient],subject:'Receipt',created_at:'2026-12-03T12:00:00Z',text:'Your tickets are attached.'})
 }
 assert(['cdn.resend.app','inbound-cdn.resend.com'].includes(address.hostname),'Never fetch an unverified host')
 cdnRequests.push(options)
 if(options.headers?.Range)return Promise.resolve(new Response(pdf.slice(0,10),{status:206,headers:{'Content-Range':`bytes 0-9/${pdf.length}`,'Content-Length':'10','Accept-Ranges':'bytes'}}))
 return Promise.resolve(new Response(pdf,{headers:{'Content-Length':String(pdf.length)}}))
}
;(async()=>{
 const doc=await PDFDocument.create();doc.addPage([300,400]).drawText('Test receipt - not a real ticket');pdf=await doc.save()
 process.env.RESEND_INBOUND_API_KEY='test-only';global.fetch=mockFetch
 for(const [direction,host] of [['inbound','cdn.resend.app'],['outbound','cdn.resend.app'],['inbound','inbound-cdn.resend.com'],['outbound','outbound-cdn.resend.com']])assert.equal(new URL(files.verifiedAttachmentUrl('https://'+host+'/x',direction)).hostname,host)
 for(const bad of ['http://cdn.resend.app/x','https://cdn.resend.app.evil.test/x','https://cdn.resend.app:444/x','https://inbound-cdn.resend.com@evil.test/x','https://127.0.0.1/x','https://outbound-cdn.resend.com/x'])assert.throws(()=>files.verifiedAttachmentUrl(bad,'inbound'))
 let response=await GET(new Request(url+'&preview=1'),params)
 assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'application/pdf');assert(response.headers.get('content-disposition').startsWith('inline;'))
 assert(!response.headers.get('content-security-policy').includes('sandbox'),'Native PDF viewers must not be blocked by document sandbox')
 assert.deepEqual(new Uint8Array(await response.arrayBuffer()),pdf)
 response=await GET(new Request(url),params);assert.equal(response.headers.get('content-type'),'application/pdf')
 assert(response.headers.get('content-disposition').includes('filename="Christmas market ______.pdf"'));assert(response.headers.get('content-disposition').includes('filename*=UTF-8'))
 const downloaded=await response.arrayBuffer();assert.deepEqual(new Uint8Array(downloaded),pdf);assert.equal((await PDFDocument.load(downloaded)).getPageCount(),1)
 response=await GET(new Request(url+'&preview=1',{headers:{Range:'bytes=0-9'}}),params);assert.equal(response.status,206);assert.equal(response.headers.get('content-range'),`bytes 0-9/${pdf.length}`);assert.equal((await response.arrayBuffer()).byteLength,10)
 assert.equal(cdnRequests.at(-1).headers.Range,'bytes=0-9');assert.equal(cdnRequests.at(-1).headers['Accept-Encoding'],'identity')
 const before=cdnRequests.length;cdn='evil.test';response=await GET(new Request(url),params);assert.equal(response.status,403);assert.equal(cdnRequests.length,before);assert(!response.headers.has('content-disposition'));cdn='cdn.resend.app'
 recipient='support@koryx.ca';response=await GET(new Request(url),params);assert.equal(response.status,403);assert.equal(cdnRequests.length,before);recipient='ceo_artem@koryx.ca'
 const email=await mail.readInboxEmail(emailId,true,'inbound',false,'ceo');assert(!email.archive_error);assert.equal(db.objects.size,1,'Current CDN files must archive privately')
 const reads=providerReads;response=await GET(new Request(url+'&preview=1',{headers:{Range:'bytes=-20'}}),params);assert.equal(response.status,206);assert.equal(providerReads,reads);assert.deepEqual(new Uint8Array(await response.arrayBuffer()),pdf.slice(-20))
 response=await GET(new Request(url,{headers:{Range:'bytes=9999999-'}}),params);assert.equal(response.status,416)
 db.objects.clear();response=await GET(new Request(url),params);assert.equal(response.status,200);assert(providerReads>reads,'Recover unavailable private copies using a fresh provider URL')
 authorized=false;const count=providerReads;response=await GET(new Request(url),params);assert.equal(response.status,403);assert.equal(providerReads,count);authorized=true
 assert.equal(files.attachmentMime({filename:'receipt.PDF',content_type:'application/octet-stream'}),'application/pdf')
 assert.equal(files.attachmentMime({filename:'pass.pkpass',content_type:'application/vnd.apple.pkpass'}),'application/vnd.apple.pkpass')
 for(const type of ['text/html','image/svg+xml','application/javascript'])assert.equal(files.attachmentMime({filename:'x',content_type:type}),'application/octet-stream')
 assert(!files.attachmentDisposition('bad\r\n"name.pdf',false).includes('\r'))
 for(const result of [new Response('Attachment is unavailable.',{status:403}),new Response('<html>Login</html>',{headers:{'Content-Type':'text/html'}})]){global.fetch=async()=>result;await assert.rejects(()=>attachmentBlob('/file'),/could not be downloaded/)}
 global.fetch=async()=>new Response(pdf,{headers:{'Content-Disposition':'attachment; filename="receipt.pdf"','Content-Type':'application/pdf'}})
 assert.deepEqual(new Uint8Array(await (await attachmentBlob('/file')).arrayBuffer()),pdf)
 console.log('Mail attachment regression checks passed: valid PDF bytes, current/legacy CDN validation, fresh URLs, CEO mailbox isolation, private archive recovery, mobile filenames/MIME, byte ranges and no error-file downloads. No live mail read or sent.')
})().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>{global.fetch=originalFetch;if(oldKey===undefined)delete process.env.RESEND_INBOUND_API_KEY;else process.env.RESEND_INBOUND_API_KEY=oldKey})
