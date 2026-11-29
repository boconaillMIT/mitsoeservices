// Exact whole-dollar decisions. Shared controls for the meeting and unit pages.
export function amountInputs(line){
 const award=line.supported??line.requested??'',soe=line.soe??award,provost=line.provost??0;
 return `<div data-amount-fields><label>Supported amount ($)<input data-amount="supported_amount" type="number" min="1" step="1" value="${award}" aria-label="Supported amount ($)"></label><label>SoE amount ($)<input data-amount="soe_amount" type="number" min="0" step="1" value="${soe}" aria-label="SoE amount ($)"></label><label>Provost amount ($)<input data-amount="provost_amount" type="number" min="0" step="1" value="${provost}" aria-label="Provost amount ($)"></label><p>Enter the award and either funding share; the other share adjusts automatically.</p></div>`;
}
export function readAmounts(container){return Object.fromEntries(['supported_amount','soe_amount','provost_amount'].map(k=>{const value=container.querySelector(`[data-amount="${k}"]`).value;return [k,value.trim()===''?null:Number(value)];}));}
export function syncAmounts(container,changed){
 const fields=Object.fromEntries(['supported_amount','soe_amount','provost_amount'].map(k=>[k,container.querySelector(`[data-amount="${k}"]`)]));
 const v=readAmounts(container);if(v.supported_amount===null||!Number.isFinite(v.supported_amount))return;
 if(changed==='provost_amount'&&v.provost_amount!==null)fields.soe_amount.value=v.supported_amount-v.provost_amount;
 else if(v.soe_amount!==null){if(changed==='supported_amount'&&v.soe_amount>v.supported_amount){v.soe_amount=v.supported_amount;fields.soe_amount.value=v.soe_amount;}fields.provost_amount.value=v.supported_amount-v.soe_amount;}
}
