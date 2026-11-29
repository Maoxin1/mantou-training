import {createHash,randomBytes} from 'node:crypto';
import {neon} from '@neondatabase/serverless';
import {createRemoteJWKSet,jwtVerify} from 'jose';
import {dateOK} from '../dist/journal.mjs';

const authUrl=(process.env.AUTH_URL||'').trim().replace(/\/$/,'');
const keys=authUrl?createRemoteJWKSet(new URL(authUrl+'/.well-known/jwks.json')):null;
const hash=token=>createHash('sha256').update(token).digest('hex');
const localDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'});

async function browserAccount(req){
  const token=/^Bearer (\S+)$/.exec(req.headers.authorization||'')?.[1];
  if(!token)return null;
  const origin=new URL(authUrl).origin;
  try{
    const {payload}=await jwtVerify(token,keys,{issuer:origin,audience:origin,algorithms:['EdDSA']});
    return payload.sub===req.headers['x-account-id']&&payload.role==='authenticated'&&!payload.banned&&
      typeof payload.email==='string'?payload.sub:null;
  }catch{return null;}
}

function validReading(body){
  if(!body||!Number.isSafeInteger(body.sampledAt)||Math.abs(Date.now()-body.sampledAt)>24*3600000||
     !Array.isArray(body.days)||body.days.length>7)return false;
  const through=new Date(body.sampledAt);
  const earliest=new Date(body.sampledAt-7*86400000);
  const distinct=new Set();
  for(const row of body.days){
    if(!dateOK(row?.day)||row.day<localDate.format(earliest)||row.day>=localDate.format(through)||
       !Number.isFinite(row.kcal)||row.kcal<0||row.kcal>30000||distinct.has(row.day))return false;
    distinct.add(row.day);
  }
  return true;
}

async function saveReading(req,res,sql){
  const token=/^Bearer (ae_[A-Za-z0-9_-]{43})$/.exec(req.headers.authorization||'')?.[1];
  if(!token)return res.status(401).json({error:'活动消耗配对已失效'});
  const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
  if(!validReading(body))return res.status(400).json({error:'活动消耗数据无效'});
  const sampledAt=new Date(body.sampledAt).toISOString();
  const result=await sql`
    WITH device AS (
      UPDATE public.training_activity_devices SET last_sync_at=now()
      WHERE token_hash=${hash(token)} RETURNING user_id
    ), saved AS (
      INSERT INTO public.training_activity_energy(user_id,day,kcal,sampled_at)
      SELECT device.user_id, reading.day, reading.kcal, ${sampledAt}::timestamptz
      FROM device CROSS JOIN jsonb_to_recordset(${JSON.stringify(body.days)}::jsonb) AS reading(day date,kcal numeric)
      ON CONFLICT (user_id,day) DO UPDATE SET kcal=excluded.kcal,sampled_at=excluded.sampled_at
        WHERE training_activity_energy.sampled_at<excluded.sampled_at
    )
    SELECT user_id FROM device`;
  return result.length?res.status(200).json({ok:true}):res.status(401).json({error:'活动消耗配对已失效'});
}

export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(!['GET','POST','PUT','DELETE'].includes(req.method)){
    res.setHeader('Allow','GET, POST, PUT, DELETE');
    return res.status(405).json({error:'Method not allowed'});
  }
  if(!keys||!process.env.DATABASE_URL)return res.status(503).json({error:'活动消耗同步服务尚未配置'});
  const sql=neon(process.env.DATABASE_URL);
  try{
    if(req.method==='PUT')return await saveReading(req,res,sql);
    const user=await browserAccount(req);
    if(!user)return res.status(401).json({error:'请重新登录邮箱账号'});
    if(req.method==='POST'){
      const token='ae_'+randomBytes(32).toString('base64url');
      await sql`INSERT INTO public.training_activity_devices(user_id,token_hash) VALUES(${user},${hash(token)})
        ON CONFLICT(user_id) DO UPDATE SET token_hash=excluded.token_hash,last_sync_at=NULL`;
      return res.status(200).json({token});
    }
    if(req.method==='DELETE'){
      await sql`DELETE FROM public.training_activity_devices WHERE user_id=${user}`;
      return res.status(200).json({ok:true});
    }
    const {from,to}=req.query||{};
    if(!dateOK(from)||!dateOK(to)||to<from||Date.parse(to)-Date.parse(from)>13*86400000)
      return res.status(400).json({error:'请选择有效的复盘日期'});
    const rows=await sql`
      SELECT coalesce((SELECT jsonb_agg(jsonb_build_object('day',day::text,'kcal',kcal) ORDER BY day)
        FROM public.training_activity_energy WHERE user_id=${user} AND day BETWEEN ${from} AND ${to}),'[]'::jsonb) AS days,
        (SELECT to_char(last_sync_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
          FROM public.training_activity_devices WHERE user_id=${user}) AS last_sync_at,
        EXISTS(SELECT 1 FROM public.training_activity_devices WHERE user_id=${user}) AS paired`;
    return res.status(200).json(rows[0]);
  }catch(error){
    if(error instanceof SyntaxError)return res.status(400).json({error:'请求格式无效'});
    return res.status(503).json({error:'活动消耗同步暂不可用'});
  }
}
