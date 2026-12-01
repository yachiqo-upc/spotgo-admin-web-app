import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const configuredApi = process.env.SPOTGO_API_BASE_URL?.trim();
let apiUrl;
try {
  apiUrl = new URL(configuredApi);
  if (
    apiUrl.protocol !== 'https:' ||
    apiUrl.username || apiUrl.password || apiUrl.search || apiUrl.hash ||
    !/^\/api\/v1\/?$/.test(apiUrl.pathname)
  ) {
    throw new Error('Unexpected API base URL');
  }
} catch {
  process.exitCode = 1;
  console.error('Set SPOTGO_API_BASE_URL to the HTTPS backend base, ending in /api/v1.');
}

if (apiUrl && !process.exitCode) {
  const result = spawnSync(process.execPath, [
    'node_modules/@angular/cli/bin/ng.js',
    'build',
    '--configuration',
    'production',
  ], { stdio: 'inherit' });

  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);

  const indexPath = 'dist/spotgo-admin-web-app/browser/index.html';
  const index = readFileSync(indexPath, 'utf8');
  if (!index.includes('<head>')) throw new Error('The Angular index is missing its head element.');
  const apiBase = `${apiUrl.origin}/api/v1`.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
  const meta = `<meta name="spotgo-api-base" content="${apiBase}">`;
  writeFileSync(indexPath, index.replace('<head>', `<head>\n  ${meta}`));
}
