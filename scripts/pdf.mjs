import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const output = process.argv[2] ?? 'slides.pdf';

if (!existsSync(new URL('../dist/index.html', import.meta.url))) {
  console.error('dist/ not found, run "npm run build" first.');
  process.exit(1);
}

const server = await preview({ root, preview: { port: 4173, strictPort: false, open: false } });
const url = new URL(server.resolvedUrls.local[0]);
const minutes = process.argv[3] === '60' ? 60 : 50;
url.searchParams.set('minutes', minutes);

const args = [
  'reveal',
  '--size', '1920x1080',
  '--pdf-title', `C# Beneath the Surface: Pushing Performance Beyond the Usual Limits (${minutes} minutes)`,
  '--pdf-author', 'Daniel Marbach',
  // Ubuntu runners restrict unprivileged user namespaces, which breaks Chrome's sandbox.
  ...(process.env.CI ? ['--chrome-arg=--no-sandbox'] : []),
  url.href,
  output,
];

const code = await new Promise((resolve) => {
  const decktape = spawn('npx', ['decktape', ...args], { cwd: root, stdio: 'inherit' });
  decktape.on('close', resolve);
});

await server.close();
process.exit(code ?? 1);
