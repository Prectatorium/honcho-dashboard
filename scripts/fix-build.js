#!/usr/bin/env node
/**
 * Post-build fix for SvelteKit adapter-static.
 *
 * Replaces `document.currentScript.parentElement` with
 * `document.getElementById("app") || document.currentScript.parentElement`
 * in the built index.html to handle environments where currentScript is null.
 */

import { readFileSync, writeFileSync } from 'node:fs';

const INDEX = 'build/index.html';

let html;
try {
  html = readFileSync(INDEX, 'utf-8');
} catch {
  console.error(`Error: ${INDEX} not found. Run vite build first.`);
  process.exit(1);
}

const oldCode = 'const element = document.currentScript.parentElement;';
const newCode = 'const element = document.getElementById("app") || document.currentScript.parentElement;';

if (html.includes(oldCode)) {
  html = html.replace(oldCode, newCode);
  writeFileSync(INDEX, html);
  console.log('✅ Fixed: getElementById("app") fallback added');
} else if (html.includes(newCode)) {
  console.log('✅ Already fixed');
} else {
  console.warn('⚠️  Could not find the inline script to patch. SvelteKit version may have changed.');
  process.exit(1);
}
