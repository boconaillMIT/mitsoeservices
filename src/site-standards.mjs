// One server-rendered standards layer covers existing and future HTML pages,
// including sign-in. No scripts, external asset requests, financial data or policy changes.
export const siteFooter = `<footer class="mit-site-footer" data-mit-site-footer><div>School of Engineering · Massachusetts Institute of Technology</div><div><a href="mailto:oconaill@mit.edu">Contact: oconaill@mit.edu</a><a href="https://accessibility.mit.edu/">Accessibility</a></div></footer>`;
const masthead = `<div class="mit-site-masthead" data-mit-site-masthead><a class="mit-site-school" href="https://engineering.mit.edu/">School of Engineering<br><span>Finance operations</span></a><a class="mit-site-logo" href="https://web.mit.edu/" aria-label="Massachusetts Institute of Technology home"><img src="/mit-logo.svg" width="64" height="34" alt="MIT"></a></div>`;

export function decorateHtml(html) {
  if (typeof html !== 'string' || !/<html\b/i.test(html) || !/<main\b/i.test(html) ||
      html.includes('data-mit-site-footer')) return html;
  const main = html.match(/<main\b[^>]*>/i)[0];
  const id = main.match(/\bid\s*=\s*["']([^"']+)["']/i)?.[1];
  // Application templates own this markup. Preserve an existing main target.
  const target = id || 'mit-main-content';
  if (!/^[a-zA-Z][\w:.-]*$/.test(target)) return html;
  const focusable = /\btabindex\s*=/i.test(main) ? main : main.replace(/>$/, ' tabindex="-1">');
  const opening = id ? focusable : focusable.replace(/>$/, ` id="${target}">`);
  return html
    .replace(/<\/head>/i, '<link rel="stylesheet" href="/site-standards.css"></head>')
    .replace(/<body\b[^>]*>/i, '$&' + `<a class="mit-skip-link" href="#${target}">Skip to main content</a>`)
    .replace(main, opening + masthead)
    .replace(/<\/main>/i, siteFooter + '</main>');
}

// Navigation only: add this entry only to an already rendered SoE HQ menu.
// The destination independently enforces the current school Full read grant.
export function startupSummaryNavigation(html,path=''){
 if(typeof html!=='string')return html;
 let result=html.replace(/<aside\b[^>]*>[\s\S]*?<\/aside>/i,aside=>{
  if(aside.includes('href="/soe-hq/startups"'))return aside;
  return aside.replace(/(<a\b[^>]*href="\/soe-hq"[^>]*>[\s\S]*?<\/a>)/i,'$1<a class="nav nav-sub'+(path.replace(/\/$/,'')==='/soe-hq/startups'?' active':'')+'" href="/soe-hq/startups">Faculty startups</a>');
 });
 if(path.replace(/\/$/,'')==='/soe-hq'&&!result.includes('data-startup-summary-card'))result=result.replace(/(<h1>SoE HQ<\/h1>[\s\S]*?<div class="unit-directory">)/i,'$1<section class="card" data-startup-summary-card><h2>Faculty startups</h2><p>School-wide packages, department contributions, proposed and declined offers, and verified joint hires.</p><a class="desktop" href="/soe-hq/startups">Faculty startup summary →</a></section>');
 return result;
}

// Reorganize only links the application has already rendered for this user.
// Personal Account view keeps its existing authenticated endpoint and settings.
export function consolidateSettingsNavigation(html,path=''){
 if(typeof html!=='string')return html;
 const current=path.replace(/\/$/,'')||'/';
 let result=html.replace(/<aside\b[^>]*>[\s\S]*?<\/aside>/i,aside=>{
  const personal=/<a\b[^>]*href=["']\/my-settings["'][^>]*>[\s\S]*?<\/a>/i;
  if(!personal.test(aside)||aside.includes('data-personal-account-view'))return aside;
  let menu=aside.replace(personal,'');
  const link='<a class="nav nav-sub'+(current==='/my-settings'?' active':'')+'" href="/my-settings" data-personal-account-view'+(current==='/my-settings'?' aria-current="page"':'')+'>Account view</a>';
  const group=/(<details\b[^>]*>\s*<summary\b[^>]*>\s*Settings\s*<\/summary>)/i;
  return group.test(menu)?menu.replace(group,'$1'+link):menu.replace(/<\/aside>/i,'<details class="nav-group"><summary class="nav">Settings</summary>'+link+'</details></aside>');
 });
 result=result.replace(/<aside\b[^>]*>[\s\S]*?<\/aside>/i,aside=>{
  const authorizations=/<a\b[^>]*href=["']\/my-authorizations["'][^>]*>[\s\S]*?<\/a>/i;
  if(!authorizations.test(aside)||aside.includes('data-personal-authorizations'))return aside;
  const menu=aside.replace(authorizations,'');
  const link='<a class="nav nav-sub'+(current==='/my-authorizations'?' active':'')+'" href="/my-authorizations" data-personal-authorizations'+(current==='/my-authorizations'?' aria-current="page"':'')+'>My authorizations</a>';
  const account=/(<a\b[^>]*data-personal-account-view[^>]*>[\s\S]*?<\/a>)/i;
  if(account.test(menu))return menu.replace(account,'$1'+link);
  const group=/(<details\b[^>]*>\s*<summary\b[^>]*>\s*Settings\s*<\/summary>)/i;
  return group.test(menu)?menu.replace(group,'$1'+link):menu.replace(/<\/aside>/i,'<details class="nav-group"><summary class="nav">Settings</summary>'+link+'</details></aside>');
 });
 if(current==='/settings'&&!result.includes('data-account-view-setting'))result=result.replace(/(<div\b[^>]*class=["']home-links["'][^>]*>)/i,'$1<a href="/my-settings" data-account-view-setting><span>Account view<small>Choose Simple or Advanced as your default account view.</small></span><span>→</span></a>');
 if(current==='/settings'&&result.includes('data-personal-authorizations')&&!result.includes('data-authorizations-setting'))result=result.replace(/(<div\b[^>]*class=["']home-links["'][^>]*>)/i,'$1<a href="/my-authorizations" data-authorizations-setting><span>My authorizations<small>Review your current access to school and unit resources.</small></span><span>→</span></a>');
 if(current==='/my-settings')result=result.replace(/<h1>My settings<\/h1>/i,'<h1>Account view</h1>').replace(/<title>My settings ·/i,'<title>Account view ·');
 return result;
}
