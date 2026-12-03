import {test} from 'node:test';import assert from 'node:assert/strict';
import {quickbaseRecordUrl} from './public/report-links.mjs';import {addReportAccountLinks} from './src/report-account-links.mjs';
import {normalizeFunding,createReportLinkHandler} from './src/report-link-data.mjs';
test('record links use the correct table and reject non-record identifiers',()=>{
 assert.equal(quickbaseRecordUrl('payment',123),'https://mit.quickbase.com/db/bs2mgyyvx?a=dr&rid=123');
 assert.equal(quickbaseRecordUrl('account',456),'https://mit.quickbase.com/db/br2xvsvpw?a=dr&rid=456');
 for(const id of [null,undefined,'','0','-1','1&rid=2','javascript:alert(1)'])assert.equal(quickbaseRecordUrl('account',id),null);
});
test('funding validates component totals, signed transfers, zero income, and account membership',()=>{
 const source={period:'202706',as_of:'2026-12-02T12:00:00Z',method:'net-new-funding-v1',accounts:[{key:'9900001',funding:{revenue:'100',transfers:'-25',budget:'30',total:'105'}}]},keys=new Set(['9900001']);
 assert.equal(normalizeFunding(source,keys).accounts[0].funding.total,'105');
 assert.throws(()=>normalizeFunding({...source,accounts:[{key:'9900001',funding:{revenue:100,transfers:-25,budget:30,total:999}}]},keys));
 assert.throws(()=>normalizeFunding(source,new Set()));
});
test('lookup authorizes school readers before storage; publishing requires admin and same origin',async()=>{
 let touched=false,minimum;
 const denied=createReportLinkHandler({authorize:async(e,rule)=>{minimum=rule.minimum;return {statusCode:401,body:'Sign in'};},store:async()=>{touched=true;throw Error();}});
 assert.equal((await denied({httpMethod:'GET'})).statusCode,401);assert.equal(minimum,'read');assert.equal(touched,false);
 assert.equal((await denied({httpMethod:'POST'})).statusCode,401);assert.equal(minimum,'admin');
 const allowed=createReportLinkHandler({authorize:async()=>({user:{},kerberos:'example'}),store:async()=>{touched=true;throw Error();}});
 assert.equal((await allowed({httpMethod:'POST',headers:{origin:'https://invalid.example','content-type':'application/json'},body:'{}'})).statusCode,403);assert.equal(touched,false);
});
test('account link lookup uses record IDs, preserves financial data, and omits ambiguous or unrelated accounts',async()=>{
 const source={rows:[{key:'9900001',balance:'50'},{key:'9900002',balance:'60'}]},query=async()=>({data:[{'3':{value:12},'7':{value:'9900001'}},{'3':{value:13},'7':{value:'9900002'}},{'3':{value:14},'7':{value:'9900002'}},{'3':{value:15},'7':{value:'9900003'}}],metadata:{totalRecords:4}});
 const result=await addReportAccountLinks(source,query);assert.equal(result.rows[0].account_record_id,'12');assert.equal(result.rows[1].account_record_id,null);assert.equal(result.rows.length,2);assert.equal(result.rows[0].balance,'50');assert.equal(source.rows[0].account_record_id,undefined);
});
