const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  const base = process.env.BASE_URL || 'http://phoxsee_frontend:3000';
  console.log('Opening', base);
  await page.goto(base, { waitUntil: 'networkidle' });

  // Try to find first input and button
  const input = await page.$('input[type="text"], input[type="url"], input[placeholder]');
  if (!input) {
    console.error('No input found on page');
    await browser.close();
    process.exit(2);
  }
  await input.fill('example.com');

  // Try to find a submit button
  let button = await page.$('button[type="submit"], button:has-text("Scan"), button:has-text("Start"), button');
  if (!button) {
    console.error('No button found on page');
    await browser.close();
    process.exit(2);
  }

  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle', timeout: 10000 }).catch(() => null),
    button.click().catch(() => null),
  ]);

  // After action, capture current URL and some page text
  const url = page.url();
  const content = await page.content();
  console.log('After submit URL:', url);
  console.log('Page length:', content.length);

  // Take a screenshot and save to /tmp
  const screenshotPath = '/tmp/ui_smoke.png';
  await page.screenshot({ path: screenshotPath, fullPage: true });
  console.log('Screenshot saved to', screenshotPath);

  await browser.close();
  process.exit(0);
})();
