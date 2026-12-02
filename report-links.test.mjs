import {test} from 'node:test';import assert from 'node:assert/strict';
import {quickbaseRecordUrl} from './public/report-links.mjs';import {addReportAccountLinks} from './src/report-account-links.mjs';
test('record links use the correct table and reject non-record identifiers',()=>{
 assert.equal(quickbaseRecordUrl('payment',123),'https://mit.quickbase.com/db/bs2mgyyvx?a=dr&rid=123');
 assert.equal(quickbaseRecordUrl('account',456),'https://mit.quickbase.com/db/br2xvsvpw?a=dr&rid=456');
 for(const id of [null,undefined,'','0','-1','1&rid=2','javascript:alert(1)'])assert.equal(quickbaseRecordUrl('account',id),null);
});
test('account link lookup uses record IDs, preserves financial data, and omits ambiguous or unrelated accounts',async()=>{
 const source={rows:[{key:'9900001',balance:'50'},{key:'9900002',balance:'60'}]},query=async()=>({data:[{'3':{value:12},'7':{value:'9900001'}},{'3':{value:13},'7':{value:'9900002'}},{'3':{value:14},'7':{value:'9900002'}},{'3':{value:15},'7':{value:'9900003'}}],metadata:{totalRecords:4}});
 const result=await addReportAccountLinks(source,query);assert.equal(result.rows[0].account_record_id,'12');assert.equal(result.rows[1].account_record_id,null);assert.equal(result.rows.length,2);assert.equal(result.rows[0].balance,'50');assert.equal(source.rows[0].account_record_id,undefined);
});
