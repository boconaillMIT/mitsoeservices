// Close only a fully paid outgoing commitment, preserving concurrent edits.
export async function closePaidCommitment({transport,commitmentId}){
 const no={commitmentClosed:false},warning={...no,closeWarning:'Payment was recorded, but commitment closure could not be verified. Review its status in QuickBase.'};
 try{
  const info=await transport.native('bs2metn5i','API_GetRecordInfo',`<rid>${commitmentId}</rid>`),version=/<update_id>\s*([^<\s]+)\s*<\/update_id>/.exec(info)?.[1];if(!version)return warning;
  const readParent=()=>transport.rest('records/query',{body:{from:'bs2metn5i',select:[3,2,11,26,31],where:`{3.EX.'${commitmentId}'}`,options:{top:2}}}),readPayments=()=>transport.rest('records/query',{body:{from:'bs2mgyyvx',select:[3,2,24,12,35,34],where:`{42.EX.'${commitmentId}'}`,sortBy:[{fieldId:3,order:'ASC'}],options:{top:1000}}});
  const parents=await readParent(),payments=await readPayments();if(parents.data?.length!==1||!Array.isArray(payments.data)||payments.metadata?.totalRecords!==payments.data.length)return warning;
  const parent=parents.data[0],v=(r,f)=>r[f]?.value,total=v(parent,11),status=v(parent,26);if(v(parent,31)!=='Outgoing'||total===null||total===undefined||total===''||!Number.isFinite(Number(total))||Number(total)<=0)return no;
  let paid=0;for(const r of payments.data){const kind=v(r,24);if(['Cancelled','closed during cleanup'].includes(kind))continue;if(!['Actual','Projected'].includes(kind))return no;const amounts=[12,35,34].map(f=>v(r,f)).filter(n=>n!==null&&n!==undefined&&n!=='');if(!amounts.length||amounts.some(n=>!Number.isFinite(Number(n))||Number(n)<0))return no;const cents=amounts.reduce((n,a)=>n+Math.round(Number(a)*100),0);if(kind==='Projected'&&cents!==0)return no;if(kind==='Actual')paid+=cents;}
  if(paid!==Math.round(Number(total)*100))return no;if(status==='Closed')return {commitmentClosed:true};if(!['Active','Pending'].includes(status))return no;
  const checked=await readPayments();if(JSON.stringify(checked)!==JSON.stringify(payments))return warning;
  await transport.native('bs2metn5i','API_EditRecord',`<rid>${commitmentId}</rid><update_id>${version}</update_id><field fid="26">Closed</field>`);
  const verified=await readParent();return verified.data?.length===1&&v(verified.data[0],26)==='Closed'&&v(verified.data[0],11)===total?{commitmentClosed:true}:warning;
 }catch{return warning;}
}
