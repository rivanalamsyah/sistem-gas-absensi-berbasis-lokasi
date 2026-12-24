/**
 * Generator frontend/public/config/env.js untuk Environment Development & Production
 * Penggunaan:
 *   node frontend/scripts/build-env.js development
 *   node frontend/scripts/build-env.js production
 * Membaca dari .env.<env> (jika ada) atau environment variables:
 *   APP_ENV, TRANSPORT_MODE (GATEWAY|GAS_DIRECT), API_ENDPOINT, REQUEST_TIMEOUT_MS
 */
const fs = require('fs');
const path = require('path');

const envName = process.argv[2] || process.env.APP_ENV || 'production';
const envFile = path.resolve(process.cwd(), `.env.${envName}`);
const fileVars = {};

if (fs.existsSync(envFile)) {
  const lines = fs.readFileSync(envFile, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    fileVars[k] = v;
  }
}

const getVar = (k, fallback) => process.env[k] || fileVars[k] || fallback;

const config = {
  environment: getVar('APP_ENV', envName),
  transportMode: getVar('TRANSPORT_MODE', 'GATEWAY'),
  apiEndpoint: getVar('API_ENDPOINT', '/api/dispatch'),
  requestTimeoutMs: Number(getVar('REQUEST_TIMEOUT_MS', '25000'))
};

if (config.transportMode !== 'GATEWAY' && config.transportMode !== 'GAS_DIRECT') {
  console.error('TRANSPORT_MODE harus GATEWAY atau GAS_DIRECT.');
  process.exit(1);
}

const outPath = path.resolve(__dirname, '..', 'public', 'config', 'env.js');
const content = `// Generated automatically for environment: ${config.environment}\nwindow.__APP_CONFIG__ = ${JSON.stringify(config, null, 2)};\n`;
fs.writeFileSync(outPath, content, 'utf8');
console.log(`Generated ${outPath} (${config.environment} / ${config.transportMode} -> ${config.apiEndpoint})`);
