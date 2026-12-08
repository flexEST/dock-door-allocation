import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const cli=fileURLToPath(new URL('./dock.mjs',import.meta.url));
const demo=JSON.parse(readFileSync(new URL('./demo.json',import.meta.url),'utf8'));
const run=(input)=>spawnSync(process.execPath,[cli,'-'],{encoding:'utf8',input:JSON.stringify(input)});
function decode(input) {
  const p=run(input);
  assert.equal(p.status,0,p.stderr);
  return JSON.parse(p.stdout);
}
function feasible(input, out) {
  const visited=new Set();
  for (const a of out.assigned) {
    assert.ok(!visited.has(a.visit));
    visited.add(a.visit);
    const d=input.doors.find(x=>x.id===a.door), v=input.visits.find(x=>x.id===a.visit);
    assert.ok(v.requires.every(t=>d.equipment.includes(t)));
    assert.deepEqual([a.start,a.end],[v.start,v.end]);
    for (const b of out.assigned) if (b.door===a.door && a!==b)
      assert.ok(a.end+d.turnaround<=b.start || b.end+d.turnaround<=a.start);
  }
}
test('optimal demo moves a flexible delivery and explains both gaps',()=>{
  const out=decode(demo);
  assert.deepEqual(out.assigned.map(a=>[a.visit,a.door]),[['dry','B'],['refrigerated','A'],['late-dry','B']]);
  assert.deepEqual(out.unassigned,[{visit:'overflow-cold',reason:'conflicts_with_plan',candidateDoors:[{door:'A',conflictingVisits:['refrigerated']}]},{visit:'bulk',reason:'no_compatible_door',candidateDoors:[]}]);
  assert.equal(out.summary.optimal,true);
  feasible(demo,out);
});
test('stable output with reordered input',()=>{
  assert.deepEqual(decode({...demo,doors:demo.doors.toReversed(),visits:demo.visits.toReversed()}),decode(demo));
});
test('priority breaks count ties, but cannot outweigh a higher count',()=>{
  const one={doors:[{id:'D',equipment:[],turnaround:0}],visits:[
    {id:'wide',start:0,end:4,priority:999,requires:[]},
    {id:'small',start:0,end:2,requires:[]},
    {id:'other',start:2,end:4,requires:[]}
  ]};
  assert.deepEqual(decode(one).assigned.map(a=>a.visit),['small','other']);
  assert.deepEqual(decode({...one,visits:one.visits.slice(0,2)}).assigned.map(a=>a.visit),['wide']);
});
test('a tight search limit discloses incomplete search and preserves feasibility',()=>{
  const out=decode({...demo,searchLimit:1});
  assert.equal(out.summary.optimal,false);
  assert.equal(out.summary.states,1);
  assert.equal(out.summary.scheduled,1);
  assert.ok(out.unassigned.some(x=>x.reason==='not_explored'));
  feasible(demo,out);
});
test('an invalid visit or duplicate ID fails instead of planning bad input',()=>{
  for (const input of [{...demo,visits:[demo.visits[0],demo.visits[0]]},
    {...demo,visits:[{...demo.visits[0],end:480}]}]) {
    const bad=run(input);
    assert.equal(bad.status,1);
    assert.equal(bad.stdout,'');
    assert.match(bad.stderr,/Duplicate visit ID|Invalid end/);
  }
});
test('empty appointment list has a proven empty plan',()=>{
  const out=decode({...demo,visits:[]});
  assert.deepEqual(out.summary,{scheduled:0,total:0,priority:0,optimal:true,states:0});
});
