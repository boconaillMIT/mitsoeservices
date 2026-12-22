export function fundingFiscalYear(value){const m=/^(?:FY\s*)?(\d{2}|20\d{2}|21\d{2})$/i.exec(String(value??'').trim());if(!m)return null;return Number(m[1])<100?2000+Number(m[1]):Number(m[1]);}
export function startFiscalYear(value){const s=String(value??'');let y,m,d,match;if(match=/^(\d{2})-(\d{2})-(\d{4})$/.exec(s)){[,m,d,y]=match;}else if(match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s)){[,y,m,d]=match;}else return null;y=Number(y);m=Number(m);d=Number(d);const date=new Date(Date.UTC(y,m-1,d));if(y<2000||y>2199||date.getUTCFullYear()!==y||date.getUTCMonth()!==m-1||date.getUTCDate()!==d)return null;return y+(m>=7?1:0);}
export function fiscalOfferStage(p){if(p.inactive)return 'declined';if(p.proposed)return 'proposed';return /accepted|processed|signed/i.test(p.rawStatus||p.status||'')?'current':'other';}
export function aggregateStartupYears(packages,mode='recorded'){
 if(!['recorded','outlook'].includes(mode))throw Error('Unknown fiscal year basis.');
 const groups=new Map(),seen=new Set(),commitments=new Map();
 for(const p of packages){if(seen.has(p.id))continue;seen.add(p.id);const stage=fiscalOfferStage(p),record=p.commitmentRecord,year=mode==='recorded'?fundingFiscalYear(record?.fundingYear):startFiscalYear(p.proposedStart),key=year===null?'unassigned':String(year);
  if(!groups.has(key))groups.set(key,{key,year,packages:[],current:{cents:0,count:0,missing:0,sccCents:0,sccMissing:0},proposed:{cents:0,count:0,missing:0,sccCents:0,sccMissing:0},declined:{cents:0,count:0,missing:0,sccCents:0,sccMissing:0},other:{cents:0,count:0,missing:0,sccCents:0,sccMissing:0}});
  const group=groups.get(key);group.packages.push(p);const bucket=group[stage];bucket.count++;
  const scc=p.funders?.SCC??0;if(typeof scc!=='number'||!Number.isFinite(scc)||scc<0)bucket.sccMissing++;else bucket.sccCents+=Math.round(scc*100);
  const amount=mode==='recorded'?record?.total:p.funders.SoE||0;
  if(typeof amount!=='number'||!Number.isFinite(amount)||amount<0){bucket.missing++;continue;}
  if(mode==='recorded'){
   if(!Number.isSafeInteger(record.id))throw Error('Invalid linked commitment ID.');
   const previous=commitments.get(record.id),signature=JSON.stringify({amount,year,stage});if(previous){if(previous!==signature)throw Error('A linked commitment has conflicting package classifications.');continue;}commitments.set(record.id,signature);
  }
  bucket.cents+=Math.round(amount*100);
 }
 return [...groups.values()].sort((a,b)=>(a.year??Infinity)-(b.year??Infinity));
}
