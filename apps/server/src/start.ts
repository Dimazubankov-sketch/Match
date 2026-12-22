import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import rateLimit from '@fastify/rate-limit'
import serve from '@fastify/static'
import {resolve} from 'node:path'
import {readFileSync} from 'node:fs'
import {randomUUID,randomBytes} from 'node:crypto'
import {PGlite} from '@electric-sql/pglite'
import {drizzle} from 'drizzle-orm/pglite'
import {eq,inArray} from 'drizzle-orm'
import {users,mailAccounts,blobs} from './db/schema.js'
import {VibexService} from './services/vibex.js'
import {vibexRoutes} from './routes/vibex.js'
const pg=new PGlite(process.env.MATCH_DATA||'./match-data')
if(!(await pg.query("select to_regclass('public.users') as t")).rows[0].t)
 await pg.exec('BEGIN;'+readFileSync('schema.sql','utf8')+';COMMIT;')
const db=drizzle(pg)
const streams=new Set<any>()
const events={
 toUser(id,event){for(const s of streams)if(s.id===id)s.send(event)},
 toAll(event){for(const s of streams)s.send(event)},
 isOnline(id){return [...streams].some(s=>s.id===id)},
 subscribeVibex(id,browser,sid,send,end){
 const entry={id,browser,sid,send,end};streams.add(entry);return ()=>streams.delete(entry)
 },
 subscribe(){return ()=>{}}
}
const storage={
 async put(input,tx=db){const key=randomUUID();await tx.insert(blobs).values({...input,key,sizeBytes:input.data.length});return key},
 async get(key,tx=db){const [row]=await tx.select().from(blobs).where(eq(blobs.key,key));return row&&{...row,data:Buffer.from(row.data)}},
 async delete(keys,tx=db){if(keys.length)await tx.delete(blobs).where(inArray(blobs.key,keys))},
 async copy(key,ownerUserId,tx=db){const row=await this.get(key,tx);return this.put({...row,ownerUserId},tx)}
}
const ctx={db,events,blobs:storage,now:()=>new Date(),config:{rateLimitScale:1,mailDomain:'match.invalid',accessTokenTtlSeconds:900},translator:{async translate(){return null}}}
const vibex=new VibexService(ctx)
async function profile(firstName:string){
 const id=randomUUID(),localPart='m'+id.replaceAll('-','').slice(0,10)
 await db.transaction(async tx=>{
 await tx.insert(users).values({id,firstName,lastName:'',birthDate:'2000-01-01',country:'RU',language:'ru',phone:id,passwordHash:'disabled'})
 await tx.insert(mailAccounts).values({userId:id,localPart,domain:'match.invalid',address:localPart+'@match.invalid'})
 })
 await vibex.ensureProfile(id)
 return id
}
if(!(await db.select().from(users).limit(1)).length){
 for(const [name,text] of [['Вова','Собираю первого робота в гараже. Кто шарит в электронике?'],['Лера','Тула, кто завтра на фотопрогулку? Беру плёнку и термос.'],['Алан','Привет, это Match! Напиши в комментариях, над чем сейчас работаешь.']]){
 await vibex.createPost(await profile(name),{text,mediaIds:[]})
 }
}
const app=Fastify()
await app.register(cookie)
await app.register(rateLimit,{global:false})
app.decorate('ctx',ctx)
app.decorate('services',{vibex})
app.decorate('demo',{
 async list(browser){
 if(!browser)return []
 return (await pg.query(`select s.id as "sessionId",profile as "profileId",expires as "expiresAt",first_name as "firstName",last_name as "lastName",trim(first_name||' '||last_name) as name,avatar_version as "avatarVersion",address,false as own from demo_sessions s join vibex_profiles p on p.user_id=s.profile join mail_accounts m on m.user_id=s.profile where browser=$1 and expires>now() order by expires`,[browser])).rows
 },
 async create(req,reply,name){
 const browser=req.cookies.match_demo||randomBytes(32).toString('hex')
 if((await this.list(browser)).length>=8)return reply.code(400).send({error:'Profile limit'})
 const id=await profile(name||'Гость '+randomBytes(2).toString('hex'))
 await pg.query('insert into demo_sessions(browser,profile) values ($1,$2)',[browser,id])
 reply.setCookie('match_demo',browser,{path:'/',httpOnly:true,sameSite:'strict',maxAge:2592000,secure:process.env.HTTPS==='1'})
 return (await this.list(browser)).find(p=>p.profileId===id)
 },
 async remove(browser,sid){
 await pg.query('delete from demo_sessions where browser=$1 and id=$2',[browser,sid])
 for(const s of streams)if(s.sid===sid&&s.browser===browser){s.end();streams.delete(s)}
 return {ok:true}
 }
})
app.setErrorHandler((e,req,reply)=>{
 const status=e.status||e.statusCode||(e.name==='ZodError'?400:500)
 if(status>=500)console.error(e)
 reply.code(status).send({error:{code:e.code||'invalid_request',message:status>=500?'Server error':e.message,...e.options}})
})
await app.register(vibexRoutes,{prefix:'/api/vibex'})
await app.register(serve,{root:resolve('dist')})
app.get("/u/:handle", async (req,reply)=>reply.sendFile("index.html"))
console.log(await app.listen({port:Number(process.env.PORT||3000),host:process.env.HOST||'127.0.0.1'}))
