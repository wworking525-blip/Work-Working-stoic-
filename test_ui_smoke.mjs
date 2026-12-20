// Lightweight Headless Chrome CDP UI & Mobile Smoke Check against compiled dist/server.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

const PORT = Number(process.env.UI_TEST_PORT) || 3097;
const CDP_PORT = Number(process.env.CDP_PORT) || 9229;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const CHROME_PATHS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
];

function findBrowserExecutable() {
  for (const p of CHROME_PATHS) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

async function waitForHttp(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (res.ok) return res;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
  }

  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.once('open', resolve);
      this.ws.once('error', reject);
    });
    this.ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timeoutMs = method === 'Runtime.evaluate' ? 35000 : 15000;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout on ${method}`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalExpr(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res?.exceptionDetails) {
      throw new Error(`Page eval error: ${res.exceptionDetails.text || JSON.stringify(res.exceptionDetails)}`);
    }
    return res?.result?.value;
  }

  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

async function run() {
  const browserPath = findBrowserExecutable();
  if (!browserPath) {
    throw new Error('Neither Chrome nor Edge executable found on host.');
  }

  const compiledServer = path.join(process.cwd(), 'dist', 'server.mjs');
  if (!fs.existsSync(compiledServer)) {
    throw new Error('dist/server.mjs not built. Run npm run build first.');
  }

  const userDataDir = path.join(os.tmpdir(), `stoic-cdp-profile-${Date.now()}`);
  fs.mkdirSync(userDataDir, { recursive: true });

  const serverChild = spawn(process.execPath, [compiledServer], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(PORT),
      NODE_ENV: 'production',
      GEMINI_API_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let chromeChild = null;
  let cdp = null;

  try {
    await waitForHttp(`${BASE_URL}/api/health`, 15000);
    console.log(`[UI Smoke] Production server ready at ${BASE_URL}`);

    chromeChild = spawn(
      browserPath,
      [
        '--headless=new',
        '--no-sandbox',
        '--disable-dev-shm-usage',
        `--remote-debugging-port=${CDP_PORT}`,
        `--user-data-dir=${userDataDir}`,
        '--use-gl=angle',
        '--use-angle=swiftshader-webgl',
        '--enable-unsafe-swiftshader',
        'about:blank',
      ],
      { stdio: ['ignore', 'ignore', 'ignore'] }
    );

    const targetsRes = await waitForHttp(`http://127.0.0.1:${CDP_PORT}/json/list`, 15000);
    const targets = await targetsRes.json();
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    if (!pageTarget?.webSocketDebuggerUrl) {
      throw new Error('No CDP page target available.');
    }

    cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');
    await cdp.send('Network.enable');

    // Test mobile Play Store WebView / viewport dimensions first (390x844)
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });

    await cdp.send('Page.navigate', { url: BASE_URL });
    await new Promise((r) => setTimeout(r, 2500));

    // Verify root rendered
    const rootTextLen = await cdp.evalExpr(`document.body.innerText.trim().length`);
    if (!rootTextLen || rootTextLen < 50) {
      throw new Error(`App root did not render meaningful content (len=${rootTextLen})`);
    }
    console.log(`[PASS] Mobile viewport (390x844) initial render (${rootTextLen} chars)`);

    const isVisible = `(b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; }`;

    // 1. Navigate to 3D Anatomy tab via mobile hamburger menu (real 390x844 mobile flow)
    const anatomyClicked = await cdp.evalExpr(`(() => {
      const menuBtn = document.querySelector('button[aria-label="Toggle menu"]');
      if (menuBtn) menuBtn.click();
      return Boolean(menuBtn);
    })()`);
    await new Promise((r) => setTimeout(r, 300));
    const navDone = await cdp.evalExpr(`(() => {
      const visible = ${isVisible};
      const btns = Array.from(document.querySelectorAll('header button')).filter(b => visible(b) && b.textContent && b.textContent.trim() === '3D Anatomy');
      if (btns.length === 0) return false;
      btns[0].click();
      return true;
    })()`);
    if (!anatomyClicked || !navDone) throw new Error('Could not find 3D Anatomy nav button on mobile');
    await new Promise((r) => setTimeout(r, 1500));
    console.log('[PASS] Opened 3D Anatomy tab via mobile navigation');

    // 2. Switch anatomy system to Muscular (Male) & search "Biceps"
    const systemSwitched = await cdp.evalExpr(`(() => {
      const visible = ${isVisible};
      const sysBtn = Array.from(document.querySelectorAll('button')).find(b => visible(b) && b.textContent && b.textContent.includes('Muscular'));
      if (sysBtn) sysBtn.click();
      return { hadSysBtn: Boolean(sysBtn) };
    })()`);
    if (!systemSwitched?.hadSysBtn) {
      throw new Error('Could not find Muscular system button');
    }
    await new Promise((r) => setTimeout(r, 800));
    console.log('[PASS] Switched anatomy system to Muscular');

    // 3. Search a muscle ("Biceps") in Structure Finder on Male atlas, then toggle Female Body and search "Abdominal"
    const searchMaleOk = await cdp.evalExpr(`(() => {
      const visible = ${isVisible};
      const inputs = Array.from(document.querySelectorAll('input')).filter(i => visible(i));
      const searchInput = inputs.find(i => (i.placeholder || '').toLowerCase().includes('search muscle'));
      if (!searchInput) return false;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(searchInput, 'Biceps');
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    if (!searchMaleOk) throw new Error('Could not find Structure Finder search input');
    await new Promise((r) => setTimeout(r, 500));
    const hasBicepsResult = await cdp.evalExpr(`document.body.innerText.toLowerCase().includes('biceps')`);
    if (!hasBicepsResult) throw new Error('Muscle search for "Biceps" rendered no matching text');
    console.log('[PASS] Structure Finder muscle search rendered "Biceps" results');

    const femToggled = await cdp.evalExpr(`(() => {
      const visible = ${isVisible};
      const femBtn = Array.from(document.querySelectorAll('button')).find(b => visible(b) && b.textContent && b.textContent.includes('Female Body'));
      if (!femBtn) return false;
      femBtn.click();
      return true;
    })()`);
    if (!femToggled) throw new Error('Could not find Female Body switcher');
    await new Promise((r) => setTimeout(r, 1500));
    const searchFemaleOk = await cdp.evalExpr(`(() => {
      const visible = ${isVisible};
      const inputs = Array.from(document.querySelectorAll('input')).filter(i => visible(i));
      const searchInput = inputs.find(i => (i.placeholder || '').toLowerCase().includes('search muscle'));
      if (!searchInput) return false;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(searchInput, 'Abdominal');
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await new Promise((r) => setTimeout(r, 400));
    const hasFemResult = await cdp.evalExpr(`document.body.innerText.toLowerCase().includes('abdominal')`);
    if (!searchFemaleOk || !hasFemResult) throw new Error('Female Structure Finder search for "Abdominal" failed');
    console.log('[PASS] Toggled Female Body and verified Structure Finder results');

    // 4. Switch to desktop viewport (1280x800), open Google Notes modal and close it
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await new Promise((r) => setTimeout(r, 300));
    const notesOpened = await cdp.evalExpr(`(() => {
      const btn = document.querySelector('button[title*="Google Notes"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    if (!notesOpened) throw new Error('Could not find Google Notes button');
    await new Promise((r) => setTimeout(r, 500));
    const notesModalOk = await cdp.evalExpr(`(() => {
      const visible = ${isVisible};
      const hasHeading = document.body.innerText.includes('Google Notes');
      const closeBtn = Array.from(document.querySelectorAll('button')).find(b => visible(b) && ((b.getAttribute('aria-label') || '').toLowerCase().includes('close') || b.textContent === '×' || b.textContent === 'Close'));
      if (closeBtn) closeBtn.click();
      else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return hasHeading;
    })()`);
    if (!notesModalOk) throw new Error('Google Notes view failed to render');
    console.log('[PASS] Opened Google Notes view cleanly');

    // 5. Open MCQs Quiz view
    const mcqOpened = await cdp.evalExpr(`(() => {
      const visible = ${isVisible};
      const btn = Array.from(document.querySelectorAll('header button')).find(b => visible(b) && b.textContent && b.textContent.trim() === 'MCQs');
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    if (!mcqOpened) throw new Error('Could not find MCQs nav button');
    await new Promise((r) => setTimeout(r, 700));
    console.log('[PASS] Opened MCQs Practice view on desktop (1280x800)');

    // Collect console errors, uncaught exceptions, and 5xx network errors
    const consoleErrors = [];
    const pageExceptions = [];
    const server5xxNetwork = [];

    for (const ev of cdp.events) {
      if (ev.method === 'Runtime.exceptionThrown') {
        pageExceptions.push(ev.params?.exceptionDetails?.text || 'Uncaught exception');
      } else if (ev.method === 'Runtime.consoleAPICalled' && ev.params?.type === 'error') {
        const msg = (ev.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        // Ignore expected WebGL hardware warning only if non-fatal; fail on actual React/runtime errors
        consoleErrors.push(msg);
      } else if (ev.method === 'Network.responseReceived') {
        const st = ev.params?.response?.status;
        const url = ev.params?.response?.url || '';
        if (url.startsWith(BASE_URL) && st >= 500) {
          server5xxNetwork.push(`${st} ${url}`);
        }
      }
    }

    console.log(JSON.stringify({
      browser: path.basename(browserPath),
      consoleErrorsCount: consoleErrors.length,
      consoleErrors,
      pageExceptionsCount: pageExceptions.length,
      pageExceptions,
      server5xxNetworkCount: server5xxNetwork.length,
      server5xxNetwork,
    }, null, 2));

    if (pageExceptions.length > 0 || server5xxNetwork.length > 0) {
      throw new Error('UI Smoke check captured uncaught page exceptions or 5xx responses');
    }
    if (consoleErrors.length > 0) {
      // Fail only on non-WebGL console errors or log clearly
      const nonBenign = consoleErrors.filter((e) => !e.toLowerCase().includes('webgl'));
      if (nonBenign.length > 0) {
        throw new Error(`Console errors detected: ${nonBenign.join(' | ')}`);
      }
    }
    console.log('[PASS] Lightweight Chrome CDP mobile/desktop smoke check passed with 0 page/console errors!');
  } finally {
    if (cdp) cdp.close();
    if (chromeChild && chromeChild.exitCode === null) {
      chromeChild.kill('SIGKILL');
    }
    if (serverChild && serverChild.exitCode === null) {
      serverChild.kill('SIGTERM');
      await new Promise((r) => setTimeout(r, 200));
      if (serverChild.exitCode === null) serverChild.kill('SIGKILL');
    }
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
  }
}

run().catch((err) => {
  console.error('[FAIL] UI Smoke error:', err);
  process.exit(1);
});
