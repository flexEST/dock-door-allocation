#!/usr/bin/env node
import { readFileSync } from 'node:fs';

const fail = (m) => { throw new Error(m); };
const arr = (x,m,min,max) => Array.isArray(x) && x.length >= min && x.length <= max ? x : fail(m);
const int = (x,m,min,max) => Number.isSafeInteger(x) && x >= min && x <= max ? x : fail(m);
const id = (x,m) => typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(x) ? x : fail(m);
const cmp = (a,b) => a === b ? 0 : a < b ? -1 : 1;
const obj = (x,m) => x && typeof x === 'object' && !Array.isArray(x) ? x : fail(m);
const tags = (x,m) => new Set(arr(x,m,0,32).map(v=>id(v,m)));
const unique = (rows,name) => {
  if (new Set(rows.map(r=>r.id)).size !== rows.length) fail('Duplicate '+name+' ID');
  return rows;
};

function plan(raw) {
  obj(raw,'Input must be an object');
  const cap = int(raw.searchLimit ?? 200000,'searchLimit must be 1..1000000',1,1000000);
  const doors = unique(arr(raw.doors,'Expected 1..10 doors',1,10).map(d=>{
    obj(d,'Invalid door'); const key = id(d.id,'Invalid door ID');
    return {id:key, equipment:tags(d.equipment,`Invalid equipment for ${key}`),
      turnaround:int(d.turnaround,`Invalid turnaround for ${key}`,0,10080)};
  }),'door').sort((a,b)=>cmp(a.id,b.id));
  const visits = unique(arr(raw.visits,'Expected 0..80 visits',0,80).map(v=>{
    obj(v,'Invalid visit'); const key = id(v.id,'Invalid visit ID');
    const start = int(v.start,`Invalid start for ${key}`,0,10079);
    const end = int(v.end,`Invalid end for ${key}`,start+1,10080);
    const requires = tags(v.requires,`Invalid requires for ${key}`);
    return {id:key,start,end,priority:int(v.priority ?? 0,`Invalid priority for ${key}`,0,1000),
      candidates:doors.flatMap((d,i)=>[...requires].every(t=>d.equipment.has(t))?[i]:[])};
  }),'visit').sort((a,b)=>a.start-b.start || a.candidates.length-b.candidates.length || b.priority-a.priority || cmp(a.id,b.id));

  const pick = new Array(visits.length).fill(-1);
  const ready = doors.map(()=>0);
  let best=pick.slice(), count=0, score=0, states=0, cutoff=false;
  const suffix = new Array(visits.length+1).fill(0);
  for (let i=visits.length-1;i>=0;i--) suffix[i]=suffix[i+1]+visits[i].priority;
  function search(i,n,p) {
    if (n>count || (n===count && p>score)) {
      best=pick.slice(); count=n; score=p;
    }
    if (i===visits.length || n+visits.length-i<count ||
        (n+visits.length-i===count && p+suffix[i]<=score)) return;
    if (states >= cap) { cutoff=true; return; }
    states++;
    const v=visits[i];
    for (const d of v.candidates) {
      if (ready[d]>v.start) continue;
      const prev=ready[d];
      pick[i]=d; ready[d]=v.end+doors[d].turnaround;
      search(i+1,n+1,p+v.priority);
      ready[d]=prev; pick[i]=-1;
      if (cutoff) return;
    }
    search(i+1,n,p);
  }
  search(0,0,0);

  const assigned=visits.flatMap((v,i)=>best[i]<0?[]:[{
    visit:v.id,door:doors[best[i]].id,start:v.start,end:v.end
  }]);
  const unassigned=visits.flatMap((v,i)=>best[i]>=0?[]:[{
    visit:v.id,reason:v.candidates.length?'conflicts_with_plan':'no_compatible_door',
    candidateDoors:v.candidates.map(d=>{
      const door=doors[d];
      return {door:door.id, conflictingVisits:assigned.filter(a=>a.door===door.id &&
        v.start<a.end+door.turnaround && a.start<v.end+door.turnaround).map(a=>a.visit)};
    })
  }]);
  if (cutoff) for (const u of unassigned) {
    if (u.candidateDoors.some(d=>!d.conflictingVisits.length)) u.reason='not_explored';
  }
  return {assigned,unassigned,summary:{scheduled:count,total:visits.length,priority:score,optimal:!cutoff,states}};
}
try {
  const args=process.argv.slice(2);
  if (args.length!==1) fail('Usage: node dock.mjs PLAN.json (or - for stdin)');
  const body=readFileSync(args[0]==='-'?0:args[0],'utf8');
  process.stdout.write(JSON.stringify(plan(JSON.parse(body)),null,2)+'\n');
} catch(e) { console.error(e.message); process.exitCode=1; }
