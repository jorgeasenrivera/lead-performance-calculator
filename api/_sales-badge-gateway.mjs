import { randomInt } from "node:crypto";
import { badgeColors, badgeIcons } from "../src/sales-badge-choice.mjs";
// Local integration specimen. No environment config, credential or route registration.
const ownKeys = ['color','icon','operationId','revision'];
const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
export function badgeEndpoint({enabled=false, verifyUser, query, rolloutCutoff}={}) {
  const cutoff = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(rolloutCutoff ?? "") ? Date.parse(rolloutCutoff) : NaN;
  return async request => {
    const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
    if (!enabled) return reply(404,{error:'not-found'});
    if (!['GET','POST'].includes(request.method)) return reply(405,{error:'method'});
    const authorization = request.headers.get('authorization') ?? '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    if (!token || /\s/.test(token)) return reply(401,{error:'sign-in-required'});
    const url=new URL(request.url);
    const scope=url.searchParams.get('store');
    if (!/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(scope ?? '') ||
        [...url.searchParams.keys()].join() !== 'store') return reply(400,{error:'invalid-request'});
    let body, initialize = false;
    if(request.method==='POST') {
      try {body=await request.json();} catch {return reply(400,{error:'invalid-request'});}
      initialize = body?.action === "initialize" && Object.keys(body).length === 1;
      if(!initialize && (!body || Object.keys(body).sort().join()!==ownKeys.join() ||
          !uuid.test(body.operationId ?? '') || !Number.isSafeInteger(body.revision) || body.revision<0 ||
          typeof body.color!=='string' || typeof body.icon!=='string')) return reply(400,{error:'invalid-request'});
    }
    try{
      const user=await verifyUser(token);
      if (!uuid.test(user?.id ?? '')) return reply(401,{error:'sign-in-required'});
      const created = Date.parse(user.created_at ?? "");
      const canInitialize = Number.isFinite(cutoff) && Number.isFinite(created) && created >= cutoff && created <= Date.now();
      if (initialize) {
        if (!canInitialize) {
          return reply(403, {error:"default-not-eligible"});
        }
        const colors = Object.keys(badgeColors);
        const icons = badgeIcons.filter(icon => icon !== "Initials");
        const {rows:[{result}]} = await query(
          "select badge_private.initialize($1,$2,$3,$4) result",
          [user.id,scope,colors[randomInt(colors.length)],icons[randomInt(icons.length)]],
        );
        return reply(result.status === "forbidden" ? 403 : 200,result);
      }
      const sql = body ? 'select badge_private.save($1,$2,$3,$4,$5,$6) result'
        : 'select badge_private.project($1,$2) result';
      const params = body ? [user.id,scope,body.operationId,body.revision,body.color,body.icon] : [user.id,scope];
      const {rows:[{result}]}=await query(sql,params);
      const status={forbidden:403,invalid:400,stale:409,'operation-conflict':409}[result.status] ?? 200;
      return reply(status,!body && status === 200 ? {...result,canInitialize} : result);
    }catch{
      return reply(503,{error:'unavailable'});
    }
  };
}
