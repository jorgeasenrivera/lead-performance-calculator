-- Proposal for the private issuer, NOT the browser. Call only in the
-- transaction which actually wrote a NEW offer, with the trusted linked
-- account and roster ID. A later unchanged re-save cannot mint a ticket here.
insert into offer_private.issuance(account,person,room_id,desk,starts,ends,tuple_id,stamp)
select f.user_id,f.person_id,q.id,$2,q.data->'offers'->$2->>'at',
       q.data->'offers'->$2->>'until',q.ctid,q.updated_at
from public.queue_public q join public.floor_people f
  on f.store=q.store and f.person_id=q.data->'offers'->$2->>'id'
where q.id=$1 and f.user_id=$3 and f.person_id=$4
  and q.xmin::text::numeric = pg_current_xact_id()::text::numeric % 4294967296
returning offer_id
