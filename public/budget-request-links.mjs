export function rollupLink(cycle,id){return /^fy\d{2}$/.test(cycle||'')&&/^\d{1,12}$/.test(String(id||''))?`/soe-hq/budget/${cycle}/meeting#ask-${id}`:null;}
