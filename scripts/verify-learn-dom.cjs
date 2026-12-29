/* eslint-disable @typescript-eslint/no-require-imports -- playwright uses CommonJS require */
/* DOM-level verification of the Learn experience. */
const { chromium } = require('playwright');

const results = [];
function check(name, ok, detail = '') {
  const line = `${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`;
  results.push(line);
  console.log(line);
}

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const consoleErrors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text().slice(0, 120)); });
  page.on('pageerror', (err) => consoleErrors.push('PAGEERROR: ' + String(err).slice(0, 120)));

  /** Click-and-wait: React may not be hydrated yet — retry until effect. */
  async function clickUntil(locator, effectFn, attempts = 24, pause = 800) {
    for (let i = 0; i < attempts; i++) {
      await locator.click().catch(() => {});
      if (await effectFn()) return true;
      await page.waitForTimeout(pause);
    }
    return await effectFn();
  }

  // ── /learn homepage ──
  await page.goto('http://localhost:3000/learn', { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(2500);
  const h1 = await page.textContent('h1');
  check('learn h1', /Learn AI/.test(h1 || ''), h1?.slice(0, 60));
  const cards = await page.locator('article').count();
  check('catalog has 13 courses', cards === 13, `found ${cards}`);
  const jsonLd = await page.locator('script[type="application/ld+json"]').textContent();
  check('JSON-LD present', /ItemList/.test(jsonLd) && /Hugging Face/.test(jsonLd));
  const statsSection = await page.locator('section').first().textContent();
  check('stats render', /Free courses/.test(statsSection || '') && /\$0/.test(statsSection || ''));
  const myLearning = await page.getByText('My Learning').count();
  check('My Learning panel', myLearning > 0);

  // category filter (hydration-resilient)
  const agentsTab = page.getByRole('tab', { name: 'AI Agents' });
  await clickUntil(
    agentsTab,
    async () => (await page.locator('article').count()) === 3
  );
  const filtered = await page.locator('article').count();
  check('category filter AI Agents → 3', filtered === 3, `found ${filtered}`);
  await page.getByRole('tab', { name: 'All' }).click();

  // ── course page: llm-course ──
  await page.goto('http://localhost:3000/learn/llm-course', { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(6000); // dev-mode hydration can lag under memory pressure
  const courseH1 = await page.textContent('h1');
  check('llm course h1', /LLM Course/.test(courseH1 || ''), courseH1?.slice(0, 40));
  const hfLink = await page.locator('a[href*="huggingface.co/learn/llm-course"]').first().getAttribute('href');
  check('canonical HF link', hfLink === 'https://huggingface.co/learn/llm-course', hfLink);
  const unitTwo = page.locator('section[aria-labelledby="syllabus-heading"] article').nth(1);
  await clickUntil(
    unitTwo.locator('button[aria-expanded]'),
    async () => (await unitTwo.locator('li').count()) > 3
  );
  const ghLinks = await page.locator('a[href*="github.com/huggingface/course"]').count();
  check('GitHub source links', ghLinks >= 6, `${ghLinks} links`);
  const syllabusUnits = await page.locator('section[aria-labelledby="syllabus-heading"] article').count();
  check('syllabus units render', syllabusUnits === 14, `${syllabusUnits} units`);
  // expand unit 2 & click a lesson checkbox
  await page.locator('section[aria-labelledby="syllabus-heading"] article').nth(1).locator('button[aria-expanded]').click();
  await page.waitForTimeout(300);
  const firstCheck = page.locator('section[aria-labelledby="syllabus-heading"] li button[role="checkbox"]').first();
  const checkedOk = await clickUntil(
    firstCheck,
    async () => (await firstCheck.getAttribute('aria-checked')) === 'true'
  );
  check('lesson checkbox marks complete', checkedOk, `aria-checked=${await firstCheck.getAttribute('aria-checked')}`);
  const stored = await page.evaluate(() => localStorage.getItem('leadreach-learn-progress-v1'));
  check('progress persisted to localStorage', /llm-course/.test(stored || ''), (stored || '').slice(0, 80));
  // progress bar in header updated
  const progressText = await page.locator('section[aria-labelledby="syllabus-heading"]').locator('text=/1\\/103 lessons/').count();
  check('syllabus progress text updates', progressText > 0);

  // quiz section
  const quizHeading = await page.getByText('Graduation Quiz').count();
  check('graduation quiz present', quizHeading > 0);
  await clickUntil(
    page.getByRole('button', { name: 'Start quiz' }).first(),
    async () => (await page.locator('legend').count()) > 0
  );
  const question = await page.locator('legend').first().textContent();
  check('quiz question renders', /pipeline|tokenizer/i.test(question || ''), question?.slice(0, 50));
  // answer all 5 with the first option and submit
  for (let i = 0; i < 5; i++) {
    await page.locator('fieldset button[role="radio"]').first().click();
    await page.waitForTimeout(150);
    const nextBtn = page.getByRole('button', { name: 'Next', exact: true });
    const submitBtn = page.getByRole('button', { name: 'Submit', exact: true });
    if (await nextBtn.count()) await nextBtn.click();
    else await submitBtn.click();
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(600);
  const resultText = await page.locator('section[aria-labelledby="quiz-result-heading"]').textContent();
  check('quiz result renders with score', /scored|Almost/.test(resultText || ''), resultText?.slice(0, 60));
  const quizStored = await page.evaluate(() => localStorage.getItem('leadreach-learn-progress-v1'));
  check('quiz result persisted', /"quiz"/.test(quizStored || ''));
  // certificate locked state
  const certText = await page.locator('section[aria-labelledby="certificate-heading"]').textContent();
  check('certificate locked until complete', /unlock/i.test(certText || ''), certText?.slice(0, 80));

  // ── landing page: Learn pill trigger + panel ──
  // The first (cold) load of the Spline-heavy landing page can break React
  // hydration (pre-existing issue); a reload always hydrates. When hydrated,
  // the pill opens the panel — when not, its native anchor fallback carries
  // the visitor to /learn (also verified below via pillHref).
  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(3000);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(6000);
  const pill = page.locator('a[aria-label^="Learn — open"]');
  const pillCount = await pill.count();
  check('Learn pill on landing page', pillCount === 1, `${pillCount} found`);
  const pillText = (await pill.textContent()) || '';
  check('pill shows Learn + Free badge', /Learn/.test(pillText) && /Free/.test(pillText), pillText.trim());
  const pillHref = await pill.getAttribute('href');
  check('pill anchors to /learn (SSR-safe)', pillHref === '/learn', pillHref || '');
  // Retry-click until hydration completes (the Spline-heavy landing page can
  // take a few seconds before React attaches event handlers).
  let panelCourses = 0;
  for (let attempt = 0; attempt < 12; attempt++) {
    const btn = page.getByRole('link', { name: /Learn — open/i });
    const err = await btn.click().then(() => null).catch((e) => String(e).slice(0, 150));
    await page.waitForTimeout(1000);
    panelCourses = await page.locator('[role="dialog"] nav a').count();
    if (attempt < 3) {
      console.log(`[panel retry ${attempt}] err=${err} expanded=${await btn.getAttribute('aria-expanded')} courses=${panelCourses}`);
    }
    if (panelCourses > 0) break;
  }
  check('panel lists 13 courses', panelCourses === 13, `${panelCourses} courses`);
  const uniLink = await page.locator('[role="dialog"] a[href="/learn"]').count();
  check('university entrance link', uniLink > 0);
  const searchBox = page.getByLabel('Search courses');
  await searchBox.fill('agents');
  await page.waitForTimeout(300);
  const filteredPanel = await page.locator('[role="dialog"] nav a').count();
  check('panel search filters', filtered >= 1 && filteredPanel < 13, `${filteredPanel} results`);
  // link navigates to course page
  await page.keyboard.press('Escape');
  for (let attempt = 0; attempt < 8; attempt++) {
    await page.getByRole('link', { name: /Learn — open/i }).click().catch(() => {});
    await page.waitForTimeout(800);
    if ((await page.locator('[role="dialog"] nav a').count()) > 0) break;
  }
  await page.locator('[role="dialog"] nav a').first().click();
  await page.waitForURL(/\/learn\//, { timeout: 60000 });
  check('panel course link navigates', /\/learn\/.+/.test(page.url()), page.url());
  const pillOnCoursePage = await page.locator('a[aria-label^="Learn — open"]').count();
  check('pill hidden inside /learn', pillOnCoursePage === 0);

  // ── /about: pill present on landing-related sub-page ──
  await page.goto('http://localhost:3000/about', { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(3000); // let hydration start the cookie-poll subscription
  check('pill on /about', (await page.locator('a[aria-label^="Learn — open"]').count()) === 1);
  // logged-in simulation: set a supabase session cookie → pill hides
  await page.evaluate(() => { document.cookie = 'sb-demo123-auth-token=fake; path=/'; });
  let hiddenCount = 1;
  for (let i = 0; i < 15; i++) {
    await page.waitForTimeout(1000);
    hiddenCount = await page.locator('a[aria-label^="Learn — open"]').count();
    if (hiddenCount === 0) break;
  }
  check('pill hidden for logged-in user', hiddenCount === 0);

  // ── check a cookbook page renders ──
  await page.goto('http://localhost:3000/learn/ai-cookbook', { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(2500);
  const cookbookH1 = await page.textContent('h1');
  check('cookbook course renders', /Open-Source AI Cookbook/.test(cookbookH1 || ''), cookbookH1?.slice(0, 50));
  const llmRecipes = page.locator('section[aria-labelledby="syllabus-heading"] article').nth(1);
  await clickUntil(
    llmRecipes.locator('button[aria-expanded]'),
    async () => (await llmRecipes.locator('li').count()) > 3
  );
  const recipeLinks = await page.locator('a[href*="huggingface.co/cookbook/"]').count();
  check('recipe HF links', recipeLinks >= 10, `${recipeLinks} links`);

  console.log(results.join('\n'));
  console.log('\nConsole errors:', consoleErrors.length ? consoleErrors.slice(0, 10) : 'none');
  await browser.close();
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(2); });
