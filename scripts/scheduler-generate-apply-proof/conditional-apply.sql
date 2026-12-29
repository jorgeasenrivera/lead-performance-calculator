-- Dormant proof only. Requires the exact draft structure and source capture SQL.
-- No execute grant or registration endpoint. A trusted installer seeds synthetic
-- proposals with an unchanged C113 draft-save plan computed by the server.
BEGIN;
CREATE TABLE scheduler_private.generate_apply_proofs (
 proposal_id uuid PRIMARY KEY,
 actor_id uuid NOT NULL,
 store_id text NOT NULL,
 month text NOT NULL,
 source_epoch bigint NOT NULL CHECK(source_epoch>0),
 before_rev bigint NOT NULL CHECK(before_rev>=0),
 target_rev bigint NOT NULL CHECK(target_rev>0),
 after_rev bigint NOT NULL CHECK(after_rev>=0),
 expected jsonb NOT NULL,
 plan jsonb NOT NULL,
 result jsonb NOT NULL
);
ALTER TABLE scheduler_private.generate_apply_proofs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON scheduler_private.generate_apply_proofs FROM PUBLIC,anon,authenticated,service_role,scheduler_runtime,scheduler_capture;
GRANT SELECT ON scheduler_private.generate_apply_proofs,scheduler_private.capture_generation_v1 TO scheduler_executor;
CREATE POLICY generate_apply_executor_read ON scheduler_private.generate_apply_proofs
 FOR SELECT TO scheduler_executor USING(true);

CREATE FUNCTION scheduler_gateway.generate_apply_proof(a jsonb, proposal uuid, request_id text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE
 s text:=a->>'storeId'; m text:=a->>'month'; actor text:=a->>'actorId';
 k text; kh text; fp text; expected_epoch bigint; committed jsonb;
 saved scheduler_private.generate_apply_proofs%ROWTYPE;
 prior scheduler_private.receipts%ROWTYPE;
 before_month text; after_month text;
 before_actual bigint; target_actual bigint; after_actual bigint;
BEGIN
 PERFORM scheduler_private.require_authority(a,'save');
 IF current_setting('transaction_isolation') <> 'read committed' THEN
   RAISE EXCEPTION 'scheduler:invalid';
 END IF;
 IF proposal IS NULL OR request_id IS NULL OR request_id !~ '^[A-Za-z0-9_-]{1,80}$' THEN
   RAISE EXCEPTION 'scheduler:invalid';
 END IF;
 -- Authorization row locks precede the advisory lock, as in draft save.
 -- No source-row or table locks are acquired after the store lock.
 PERFORM scheduler_policy.authorize_draft(a,'draft-save');
 PERFORM pg_advisory_xact_lock(hashtextextended('sage-scheduler:'||s,0));
 k:='['||to_jsonb(actor)::text||','||to_jsonb(s)::text||','||to_jsonb(m)::text||','||to_jsonb(request_id)::text||']';
 kh:=encode(sha256(convert_to(k,'UTF8')),'hex');
 fp:=encode(sha256(convert_to('generate-apply-proof/1:'||proposal::text,'UTF8')),'hex');
 SELECT * INTO prior FROM scheduler_private.receipts
 WHERE store_id=s AND month=m AND actor_id=actor AND key_digest=kh;
 IF FOUND THEN
   IF prior.request_key IS DISTINCT FROM k OR prior.fingerprint IS DISTINCT FROM fp THEN
     RAISE EXCEPTION 'scheduler:idempotency-conflict';
   END IF;
   IF NOT EXISTS(SELECT 1 FROM scheduler_private.generate_apply_replay_proof x
     WHERE x.store_id=s AND x.month=m AND x.actor_id=actor AND x.key_digest=kh
       AND x.replay_until>clock_timestamp()) THEN
     RAISE EXCEPTION 'scheduler:receipt-expired';
   END IF;
   RETURN jsonb_build_object('result',prior.result,'replayed',true);
 END IF;
 SELECT * INTO saved FROM scheduler_private.generate_apply_proofs
 WHERE proposal_id=proposal AND actor_id=actor::uuid AND store_id=s AND month=m
   AND expires_at>clock_timestamp();
 IF NOT FOUND THEN RAISE EXCEPTION 'scheduler:forbidden'; END IF;
 before_month:=to_char((m||'-01')::date-interval '1 month','YYYY-MM');
 after_month:=to_char((m||'-01')::date+interval '1 month','YYYY-MM');
 SELECT epoch INTO expected_epoch FROM scheduler_private.capture_generation_v1 WHERE store_id=s;
 -- Existing source invalidation and all draft writes take the same store lock.
 SELECT max(draft_rev) FILTER(WHERE month=before_month),
        max(draft_rev) FILTER(WHERE month=m),
        max(draft_rev) FILTER(WHERE month=after_month)
 INTO before_actual,target_actual,after_actual
 FROM scheduler_private.heads WHERE store_id=s AND month IN(before_month,m,after_month);
 IF expected_epoch IS DISTINCT FROM saved.source_epoch
   OR coalesce(before_actual,0)<>saved.before_rev
   OR coalesce(target_actual,0)<>saved.target_rev
   OR coalesce(after_actual,0)<>saved.after_rev THEN
   RAISE EXCEPTION 'scheduler:conflict';
 END IF;
 -- The existing writer checks the complete expected target head and only
 -- accepts a draft-save plan. It commits the draft, head, audit and receipt.
 IF (SELECT count(*) FROM scheduler_private.generate_apply_replay_proof x
     WHERE x.store_id=s AND x.replay_until>clock_timestamp())>=64
 THEN RAISE EXCEPTION 'scheduler:capacity'; END IF;
 committed:=scheduler_gateway.draft_inner_commit(a,saved.expected,saved.plan,
   jsonb_build_object('key',k,'fingerprint',fp,'result',saved.result));
 INSERT INTO scheduler_private.generate_apply_replay_proof
   VALUES(s,m,actor,kh,clock_timestamp()+interval '24 hours');
 RETURN committed;
END $$;
REVOKE ALL ON FUNCTION scheduler_gateway.generate_apply_proof(jsonb,uuid,text)
 FROM PUBLIC,anon,authenticated,service_role,scheduler_runtime,scheduler_capture;
GRANT scheduler_executor TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;
GRANT CREATE ON SCHEMA scheduler_gateway TO scheduler_executor;
ALTER FUNCTION scheduler_gateway.generate_apply_proof(jsonb,uuid,text) OWNER TO scheduler_executor;
REVOKE CREATE ON SCHEMA scheduler_gateway FROM scheduler_executor;
REVOKE scheduler_executor FROM CURRENT_USER;
COMMIT;
