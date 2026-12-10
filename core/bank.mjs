import enrollmentKey from './enrollment-key.mjs';
import { fail } from './model.mjs';
const sql = (db,s,...args) => db.prepare(s).bind(...args);
const bytes = (b64) => Uint8Array.from(atob(b64.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const base64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));

export async function privateConfig(db, envConfig) {
  if (envConfig) return JSON.parse(envConfig);
  const row=await db.prepare('SELECT adminConfig FROM shopPrivateSettings WHERE id=1').first();
  return row ? JSON.parse(row.adminConfig) : null;
}
export async function enroll(db,req,ticket) {
  const [payload, signature] = String(ticket).split('.');
  const key = await crypto.subtle.importKey('jwk',enrollmentKey,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
  let valid=false;
  try { valid=await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,bytes(signature),new TextEncoder().encode(payload)); } catch {}
  if (!valid) fail('Liên kết kích hoạt không hợp lệ.',403);
  const config=JSON.parse(new TextDecoder().decode(bytes(payload)));
  if (!req.headers.get('oai-authenticated-user-id') || req.headers.get('oai-authenticated-user-email')?.toLowerCase()!==config.email) fail('Hãy mở liên kết bằng đúng tài khoản ChatGPT đã đăng ký quản trị.',403);
  config.key=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
  await sql(db,`INSERT INTO shopPrivateSettings(id,adminConfig) VALUES(1,?)
    ON CONFLICT(id) DO UPDATE SET adminConfig=json_set(shopPrivateSettings.adminConfig,'$.hash',?,'$.email',?)
    WHERE json_extract(shopPrivateSettings.adminConfig,'$.hash') IS NULL`,JSON.stringify(config),config.hash,config.email).run();
  await db.prepare("INSERT OR IGNORE INTO members(id,username,name,password) VALUES('configured-shop-admin','vinhdo0201','vinhdo0201','')").run();
}
async function encryptionKey(config) {
  const raw=Uint8Array.from(config.key.match(/../g),h=>parseInt(h,16));
  return crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
}
export async function bankSettings(db,config,withToken=false) {
  const row=await db.prepare('SELECT bankConfig FROM shopPrivateSettings WHERE id=1').first();
  if (!row?.bankConfig || !config?.key) return null;
  const {bank,account,iv,cipher}=JSON.parse(row.bankConfig);
  if (!withToken) return {bank,account};
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(iv)},await encryptionKey(config),bytes(cipher));
  return {bank,account,token:new TextDecoder().decode(raw)};
}
async function sepayList(bank,params,fetcher,resource='transactions') {
  const url=new URL('https://userapi.sepay.vn/v2/'+resource);
  for(const [k,v] of Object.entries(params)) url.searchParams.set(k,String(v));
  let data;
  try {
    const r=await fetcher(url,{headers:{Authorization:'Bearer '+bank.token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)});
    if (r.ok) data=await r.json();
  } catch {}
  if (data?.status!=='success'||!Array.isArray(data.data)) fail('Chưa đọc được giao dịch SePay. Kiểm tra token và quyền đọc giao dịch rồi thử lại.',503);
  return data.data;
}
export async function saveBank(db,config,b,fetcher=fetch) {
  if (!config?.key) {
    const key=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
    await sql(db,'INSERT OR IGNORE INTO shopPrivateSettings(id,adminConfig) VALUES(1,?)',JSON.stringify({key})).run();
    config=await privateConfig(db);
  }
  const bank=String(b.bank||'').trim(), account=String(b.account||'').trim(), token=String(b.token||'').trim();
  if(!/^[a-z0-9]{2,30}$/i.test(bank)||!/^[a-z0-9]{4,32}$/i.test(account)||token.length<12||token.length>2048) fail('Kiểm tra mã ngân hàng, số tài khoản và token.');
  const accounts=await sepayList({token},{q:account,active:'true',per_page:100},fetcher,'bank-accounts');
  if(!accounts.some(a=>a.account_number===account && String(a.bank_short_name).toLowerCase()===bank.toLowerCase()))
    fail('Tài khoản nhận hoặc mã ngân hàng chưa khớp với tài khoản đã liên kết SePay.',409);
  await sepayList({token},{per_page:1},fetcher);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},await encryptionKey(config),new TextEncoder().encode(token));
  const settings=JSON.stringify({bank,account,iv:base64(iv),cipher:base64(cipher)});
  await sql(db,'INSERT INTO shopPrivateSettings(id,adminConfig,bankConfig) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET bankConfig=excluded.bankConfig',JSON.stringify(config),settings).run();
}
// Match an incoming bank record to exactly one server-issued payment reference.
export async function reconcile(db,config,member,fetcher=fetch) {
  const bank=await bankSettings(db,config,true);
  if(!bank) return;
  const pending=(await sql(db,"SELECT * FROM topups WHERE member=? AND status='pending' ORDER BY createdAt",member).all()).results;
  if (!pending.length) return;
  const now=Date.now();
  const lease=await sql(db,'INSERT INTO walletChecks(member,nextCheck) VALUES(?,?) ON CONFLICT(member) DO UPDATE SET nextCheck=excluded.nextCheck WHERE nextCheck<=?',member,now+15000,now).run();
  if (!lease.meta.changes) return;
  for(const row of pending) {
    const items=await sepayList(bank,{q:row.code,amount_in_min:row.amount,amount_in_max:row.amount},fetcher);
    const tx=items.find(t=>typeof t.id==='string' && t.id && t.transfer_type==='in' && Number(t.amount_in)===row.amount && Number(t.amount_out)===0 && t.account_number===row.account && String(t.bank_brand_name).toLowerCase()===row.bank.toLowerCase() && (String(t.code).toUpperCase()===row.code || String(t.transaction_content).toUpperCase().split(/[^A-Z0-9]+/).includes(row.code)));
    if (!tx) continue;
    const at=new Date().toISOString();
    await db.batch([
      sql(db,"INSERT OR IGNORE INTO bankReceipts(transactionId,topup) SELECT ?,id FROM topups WHERE id=? AND status='pending'",tx.id,row.id),
      sql(db,"INSERT OR IGNORE INTO walletEntries(reference,member,amount,label,createdAt) SELECT 'nap-'||t.id,t.member,t.amount,'Nạp qua ngân hàng · '||t.code,? FROM topups t JOIN bankReceipts r ON r.topup=t.id WHERE t.id=? AND r.transactionId=? AND t.status='pending'",at,row.id,tx.id),
      sql(db,"UPDATE topups SET status='approved',reviewedBy='SePay',reviewedAt=? WHERE id=? AND EXISTS(SELECT 1 FROM bankReceipts WHERE topup=? AND transactionId=?)",at,row.id,row.id,tx.id),
    ]);
  }
}
