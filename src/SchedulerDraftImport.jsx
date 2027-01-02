import {useEffect,useRef,useState} from 'react';

export function SchedulerDraftImport({month,binding,disabled}) {
  const [review,setReview]=useState(null),[message,setMessage]=useState(''),[pending,setPending]=useState(false);
  const [incomplete,setIncomplete]=useState(false);
  const [rowFilter,setRowFilter]=useState('all');
  const sequence=useRef(0);
  useEffect(()=>()=>{sequence.current++;},[]);
  const cancel=()=>{
    sequence.current++;
    if(review)binding.cancelImport(month,review.token);
    setReview(null);setMessage('');setRowFilter('all');
  };
  const pick=async event=>{
    const file=event.target.files?.[0];
    event.target.value='';
    cancel();
    const request=sequence.current;
    if(!file)return;
    try{
      if(!/\.csv$/i.test(file.name)||file.size>100000)throw Error('Choose a CSV up to 100 KB.');
      const text=await file.text();
      if(sequence.current===request)setReview(binding.reviewImport(month,text,file.name,incomplete));
    }catch(error){if(sequence.current===request)setMessage(error.message);}
  };
  const confirm=async()=>{
    if(pending||disabled||!review)return;
    setPending(true);
    try{
      const snapshot=await binding.saveImport(month,review.token);
      const result=snapshot.months.find(entry=>entry.month===month);
      setReview(null);
      setMessage(result?.awaitingAcknowledgement?'Save unconfirmed. Use Save again to check the same request.'
        : result?.error?'Draft save refused or reload required. Reopen the draft before importing again.'
        : result?.controller.status==='saved'?(review.incomplete?'Incomplete draft saved for review.':'Schedule saved as a draft.'):'Draft save could not be confirmed.');
    }catch(error){setMessage(error.message);}
    finally{setPending(false);}
  };
  const changes=review?.items.filter(item=>item.state!=='duplicate').length;
  const rows=review?.items||[];
  const blocked=rows.filter(item=>item.state==='blocked');
  const unresolved=rows.filter(item=>item.state==='ready'&&item.unresolved?.length);
  const ready=rows.filter(item=>item.state==='ready'&&!item.unresolved?.length);
  const existing=rows.filter(item=>item.state==='duplicate');
  const visibleRows=rowFilter==='blocked'?blocked:rowFilter==='unresolved'?unresolved:
    [...blocked,...rows.filter(item=>item.state!=='blocked')];
  return <section className="sc-source-review sc-import-review" aria-label="Import schedule into draft">
    <label><input type="checkbox" checked={incomplete} disabled={disabled||pending} onChange={event=>{cancel();setIncomplete(event.target.checked);}}/> Allow review with unresolved schedule checks</label>
    <label>Schedule CSV <input type="file" accept=".csv,text/csv" onChange={pick} disabled={disabled||pending}/></label>
    {message&&<p role="status">{message}</p>}
    {review&&<>
      <p>Review {month} against draft revision {review.revision}. Dates and people omitted from the CSV keep their current assignments.</p>
      <div className="sc-import-counts" role="status">
        {review.items.length} total · {ready.length} ready · {existing.length} already present · {blocked.length} blocked · {unresolved.length} unresolved
      </div>
      <label>Show source rows <select value={rowFilter} onChange={event=>setRowFilter(event.target.value)}>
        <option value="all">All rows</option>
        <option value="blocked">Blocked rows</option>
        <option value="unresolved">Unresolved rows</option>
      </select></label>
      <div className="sc-import-rows" role="region" aria-label="Source rows" tabIndex={0}>
        {visibleRows.length===0&&<p>No rows in this view.</p>}
        <ul>{visibleRows.map(item=><li key={item.index}>Line {item.source.line} · {item.raw.date} · {item.personName||item.raw.name||item.raw['person id']} · {item.status==='work'?item.raw.start+'–'+item.raw.end:item.status} · {item.state==='ready'?'Add to existing draft':item.state==='duplicate'?'Already present':item.messages.join(' ')}{item.unresolved?.length>0&&<> · Unresolved: {item.unresolved.join('; ')}</>}</li>)}</ul>
      </div>
      <details><summary>Before and after by date</summary><ul>
        {review.diffs.map(({date,before,after})=><li key={date}>{date} · On {before?.on?.length||0} → {after.on.length} · Off or absence {before?.off?.length||0} → {after.off.length} · Explicit unknown {Object.keys(before?.unknownNotes||{}).length} → {Object.keys(after.unknownNotes||{}).length}</li>)}
      </ul></details>
      {review.staffing.map(item=><p key={item.date}>{item.date} · {item.message}</p>)}
      <button type="button" onClick={cancel} disabled={pending}>Cancel import</button>
      <button type="button" onClick={confirm} disabled={disabled||pending||review.blocked||!changes}>{review.incomplete?'Save incomplete draft for review':'Save reviewed import as draft'}</button>
    </>}
  </section>;
}
