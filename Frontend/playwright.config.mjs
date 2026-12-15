import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from '@playwright/test';

function findBrowserExecutable() {
  if (process.env.PLAYWRIGHT_CHROME_PATH && fs.existsSync(process.env.PLAYWRIGHT_CHROME_PATH)) {
    return process.env.PLAYWRIGHT_CHROME_PATH;
  }

  const localAppData = process.env.LOCALAPPDATA || '';
  if (localAppData) {
    const msPlaywrightDir = path.join(localAppData, 'ms-playwright');
    if (fs.existsSync(msPlaywrightDir)) {
      const dirs = fs
        .readdirSync(msPlaywrightDir)
        .filter((name) => name.startsWith('chromium-'))
        .sort()
        .reverse();
      for (const dir of dirs) {
        const candidate = path.join(msPlaywrightDir, dir, 'chrome-win64', 'chrome.exe');
        if (fs.existsSync(candidate)) {
          return candidate;
        }
      }
    }
  }

  const fallbacks = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ];
  for (const candidate of fallbacks) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return undefined;
}

const executablePath = findBrowserExecutable();

export default defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  retries: 0,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:5173',
    headless: true,
    viewport: { width: 1366, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: executablePath ? { executablePath } : {},
  },
});
