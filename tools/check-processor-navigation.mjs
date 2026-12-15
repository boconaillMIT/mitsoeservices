// Verify the actual bundled menu, not just the current source, before release.
// Usage: node tools/check-processor-navigation.mjs <function.zip> ...
import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {unzipSync} from 'fflate';
for(const filename of process.argv.slice(2)){
 const zip=unzipSync(fs.readFileSync(filename));
 const entry=Object.keys(zip).find(k=>/\/netlify\/functions\/[^/]+\.mjs$/.test(k));
 assert(entry,'Missing function entry: '+filename);
 const source=Buffer.from(zip[entry]).toString();
 const navigation=source.match(/function mainNavigation\([\s\S]*?\n    }\n    module.exports = \{ mainNavigation \};/);
 assert(navigation,'Missing bundled navigation: '+filename);
 assert(source.includes('commitmentsProcessor:'),'Missing school-wide writer capability: '+filename);
 const context={module:{exports:{}}};vm.runInNewContext(navigation[0],context);
 const render=context.module.exports.mainNavigation,link='href="/soe-hq/commitments-processor"';
 for(const [auth,expected]of [[{schoolAdmin:true},true],[{schoolAccess:true,visibility:{commitmentsProcessor:true,rct:true}},true],[{schoolAccess:true,visibility:{commitmentsProcessor:false,rct:true}},false],[{visibility:{rct:true}},false]])assert.equal(render(auth).includes(link),expected,filename);
 console.log('Verified deployed navigation permissions: '+filename);
}
