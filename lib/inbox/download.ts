export async function attachmentBlob(url:string){
 const response=await fetch(url,{credentials:'same-origin',cache:'no-store',redirect:'error'})
 // An expired session or provider failure must never become a downloaded "file".
 if(!response.ok||!response.headers.get('content-disposition')?.startsWith('attachment;'))throw Error('Attachment could not be downloaded. Refresh the inbox and try again.')
 const blob=await response.blob()
 if(!blob.size)throw Error('Attachment could not be downloaded. Refresh the inbox and try again.')
 return blob
}
