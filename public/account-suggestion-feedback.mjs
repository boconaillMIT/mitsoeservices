const pattern=()=>/Account suggestion feedback\s*[\r\n]+\s*Action:\s*(Exclude|Allow)\s*[\r\n]+\s*Purpose:\s*([^\r\n]+)[\r\n]+\s*Reason:\s*([^\r\n]+)[\r\n]+\s*End account suggestion feedback/g;
const plain=text=>String(text||'').replace(/<br\s*\/?>|<\/(?:p|div)>/gi,'\n').replace(/<[^>]*>/g,' ');
export function suggestionFeedbackNote({purpose,reason,action='Exclude'}){
 purpose=String(purpose||'').trim().replace(/\s+/g,' ');reason=String(reason||'').trim().replace(/\s+/g,' ');
 if(!['Exclude','Allow'].includes(action)||!purpose||purpose.length>1000||!reason||reason.length>2500||/[\x00-\x1f]/.test(purpose+reason))throw Error('Enter a purpose and reason within the field limits.');
 return `Account suggestion feedback\nAction: ${action}\nPurpose: ${purpose}\nReason: ${reason}\nEnd account suggestion feedback`;
}
export const stripSuggestionFeedback=text=>plain(text).replace(pattern(),'');
export function excludedBySuggestionFeedback(text,query,normalize){
 let decision=null,specificity=0;
 for(const match of plain(text).matchAll(pattern())){
  const terms=normalize(match[2]).filter(t=>!/^fy\d{2,4}$/.test(t));
  if(terms.length&&terms.length>=specificity&&terms.every(t=>query.includes(t))){specificity=terms.length;decision=match[1];}
 }
 return decision==='Exclude';
}
