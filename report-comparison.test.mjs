import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeReport} from './src/published-report.mjs';
import {comparisonTotals,balanceDelta,comparisonSummary} from './public/report-comparison.mjs';
import policy from './src/policy.cjs';
import access from './src/access.cjs';
const report=()=>({view:'all',period:'202706',retrieved:'2026-12-01T09:00:00-05:00',comparison:{period:'202606',basis:'same_fiscal_period',status:'available',current_period_incomplete:true},rows:[{key:'1234567',name:'Fictional account',category:'',balance:'100.11',prior_balance:'120.10',projected:'0',estimate:'0',after:'100.11',actual:'0',deans_discretionary:true,issues:[],details:[]}]});
test('period binding and server-derived delta survive normalization and repeated reads',()=>{const r=report();r.rows[0].balance_delta=999;const out=normalizeReport(r);assert.equal(out.rows[0].balance_delta,-19.99);assert.deepEqual(normalizeReport(out),out);for(const period of ['202605','202706','202506']){const wrong=report();wrong.comparison.period=period;assert.throws(()=>normalizeReport(wrong));}});
test('zero is a valid historical balance; missing history stays missing and never changes projections',()=>{const r=report();r.rows[0].prior_balance='0';assert.equal(normalizeReport(r).rows[0].balance_delta,100.11);r.rows[0].prior_balance=null;const out=normalizeReport(r);assert.equal(out.rows[0].balance_delta,null);assert.equal(out.rows[0].after,'100.11');r.rows[0].prior_balance='NaN';assert.throws(()=>normalizeReport(r));});
test('old saved reports remain readable and do not invent a comparison',()=>{const r=report();delete r.comparison;delete r.rows[0].prior_balance;const out=normalizeReport(r);assert.equal(out.comparison,null);assert.equal(out.rows[0].prior_balance,null);assert.deepEqual(normalizeReport(out),out);assert.match(comparisonSummary(out),/not been loaded/);});
test('historical outages cannot carry a supposedly valid balance',()=>{const r=report();r.comparison.status='unavailable';assert.throws(()=>normalizeReport(r));r.rows[0].prior_balance=null;assert.equal(normalizeReport(r).rows[0].prior_balance_status,'unavailable');assert.match(comparisonSummary(r),/could not be retrieved/);});
test('totals use all filtered comparable accounts including those off the page; disclose missing pairs',()=>{const rows=Array.from({length:120},()=>({balance:100,prior_balance:80}));rows.push({balance:50,prior_balance:null},{balance:null,prior_balance:70});assert.deepEqual(comparisonTotals(rows),{count:120,total:122,prior:9600,delta:2400});assert.equal(balanceDelta(rows[120]),null);assert.equal(comparisonTotals([{balance:1,prior_balance:null}]).prior,null);assert.match(comparisonSummary(report()),/not the same day/);});
test('newer application scopes coexist in the policy without granting school report access',async()=>{
 const data=policy.initialPolicy();for(const [scope,role] of [['rct','admin'],['dr','write'],['finance:aeroastro','write'],['budget:eecs','read'],['budget:idss','read']])data.grants.push({username:'testuser',scope,role});
 policy.validatePolicy(data);
 const options={scope:'school',reader:async()=>({kerberos:'testuser'}),load:async()=>({data,etag:'test'}),loadFeatures:async()=>({data:{features:{}}})};
 assert.equal((await access.authorize({},options)).statusCode,403);
 assert((await access.authorize({},{...options,reader:async()=>({kerberos:'oconaill'})})).user);
 const bad=structuredClone(data);bad.grants.push({username:'testuser',scope:'unknown-private-app',role:'read'});assert.throws(()=>policy.validatePolicy(bad));
});
