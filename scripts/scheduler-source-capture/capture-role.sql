-- The live capture role. Run after publication-v2.sql and capture.sql.
-- scheduler_capture holds no privilege on any table. Every read the server's
-- capture side needs goes through one of the functions below, which run as the
-- owner of the tables and return the one row asked for. Row level security
-- therefore never has to name this role, and no policy is added for it: the
-- existing policies on these tables grant SELECT to scheduler_executor only, so
-- a direct read by any other role would see no rows at all.
-- The role is created without a password. Set it in the Supabase dashboard
-- after this runs; it never goes in a file, a chat or the repository.
BEGIN;
CREATE ROLE scheduler_capture LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA scheduler_private TO scheduler_capture;
-- The signed-in account's own profile, for the publish permission check.
CREATE FUNCTION scheduler_private.capture_profile_v1(p_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('id',p.id::text,'role',p.role,'stores',to_jsonb(p.stores),'active',p.active,'pending',p.pending)
 FROM public.profiles p WHERE p.id=p_id $$;
-- Whether this account may publish this store.
CREATE FUNCTION scheduler_private.capture_publish_grant_v1(p_actor uuid,p_store text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM scheduler_policy.publication_grants_v2 g
  JOIN scheduler_policy.publication_scope_v2 s ON s.store_id=g.store_id
  WHERE g.actor_id=p_actor AND g.store_id=p_store AND g.enabled AND s.enabled) $$;
-- The text of one reviewed context, by its hash, for the publish step.
CREATE FUNCTION scheduler_private.capture_context_v1(p_context_id text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT c.context_text FROM scheduler_private.publication_contexts_v2 c WHERE c.context_id=p_context_id $$;
REVOKE ALL ON FUNCTION scheduler_private.capture_profile_v1(uuid),scheduler_private.capture_publish_grant_v1(uuid,text),
 scheduler_private.capture_context_v1(text) FROM PUBLIC,anon,authenticated,service_role,scheduler_runtime,scheduler_executor;
GRANT EXECUTE ON FUNCTION scheduler_private.capture_snapshot_v1(text,text),scheduler_private.register_capture_v1(jsonb,text),
 scheduler_private.capture_profile_v1(uuid),scheduler_private.capture_publish_grant_v1(uuid,text),
 scheduler_private.capture_context_v1(text) TO scheduler_capture;
COMMIT;
