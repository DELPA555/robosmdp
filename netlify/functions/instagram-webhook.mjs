import crypto from 'node:crypto';

export const config = { path: '/api/instagram-webhook' };
const env = k => globalThis.Netlify?.env?.get(k) || process.env[k];
const reply = (body, status=200) => new Response(body,{status,headers:{'cache-control':'no-store','content-type':'text/plain; charset=utf-8'}});
export function safeEqual(a,b) {
  const x=Buffer.from(a || ''),y=Buffer.from(b || '');
  return x.length===y.length && crypto.timingSafeEqual(x,y);
}
export function validSignature(raw,signature,secret) {
  if (!secret || !/^sha256=[a-f0-9]{64}$/.test(signature || '')) return false;
  return safeEqual(signature,'sha256='+crypto.createHmac('sha256',secret).update(raw).digest('hex'));
}
export function extractMessages(payload,account) {
  if (payload?.object!=='instagram' || !account || !Array.isArray(payload.entry)) return [];
  const out=[];
  for (const entry of payload.entry) {
    if (String(entry?.id)!==account || !Array.isArray(entry.messaging)) continue;
    for (const event of entry.messaging) {
      const m=event?.message;
      if (!m || m.is_echo || m.is_deleted || m.is_unsupported || String(event.recipient?.id)!==account) continue;
      if (typeof m.mid!=='string' || !m.mid || m.mid.length>512 || typeof event.sender?.id!=='string' || event.sender.id===account) continue;
      const attachments=(Array.isArray(m.attachments)?m.attachments:[]).slice(0,10).flatMap(a=>{
        const url=a?.payload?.url;
        if (!['image','video','audio','file','share','ig_reel','story_mention'].includes(a?.type) || typeof url!=='string' || url.length>4096) return [];
        try { if(new URL(url).protocol!=='https:') return []; } catch { return []; }
        return [{type:a.type,url}];
      });
      const text=typeof m.text==='string'?m.text.slice(0,12000):'';
      if(!text && !attachments.length) continue;
      const id=crypto.createHash('sha256').update(account+'\n'+m.mid).digest('hex');
      out.push({id,mid:m.mid,sender:event.sender.id,account,text,attachments,eventTime:Number.isFinite(event.timestamp)?event.timestamp:null});
    }
  }
  return out;
}
let db;
async function getDb() {
  if(db) return db;
  const {initializeApp,getApps,cert}=await import('firebase-admin/app');
  const {getFirestore}=await import('firebase-admin/firestore');
  if(!getApps().length) initializeApp({credential:cert(JSON.parse(env('FIREBASE_SERVICE_ACCOUNT')))});
  db=getFirestore(); return db;
}
export default async function handler(req) {
  if(env('INSTAGRAM_INBOX_ENABLED')!=='true') return reply('Not configured',503);
  const verify=env('INSTAGRAM_WEBHOOK_VERIFY_TOKEN'),secret=env('INSTAGRAM_APP_SECRET'),account=env('INSTAGRAM_ACCOUNT_ID');
  if(!verify || !secret || !account || !env('FIREBASE_SERVICE_ACCOUNT')) return reply('Not configured',503);
  if(req.method==='GET') {
    const p=new URL(req.url).searchParams;
    return p.get('hub.mode')==='subscribe' && safeEqual(p.get('hub.verify_token'),verify) && p.has('hub.challenge')
      ? reply(p.get('hub.challenge')) : reply('Forbidden',403);
  }
  if(req.method!=='POST') return reply('Method not allowed',405);
  const raw=Buffer.from(await req.arrayBuffer());
  if(raw.length>1024*1024) return reply('Too large',413);
  if(!validSignature(raw,req.headers.get('x-hub-signature-256'),secret)) return reply('Forbidden',403);
  let payload;
  try { payload=JSON.parse(raw.toString('utf8')); } catch { return reply('Bad request',400); }
  const messages=extractMessages(payload,account);
  try {
    if(messages.length) {
      const store=await getDb();
      // This collection is intentionally absent from public Firestore rules.
      // Never publish these messages or attachment URLs directly.
      for(const message of messages) {
        const {id,...data}=message;
        const ref=store.collection('instagram_inbox_private').doc(id);
        await store.runTransaction(async tx=>{
          if((await tx.get(ref)).exists) return;
          const now=new Date();
          tx.create(ref,{...data,status:'pending_review',receivedAt:now,expiresAt:new Date(now.getTime()+7*86400000)});
        });
      }
    }
    return reply('EVENT_RECEIVED');
  } catch {
    // Do not log request bodies, sender identifiers, URLs or secrets.
    console.error('Instagram inbox: storage failure');
    return reply('Temporary failure',503);
  }
}
