const { test } = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

test('authentication return paths preserve intended screens and reject outside or recursive destinations', async () => {
    const { safeReturnPath } = await import(pathToFileURL(path.join(__dirname, '../../frontend/js/auth-navigation.js')).href);
    const origin = 'https://daen.example';
    for (const route of ['/html/create.html', '/html/create.html?edit=7', '/html/detail.html?id=3', '/html/Mypage.html']) {
        assert.equal(safeReturnPath(route, origin), route);
    }
    for (const route of [undefined, '', 'https://outside.example', '//outside.example', '/\\outside.example', '/html/login.html', '/html/signup.html', '/api/auth/logout', '/html/unknown.html', '/html/create.html\r\nHost: outside.example']) {
        assert.equal(safeReturnPath(route, origin), '/');
    }
});
