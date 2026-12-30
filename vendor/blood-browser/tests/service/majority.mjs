// Judge each dimension independently. Use positions only in memory to
// identify pages to replay. No reference identifiers go in the report.
export const axes=['content','visual'];
function vote(row,axis){
  const value=row?.pass?.[axis];
  if(typeof value!=='boolean')throw Error('invalid '+axis+' vote');
  return Number(value);
}
export function count(rounds,i,axis){
  return rounds.reduce((n,r)=>n+vote(r[i],axis),0);
}
export function compare(A,B){
  const n=A[0].length;
  if(!n||A.length!==3||B.length!==3||![...A,...B].every(r=>r.length===n))throw Error('need three complete pairs');
  const lost=new Map(), summary={};
  for(const axis of axes){
    const totals=r=>r.map(a=>a.reduce((k,x)=>k+vote(x,axis),0));
    const a=totals(A),b=totals(B),spread=Math.max(...a)-Math.min(...a);
    let base=0,next=0,gains=0,losses=0;
    for(let i=0;i<n;i++){
      const before=count(A,i,axis)>=2,after=count(B,i,axis)>=2;
      if(before)base++;
      if(after)next++;
      if(!before&&after)gains++;
      if(before&&!after){
        losses++;
        if(!lost.has(i))lost.set(i,[]);
        lost.get(i).push(axis);
      }
    }
    const median=values=>values.slice().sort((x,y)=>x-y)[1];
    const aMedian=median(a),bMedian=median(b);
    summary[axis]={a,b,spread,base,next,gains,losses,aMedian,bMedian,withinSpread:bMedian+spread>=aMedian};
  }
  return {lost,summary};
}

export function classify(a,b,i,axis){
  if(a.length!==5||b.length!==5)throw Error('need five replay pairs');
  const old=count(a,i,axis),candidate=count(b,i,axis);
  if(old<3)return 'baselineAlsoFails';
  if(candidate>=3)return 'candidateRecovers';
  const misses=b.map(r=>r[i]).filter(x=>!x.pass[axis]);
  if(misses.filter(x=>x.status===422).length>=3)return 'repeatedEvaluationFailure';
  if(misses.filter(x=>x.status===504).length>=3)return 'repeatedDeadline';
  if(misses.filter(x=>x.failed).length>=3)return 'persistentMissingOutput';
  if(misses.filter(x=>x.slow).length>=3)return 'persistentUnsettled';
  return axis==='visual'?'persistentPixelMismatch':'persistentContentMismatch';
}

// Explain the initial failure and whether it repeated separately. A page
// may, for example, have no body because evaluation failed, then recover.
export function initialMiss(a,b,i,axis){
  const before=a.map(r=>r[i]).filter(x=>x.pass[axis]);
  const after=b.map(r=>r[i]).filter(x=>!x.pass[axis]);
  if(after.every(x=>x.status===422))return 'evaluationRejected';
  if(after.every(x=>x.status===504))return 'deadline';
  if(after.every(x=>x.failed))return 'missingOutput';
  if(after.some(x=>x.failed))return 'missingAndBelowThreshold';
  if(after.every(x=>x.slow))return 'unsettled';
  if(axis==='visual'){
    const stableText=after.every(x=>before.some(y=>y.text===x.text));
    return stableText?'pixelChangeWithSameVisibleText':'pixelsAndVisibleTextChanged';
  }
  for(const field of ['title','text','markdown','html']){
    if(after.every(x=>before.every(y=>y[field]!==x[field])))return field+'Changed';
  }
  return 'mixedContentDifferences';
}
