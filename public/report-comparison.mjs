export const comparisonAmount=row=>row.prior_balance===null||row.prior_balance===undefined?null:Number(row.prior_balance);
export function balanceDelta(row){const prior=comparisonAmount(row);return prior===null||row.balance===null||row.balance===undefined?null:Math.round((Number(row.balance)-prior)*100)/100;}
export function comparisonSummary(result){
 if(!result.comparison)return 'Prior-year balances have not been loaded into this saved report. An administrator must refresh and publish with the updated worker.';
 const c=result.comparison;
 if(c.status==='unavailable')return `Prior-year balances for period ${c.period} could not be retrieved. Current balances and projections remain available.`;
 return `Prior-year comparison: period ${c.period}. Delta = current balance minus prior-year balance; negative means a lower balance. ${c.current_period_incomplete?'The selected current period is incomplete; last year is a completed fiscal-period snapshot, not the same day last year.':'Both columns use the same fiscal period in their respective years.'} Missing prior-year amounts remain unavailable, not $0.`;
}
export function comparisonTotals(rows){const comparable=rows.filter(r=>balanceDelta(r)!==null),sum=field=>comparable.reduce((s,r)=>s+Math.round(field(r)*100),0)/100;return {count:comparable.length,total:rows.length,prior:comparable.length?sum(comparisonAmount):null,delta:comparable.length?sum(balanceDelta):null};}
