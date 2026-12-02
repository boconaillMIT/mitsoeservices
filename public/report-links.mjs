const tables={account:'br2xvsvpw',payment:'bs2mgyyvx'};
export function quickbaseRecordUrl(kind,id){
 const rid=String(id??'');return tables[kind]&&/^[1-9]\d*$/.test(rid)?`https://mit.quickbase.com/db/${tables[kind]}?a=dr&rid=${rid}`:null;
}
export function reportRecordLink(doc,kind,id,label){
 const url=quickbaseRecordUrl(kind,id),node=doc.createElement(url?'a':'span');node.textContent=label;
 if(url){node.href=url;node.target='_blank';node.rel='noopener noreferrer';node.title='Open '+(kind==='account'?'cost object':'payment')+' record in QuickBase';}return node;
}
