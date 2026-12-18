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
