// Payroll display classification only; never changes a charge or a roster record.
export function validateChargePersonTypes(value){
 if(value?.schema!==1||value.unit!=='aeroastro'||!Array.isArray(value.rows)||value.rows.length>20000)throw Error('Invalid charge person types');
 const seen=new Set();return {schema:1,unit:'aeroastro',rows:value.rows.map(r=>{const key=r.year+':'+r.id;if(!/^[a-f0-9]{64}$/.test(r.id||'')||!Number.isInteger(r.year)||r.year<2000||r.year>2200||typeof r.student!=='boolean'||seen.has(key))throw Error('Invalid charge person type');seen.add(key);return {id:r.id,year:r.year,student:r.student};})};
}
export async function chargePersonTypes(repository){
 if(!repository.chargePersonTypes)return new Map();
 try{const value=await repository.chargePersonTypes();if(!value)return new Map();return new Map(validateChargePersonTypes(value).rows.map(r=>[r.year+':'+r.id,r.student]));}catch{return new Map();}
}
export function isChargeStudent(person,year,types,category=''){
 if(/\bstudent\b/i.test(category)||typeof person?.tuition==='number'&&person.tuition!==0)return true;
 return types.get(year+':'+person?.id);
}
