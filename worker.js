const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type, Authorization", "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS" };
const json = (data, status=200) => new Response(JSON.stringify(data), {status, headers:{...cors,"Content-Type":"application/json; charset=utf-8"}});
const fail = (message,status=400) => json({error:message},status);
const now = () => new Date().toISOString();
const enc = new TextEncoder();
function b64(bytes){return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}
async function sign(payload, secret){const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);const body=b64(enc.encode(JSON.stringify(payload)));const sig=b64(await crypto.subtle.sign("HMAC",key,enc.encode(body)));return body+"."+sig}
async function verify(token,secret){try{const [body,sig]=token.split(".");const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);const expected=b64(await crypto.subtle.sign("HMAC",key,enc.encode(body)));if(sig!==expected)return null;const p=JSON.parse(atob(body.replace(/-/g,"+").replace(/_/g,"/")));return p.exp>Date.now()?p:null}catch{return null}}
async function admin(req,env){const h=req.headers.get("Authorization")||"";if(!h.startsWith("Bearer "))return false;const p=await verify(h.slice(7),env.ADMIN_TOKEN_SECRET);return !!p?.admin&&p.email===String(env.OWNER_EMAIL||"").toLowerCase()}
async function body(req){try{return await req.json()}catch{return null}}
function safeFileName(name){return (name||"file").normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g,"_").slice(-90)}
export default {
 async fetch(req,env){
  if(req.method==="OPTIONS")return new Response(null,{headers:cors});
  const u=new URL(req.url),p=u.pathname;
  try{
   if(p==="/api/health")return json({ok:true,service:"SAMEN STUDIO API"});
   if(p==="/api/admin/login"&&req.method==="POST"){
    const b=await body(req),email=String(b?.email||"").trim().toLowerCase();
    if(!email||!b?.password||!env.OWNER_EMAIL||!env.ADMIN_PASSWORD||!env.ADMIN_TOKEN_SECRET)return fail("تنظیمات ورود مدیر کامل نیست.",503);
    if(email!==String(env.OWNER_EMAIL).trim().toLowerCase()||b.password!==env.ADMIN_PASSWORD)return fail("ایمیل یا رمز عبور نادرست است.",401);
    const token=await sign({admin:true,email,exp:Date.now()+8*60*60*1000},env.ADMIN_TOKEN_SECRET);
    return json({token,role:"owner"});
   }
   if(p==="/api/projects"&&req.method==="GET"){const {results}=await env.DB.prepare("SELECT id,title,description,status,category,url,media_url,media_type,created_at FROM projects ORDER BY id DESC").all();return json({projects:results})}
   if(p==="/api/settings"&&req.method==="GET"){const {results}=await env.DB.prepare("SELECT setting_key,setting_value FROM settings").all();return json({settings:Object.fromEntries(results.map(x=>[x.setting_key,x.setting_value]))})}
   if(p==="/api/contact"&&req.method==="POST"){const b=await body(req);if(!b?.name||!b?.contact||!b?.message)return fail("لطفاً همه فیلدهای ضروری را تکمیل کنید.");if(String(b.message).length>3000)return fail("متن پیام بیش از حد طولانی است.");await env.DB.prepare("INSERT INTO contacts(name,contact,kind,message,created_at) VALUES(?,?,?,?,?)").bind(String(b.name).slice(0,80),String(b.contact).slice(0,120),String(b.kind||"سایر").slice(0,60),String(b.message).slice(0,3000),now()).run();return json({ok:true})}
   if(p.startsWith("/api/chat/")&&req.method==="GET"){const id=decodeURIComponent(p.slice(10));if(!/^[a-zA-Z0-9-]{10,80}$/.test(id))return fail("شناسه گفت‌وگو نامعتبر است.");const {results}=await env.DB.prepare("SELECT sender,message,created_at FROM chat_messages WHERE chat_id=? ORDER BY id ASC LIMIT 150").bind(id).all();return json({messages:results})}
   if(p==="/api/chat"&&req.method==="POST"){const b=await body(req);if(!b?.chat_id||!b?.message||String(b.message).length>1500)return fail("پیام نامعتبر است.");const id=String(b.chat_id);if(!/^[a-zA-Z0-9-]{10,80}$/.test(id))return fail("شناسه گفت‌وگو نامعتبر است.");if(b.sender==="admin"&&!await admin(req,env))return fail("دسترسی مدیر لازم است.",401);const sender=b.sender==="admin"?"admin":"visitor";await env.DB.prepare("INSERT INTO chat_messages(chat_id,sender,message,created_at) VALUES(?,?,?,?)").bind(id,sender,String(b.message).slice(0,1500),now()).run();return json({ok:true})}
   if(p.startsWith("/api/admin/")){
    if(!await admin(req,env))return fail("ابتدا با حساب رئیس سایت وارد شوید.",401);
    if(p==="/api/admin/projects"&&req.method==="GET"){const {results}=await env.DB.prepare("SELECT * FROM projects ORDER BY id DESC").all();return json({projects:results})}
    if(p==="/api/admin/projects"&&req.method==="POST"){const b=await body(req);if(!b?.title||!b?.description)return fail("عنوان و توضیحات الزامی است.");const status=b.status==="ongoing"?"ongoing":"completed";const r=await env.DB.prepare("INSERT INTO projects(title,description,status,category,url,media_url,media_type,created_at) VALUES(?,?,?,?,?,?,?,?)").bind(String(b.title).slice(0,120),String(b.description).slice(0,3000),status,String(b.category||"").slice(0,50),String(b.url||"").slice(0,500),String(b.media_url||"").slice(0,1000),String(b.media_type||"").slice(0,100),now()).run();return json({ok:true,id:r.meta.last_row_id})}
    if(p.startsWith("/api/admin/projects/")&&req.method==="DELETE"){const id=Number(p.split("/").pop());if(!Number.isInteger(id))return fail("شناسه نامعتبر است.");await env.DB.prepare("DELETE FROM projects WHERE id=?").bind(id).run();return json({ok:true})}
    if(p==="/api/admin/upload"&&req.method==="POST"){if(!env.MEDIA)return fail("فضای ذخیره‌سازی R2 متصل نشده است.",503);const form=await req.formData(),file=form.get("file");if(!file||typeof file==="string")return fail("فایلی انتخاب نشده است.");if(file.size>80*1024*1024)return fail("حداکثر حجم هر فایل ۸۰ مگابایت است.");if(!/^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm))$/.test(file.type))return fail("این نوع فایل پشتیبانی نمی‌شود.");const key=Date.now()+"-"+crypto.randomUUID()+"-"+safeFileName(file.name);await env.MEDIA.put(key,file.stream(),{httpMetadata:{contentType:file.type}});return json({ok:true,url:env.MEDIA_PUBLIC_URL.replace(/\/$/,"")+"/"+key})}
    if(p==="/api/admin/contacts"&&req.method==="GET"){const {results}=await env.DB.prepare("SELECT * FROM contacts ORDER BY id DESC LIMIT 200").all();return json({contacts:results})}
    if(p==="/api/admin/chats"&&req.method==="GET"){const {results}=await env.DB.prepare("SELECT chat_id,MAX(id) AS last_id,MAX(created_at) AS updated_at FROM chat_messages GROUP BY chat_id ORDER BY last_id DESC LIMIT 100").all();for(const x of results){const row=await env.DB.prepare("SELECT message FROM chat_messages WHERE id=?").bind(x.last_id).first();x.last_message=row?.message||""}return json({chats:results})}
    if(p==="/api/admin/settings"&&req.method==="PUT"){const b=await body(req);for(const k of ["telegram","messenger","email","social"]){const v=String(b?.[k]||"").slice(0,500);await env.DB.prepare("INSERT INTO settings(setting_key,setting_value) VALUES(?,?) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value").bind(k,v).run()}return json({ok:true})}
   }
   // TrendAI: read-only public Aparat trends proxy. Existing SAMEN STUDIO routes remain unchanged.
   if(p==="/api/trendai/aparat/trends"&&req.method==="GET"){
    const category=u.searchParams.get("category")||"mostviewed";
    const page=Number(u.searchParams.get("page")||"1");
    const limit=Number(u.searchParams.get("limit")||"30");
    if(!/^[a-zA-Z0-9_-]{1,80}$/.test(category))return fail("دسته‌بندی نامعتبر است.");
    if(!Number.isInteger(page)||page<1||page>100||!Number.isInteger(limit)||limit<1||limit>40)return fail("شماره صفحه یا تعداد نتایج نامعتبر است.");
    const upstream="https://www.aparat.com/etc/api/videoByCat/cat/"+encodeURIComponent(category)+"?page="+page+"&perpage="+limit;
    try{
     const response=await fetch(upstream,{headers:{"Accept":"application/json, text/plain, */*","Referer":"https://www.aparat.com/","User-Agent":"Mozilla/5.0 (compatible; TrendAI/0.1)"}});
     if(!response.ok)return fail("Aparat upstream returned HTTP "+response.status,502);
     let data;try{data=await response.json()}catch{return fail("Aparat returned a non-JSON response.",502)}
     return json({source:"aparat",category,page,limit,fetched_at:now(),data,notice:"Unofficial public Aparat endpoint; upstream schema and availability may change."});
    }catch(e){return fail("اتصال به آپارات برقرار نشد.",502)}
   }
   return fail("مسیر پیدا نشد.",404);
  }catch(e){return fail("خطای داخلی سرویس: "+(env.DEBUG==="true"?e.message:"لطفاً بعداً دوباره تلاش کنید."),500)}
 }
};