const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const authHtmlPath = path.join(root, 'frontend', 'public', 'auth.html');
const apiJsPath = path.join(root, 'frontend', 'src', 'js', 'api.js');

function read(filePath) {
  return fs.readFileSync(filePath, 'utf8');
}

test('auth page sends credentials with login and signup requests', () => {
  const authHtml = read(authHtmlPath);
  assert.match(authHtml, /credentials:\s*'include'/, 'signup/login fetches should include credentials');
});

test('api helper includes credentials on authenticated requests', () => {
  const apiJs = read(apiJsPath);
  assert.match(apiJs, /credentials\s*=\s*'include'/, 'api helper should include credentials for session-based requests');
});
