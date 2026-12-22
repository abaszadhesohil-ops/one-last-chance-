// Production build: clean www/, copy static files, type-check and compile.
import { rmSync, cpSync } from 'node:fs';
import { execSync } from 'node:child_process';
rmSync('www', { recursive: true, force: true });
cpSync('public', 'www', { recursive: true });
execSync('tsc -p tsconfig.json', { stdio: 'inherit' });
console.log('Built to www/');
