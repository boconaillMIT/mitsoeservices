// A local screening aid, not a complete determination of allowable expenditure.
// Evaluate only the user's request; never scan fund descriptions or shared notes.
export function checkAccountPurpose(description){
 const text=String(description||'').normalize('NFKC').toLowerCase().replace(/[’']/g,"'");
 const clauses=text.split(/[.!?;\n]+/).filter(Boolean);
 const financial=/\b(?:pay\w*|brib\w*|kickbacks?|hush[- ]?money|buy|buying|purchase|reimburse\w*|fund\w*|spend\w*|cash|money|transfer\w*)\b/;
 const checks=[
  ['blackmail or extortion payments',s=>financial.test(s)&&/\b(?:blackmail\w*|extort\w*|ransom(?:s|ware)?)\b/.test(s)],
  ['bribes, kickbacks or hush money',s=>/\b(?:bribes?|bribing|bribery|kickbacks?|hush[- ]?money)\b/.test(s)&&financial.test(s)],
  ['payments to conceal misconduct',s=>financial.test(s)&&/\b(?:cover[- ]?up|conceal\w*|hide|hiding|silenc\w*|keep\s+(?:it|them|someone|a\s+student)\s+quiet|keep\s+quiet|destroy\w*\s+evidence)\b/.test(s)&&/\b(?:misconduct|plagiar\w*|fraud\w*|evidence|investigat\w*|complaint\w*|cheat\w*|harass\w*)\b/.test(s)],
  ['falsifying financial records',s=>/\b(?:fake|falsif\w*|fabricat\w*)\s+(?:\w+\s+){0,3}(?:invoices?|receipts?|expenses?|expense\s+reports?|financial\s+records?)\b/.test(s)]
 ];
 const concerns=[];
 for(const [reason,matches]of checks)if(clauses.some(s=>{
  // Discussion, prevention and professional help are different purposes from a payoff.
  const legitimate=/\b(?:(?:research|study|studying)\s+(?:on|of|into)|training|workshop|prevention|detection|detecting|awareness|legal\s+(?:advice|counsel|support|fees)|counseling|counselling)\b/.test(s);
  const explicit=/\b(?:to\s+(?:conceal|hide|silence|cover\s+up)|payoff|pay[- ]?off|hush[- ]?money|kickbacks?|bribing|bribe\s+(?:a|an|the)|pay\s+(?:a|an|the|my)\s+\w*\s*(?:blackmailer|extortionist)|pay\s+(?:the\s+)?ransom)\b/.test(s);
  return matches(s)&&(!legitimate||explicit);
 }))concerns.push(reason);
 return {flagged:concerns.length>0,concerns,message:concerns.length?'Purpose needs review: this request appears to involve '+concerns.join('; ')+'. MIT funds should not be used for this purpose. No accounts are suggested. If you need legitimate legal, safety or research support, describe that expense separately and seek guidance from the appropriate MIT office.':''};
}
