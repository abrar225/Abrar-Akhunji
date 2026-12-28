/**
 * Pages arrive pre-rendered, then the app replaces that markup. On a slow machine
 * a test can pick up an element just before it is replaced. This makes every
 * page.goto() in the browser wait for the app, except where JavaScript is off.
 */
export function waitForLivePages(browser) {
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (options = {}) => {
    const context = await newContext(options);
    if (options.javaScriptEnabled === false) return context;
    const newPage = context.newPage.bind(context);
    context.newPage = async () => {
      const page = await newPage();
      const goto = page.goto.bind(page);
      page.goto = async (...args) => {
        const response = await goto(...args);
        await page.locator('.patch-shell:not(.patch-static)').waitFor({ state: 'attached' });
        return response;
      };
      return page;
    };
    return context;
  };
  return browser;
}
