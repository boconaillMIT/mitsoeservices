// Deduplicate source passages even when an importer prefixes the section heading.
export function uniqueSuggestionEvidence(entries){
 const normalize=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const result=[];
 for(const entry of entries){
  const text=normalize(entry.text);if(!text)continue;
  const duplicate=result.find(e=>{const old=normalize(e.text);return old===text||Math.min(old.length,text.length)>=80&&(old.includes(text)||text.includes(old));});
  if(!duplicate)result.push(entry);
 }
 return result;
}
