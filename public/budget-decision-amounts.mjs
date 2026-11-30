// Exact dollar controls shared by the unit and roll-up editors.
export const sccEligible=unit=>unit==='eecs'||unit==='idss';
export function amountInputs(line,unit=line.unit_key){
 const award=line.supported??line.requested??'',soe=line.soe??award,provost=line.provost??0,scc=line.scc??0;
 return `<div data-amount-fields><label>Supported amount ($)<input data-amount="supported_amount" type="number" min="1" step="1" value="${award}" aria-label="Supported amount ($)"></label><label>SoE amount ($)<input data-amount="soe_amount" type="number" min="0" step="1" value="${soe}" aria-label="SoE amount ($)"></label><label>Provost amount ($)<input data-amount="provost_amount" type="number" min="0" step="1" value="${provost}" aria-label="Provost amount ($)"></label>${sccEligible(unit)?`<label>Planned SCC amount ($)<input data-amount="scc_amount" type="number" min="0" step="1" value="${scc}" aria-label="Planned SCC amount ($)"></label>`:''}<p>Provost is the remainder after SoE${sccEligible(unit)?' and SCC':''}. Editing Provost adjusts SoE.</p></div>`;
}
export function readAmounts(container){return Object.fromEntries(['supported_amount','soe_amount','provost_amount','scc_amount'].map(k=>{const input=container.querySelector(`[data-amount="${k}"]`);return [k,!input?0:input.value.trim()===''?null:Number(input.value)];}));}
export function syncAmounts(container,changed){
 const fields=Object.fromEntries(['supported_amount','soe_amount','provost_amount','scc_amount'].map(k=>[k,container.querySelector(`[data-amount="${k}"]`)])),v=readAmounts(container);
 if(v.supported_amount===null||!Number.isFinite(v.supported_amount)||v.scc_amount===null)return;
 if(changed==='provost_amount'&&v.provost_amount!==null)fields.soe_amount.value=v.supported_amount-v.provost_amount-v.scc_amount;
 else if(v.soe_amount!==null){if(changed==='supported_amount'){if(v.scc_amount>v.supported_amount){v.scc_amount=v.supported_amount;if(fields.scc_amount)fields.scc_amount.value=v.scc_amount;}if(v.soe_amount>v.supported_amount-v.scc_amount){v.soe_amount=v.supported_amount-v.scc_amount;fields.soe_amount.value=v.soe_amount;}}fields.provost_amount.value=v.supported_amount-v.soe_amount-v.scc_amount;}
}
