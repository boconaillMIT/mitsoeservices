// Translate common work requests into fund-purpose concepts, without changing
// the original description or treating these concepts as spending permission.
export function accountPurposeIntent(description){
 const text=String(description||'').toLowerCase(),purposes=new Set(),reasons=[];
 const classroom=/\b(?:classrooms?|lecture halls?|seminar rooms?|teaching labs?|courses?|instructional|teaching|academic programs?)\b/.test(text);
 const technology=/\b(?:av|a\/v|audio[- ]?visual|zoom|webcams?|projectors?|microphones?|speakers?|video[- ]?conferenc\w*|lecture[- ]?capture|hybrid|computers?|laptops?|monitors?|screens?|software|technology|equipment)\b/.test(text);
 if(classroom){purposes.add('teaching');if(technology){purposes.add('equipment');reasons.push('Classroom AV, conferencing or technology upgrades support teaching and instructional equipment.');}}
 if(technology)purposes.add('equipment');
 if(/\b(?:department(?:al)?|office|staff|administrative)\b/.test(text)&&technology){purposes.add('admin');reasons.push('Department or office technology is an administrative equipment expense.');}
 if(/\b(?:renovat\w*|refurbish\w*|construction|rewir\w*|building work)\b/.test(text))purposes.add('renovation');
 if(/\b(?:conference|airfare|travel|flights?)\b/.test(text))purposes.add('travel');
 for(const [key,pattern]of Object.entries({research:/\bresearch\b/,fellowship:/\bfellowships?\b/,teaching:/\b(?:teach\w*|instruction\w*|education\w*)\b/,equipment:/\b(?:equipment|instruments?|supplies)\b/,student:/\bstudents?\b/,salary:/\b(?:salary|salaries|benefits)\b/}))if(pattern.test(text))purposes.add(key);
 return {purposes:[...purposes],reasons,expanded:[description,...purposes].join(' ')};
}

export function broadDepartmentEvidence(rule,{school=false}={}){
 // Only account-specific source passages establish broad discretion. General
 // cross-fund notes, current balances and user request words cannot establish it.
 return (rule?.evidence||[]).find(e=>{
  const text=String(e.text||'');
  if(school)return !/\b(?:not|isn.t|is not)\s+(?:an?\s+)?(?:unrestricted|(?:school|dean.s?)\s+discretionary)\b/i.test(text)&&/\b(?:unrestricted|(?:school|dean.s?)\s+discretionary|discretion of (?:the )?(?:school|dean)|(?:school|dean).s discretion)\b/i.test(text);
  return !/\bnot\s+(?:a\s+)?(?:department(?:al)?\s+)?discretionary\b/i.test(text)&&/\b(?:discretion of (?:the )?department|department(?:al)? discretionary|(?:fully|completely|entirely) discretionary|department(?:'s)? discretion)\b/i.test(text);
 });
}

export function relatedGibPurpose(account,intent){
 if(!account||!/^1\d{6}$/.test(account.account)||account.control!=='DP')return null;
 const text=[account.name,account.classification].filter(Boolean).join(' '),has=k=>intent.purposes.includes(k);
 // Specific staff, faculty, course, personnel or holding budgets retain their scope.
 if(/\b(?:suspense|hold(?:ing)?|tuition|fellowship|payroll|insurance|backstop|overrun|earmark\w*|pending|personnel)\b/i.test(text))return null;
 if(has('teaching')&&!has('admin')&&/\b(?:staff|faculty)\b/i.test(text))return null;
 const matches=[
  ['teaching',/\b(?:academic programs?|teaching|instruction\w*|classrooms?|classes|it class|digital education)\b/i,'academic-program, classroom or teaching support'],
  ['equipment',/\b(?:it class|information technology|computers?|av|audio[- ]?visual|digital education)\b/i,'classroom technology or equipment'],
  ['travel',/\btravel\b/i,'travel'],
  ['admin',/\b(?:it staff|administration|headquarters costs|admin expenses|office)\b/i,'department administration'],
  ['research',/\bresearch\b/i,'research']
 ];
 const match=matches.find(([purpose,pattern])=>has(purpose)&&pattern.test(text));
 return match?'The GIB account name indicates '+match[2]+'. Confirm that this expense belongs within that budget.':null;
}
