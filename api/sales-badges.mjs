import { createClient } from '@supabase/supabase-js';
import { Pool } from 'pg';
import { anonKey, supabaseUrl } from './_env.mjs';
import { badgeEndpoint } from './_sales-badge-gateway.mjs';

let pool;
function badgePool() {
  if (pool) return pool;
  const url = new URL(process.env.SALES_BADGE_DATABASE_URL);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.search ||
      decodeURIComponent(url.username) !== 'badge_gateway') throw Error('Invalid badge connection');
  pool = new Pool({
    host:url.hostname, port:Number(url.port || '5432'), database:decodeURIComponent(url.pathname.slice(1)),
    user:'badge_gateway', password:decodeURIComponent(url.password),
    ssl:{rejectUnauthorized:true}, max:2, connectionTimeoutMillis:3000, statement_timeout:5000,
  });
  pool.on('error', () => {});
  return pool;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (process.env.SALES_SHARED_BADGES !== '1') return res.status(404).json({error:'not-found'});
  try {
    const auth = createClient(supabaseUrl(), anonKey(), {
      auth:{persistSession:false, autoRefreshToken:false, detectSessionInUrl:false},
    }).auth;
    const run = badgeEndpoint({
      enabled:true,
      rolloutCutoff:process.env.SALES_BADGE_DEFAULT_ROLLOUT_UTC,
      verifyUser: async token => {
        const {data,error} = await auth.getUser(token);
        return error ? null : data.user;
      },
      query: (sql,args) => badgePool().query(sql,args),
    });
    const headers = new globalThis.Headers();
    if (typeof req.headers.authorization === 'string') headers.set('Authorization',req.headers.authorization);
    const response = await run(new globalThis.Request(new URL(req.url,'https://badge.invalid'),{
      method:req.method,headers,
      body:req.method === 'POST' ? (typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {})) : undefined,
    }));
    return res.status(response.status).json(await response.json());
  } catch {
    return res.status(503).json({error:'unavailable'});
  }
}
