export const site = {
  name: 'Blood Browser',
  title: 'Blood Browser by Context.dev',
  description: 'A whole browser in one 26 MB file, built for scraping and automation. It works with Playwright, Puppeteer and Selenium.',
  repo: 'https://github.com/context-dot-dev/blood-browser',
  /** Where the site will live, for canonical and social addresses. */
  url: 'https://bloodbrowser.context.dev',
  /** Every link to Context.dev: a short link that counts visits from this site. Keep rel="noopener" without noreferrer. */
  context: 'https://link.context.dev/blood',
  clone: 'git@github.com:context-dot-dev/blood-browser.git',
  branch: 'main',
};

/** Runs before the first paint, so neither theme flashes. next-themes in the docs uses the same key. */
export const themeScript = `(function(d){d.classList.add('js');var t;try{t=localStorage.getItem('theme')}catch(e){}if(t==='dark'||((!t||t==='system')&&matchMedia('(prefers-color-scheme:dark)').matches))d.classList.add('dark')})(document.documentElement)`;
