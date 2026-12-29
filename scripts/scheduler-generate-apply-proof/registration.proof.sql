-- Disposable follow-up only. This installer owns the synthetic tables.
-- No application route, hosted role, or migration discovery.
BEGIN;
ALTER TABLE scheduler_private.generate_apply_proofs
  ADD COLUMN expires_at timestamptz NOT NULL DEFAULT clock_timestamp() + interval '15 minutes',
  ADD COLUMN capture_digest text NOT NULL CHECK(capture_digest ~ '^[0-9a-f]{64}$');
CREATE TABLE scheduler_private.generate_apply_replay_proof (
  store_id text, month text, actor_id text, key_digest text,
  replay_until timestamptz NOT NULL, PRIMARY KEY(store_id,month,actor_id,key_digest)
);
REVOKE ALL ON scheduler_private.generate_apply_replay_proof FROM PUBLIC,anon,authenticated,service_role,scheduler_runtime,scheduler_capture;
GRANT SELECT, INSERT ON scheduler_private.generate_apply_replay_proof TO scheduler_executor;

CREATE FUNCTION scheduler_gateway.register_generate_proof(a jsonb, id uuid, captured jsonb, expected jsonb, plan jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 s text:=a->>'storeId'; m text:=a->>'month'; u uuid:=(a->>'actorId')::uuid;
 snap jsonb; h jsonb; target bigint; before_rev bigint; after_rev bigint;
 before_month text; after_month text; nh jsonb;
BEGIN
 PERFORM scheduler_private.require_authority(a,'save');
 IF current_setting('transaction_isolation') <> 'read committed' THEN RAISE EXCEPTION 'scheduler:invalid'; END IF;
 PERFORM scheduler_policy.authorize_draft(a,'draft-save');
 -- Capture takes source ACCESS SHARE locks before the shared advisory lock.
 snap:=scheduler_private.capture_snapshot_v1(s,m);
 IF snap IS DISTINCT FROM captured THEN RAISE EXCEPTION 'scheduler:conflict'; END IF;
 h:=snap->'heads'->m;
 target:=(h->>'draft_rev')::bigint;
 before_month:=to_char((m||'-01')::date-interval '1 month','YYYY-MM');
 after_month:=to_char((m||'-01')::date+interval '1 month','YYYY-MM');
 before_rev:=(snap->'heads'->before_month->>'draft_rev')::bigint;
 after_rev:=(snap->'heads'->after_month->>'draft_rev')::bigint;
 nh:=jsonb_build_object('draftRev',target+1,'publishedRev',(h->>'published_rev')::bigint);
 IF id IS NULL OR target IS NULL OR before_rev IS NULL OR after_rev IS NULL OR
   expected IS DISTINCT FROM jsonb_build_object('head',jsonb_build_object(
     'draftRev',target,'publishedRev',(h->>'published_rev')::bigint),
     'prevAuditHash',h->'last_audit_hash','auditRevision',h->'audit_revision') OR
   plan->>'kind' IS DISTINCT FROM 'draft-save' OR plan->>'storeId' IS DISTINCT FROM s OR
   plan->>'month' IS DISTINCT FROM m OR plan->'resultingHead' IS DISTINCT FROM nh OR
   plan->'auditEntry'->'actor'->>'id' IS DISTINCT FROM u::text OR
   plan->'ops'->0->'expectedRev' IS DISTINCT FROM to_jsonb(target) OR
   octet_length(plan::text)>5000000 THEN RAISE EXCEPTION 'scheduler:invalid'; END IF;
 -- Only the selected store is cleaned under its existing store lock. Expired
 -- shared C113 receipts stay immutable; only Generate replay metadata expires.
 DELETE FROM scheduler_private.generate_apply_proofs
   WHERE store_id=s AND expires_at<=clock_timestamp();
 DELETE FROM scheduler_private.generate_apply_replay_proof
   WHERE store_id=s AND replay_until<=clock_timestamp();
 IF (SELECT count(*) FROM scheduler_private.generate_apply_proofs WHERE store_id=s)>=8
 THEN RAISE EXCEPTION 'scheduler:capacity'; END IF;
 INSERT INTO scheduler_private.generate_apply_proofs
   (proposal_id,actor_id,store_id,month,source_epoch,before_rev,target_rev,after_rev,expected,plan,result,capture_digest)
 VALUES(id,u,s,m,(snap->>'epoch')::bigint,before_rev,target,after_rev,expected,plan,jsonb_build_object('head',nh),
   encode(sha256(convert_to(snap::text,'UTF8')),'hex'));
 RETURN id;
END $$;
REVOKE ALL ON FUNCTION scheduler_gateway.register_generate_proof(jsonb,uuid,jsonb,jsonb,jsonb)
 FROM PUBLIC,anon,authenticated,service_role,scheduler_runtime,scheduler_capture;
COMMIT;
