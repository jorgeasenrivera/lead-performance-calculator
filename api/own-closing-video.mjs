import { createClient } from "@supabase/supabase-js";
import { envGap, supabaseUrl, serviceKey } from "./_env.mjs";
import { storeKey } from "./_store-keys.mjs";
import { ownClosingVideoHandler } from "./_own-closing-video.mjs";

export function createOwnClosingVideoRoute({
  enabled = () => process.env.SAGE_OWN_CLOSING_VIDEO === "1",
  makeClient = () => envGap() ? null : createClient(supabaseUrl(), serviceKey(), { auth: { persistSession: false, autoRefreshToken: false } }),
  clock = () => new Date(),
} = {}) {
  return async function ownClosingVideoRoute(req, res) {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Vary", "Authorization");
    if (!enabled()) return res.status(404).json({error:"Not available"});
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      return res.status(405).json({error:"Read only"});
    }
    const authorization = req.headers?.authorization;
    if (typeof authorization !== "string" || !/^Bearer [^\s,]+$/.test(authorization)) {
      return res.status(401).json({error:"Sign in first"});
    }
    let query;
    try {
      const entries = [...new URL(req.url || "/", "http://sage").searchParams];
      query = Object.fromEntries(entries);
      if (entries.length !== Object.keys(query).length) return res.status(400).json({error:"Choose a store and the current month"});
      const db = makeClient();
      if (!db) return res.status(503).json({error:"Could not load video rates"});
      const readOne = async (table, selection, pairs) => {
        let q = db.from(table).select(selection);
        for (const [field, value] of pairs) q = q.eq(field, value);
        const {data,error} = await q.maybeSingle();
        if (error) throw error;
        return data;
      };
      const read = ownClosingVideoHandler({
        verifiedUserId: async (token) => {
          const {data,error} = await db.auth.getUser(token);
          return error ? null : data?.user?.id ?? null;
        },
        profile: async (userId) => {
          const p = await readOne("profiles", "role,active,pending,wants", [["id",userId]]);
          return p && {role:p.role, active:p.active, pending:p.pending, requestedRole:p.wants};
        },
        link: async (userId, storeId) => {
          const row = await readOne("floor_people","user_id,store,person_id",[["user_id",userId],["store",storeId]]);
          return row && {userId:row.user_id, storeId:row.store, personId:row.person_id};
        },
        store: async (storeId) => {
          const row = await readOne("app_data","value",[["key",storeKey(storeId)]]);
          const value = row?.value;
          if (value?.__storeId != null && value.__storeId !== storeId) return null;
          return value;
        },
        standards: async (storeId, roleId) => {
          const row = await readOne("app_data","value",[["key","lpc:config:v2"]]);
          const standards = row?.value?.standards;
          const store = standards && Object.hasOwn(standards,storeId) && standards[storeId];
          return store && Object.hasOwn(store,roleId) ? store[roleId] : null;
        },
      },clock);
      const out = await read({method:req.method,authorization,query});
      return res.status(out.status).json(out.body);
    } catch {
      return res.status(503).json({error:"Could not load video rates"});
    }
  };
}

export default createOwnClosingVideoRoute();
