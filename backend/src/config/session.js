// 브라우저 쿠키에는 세션 ID를, 로그인한 사용자 ID 등 실제 세션 정보는 서버 저장소에 보관한다.
const { randomBytes } = require('node:crypto');
const session = require('express-session');
const path = require('node:path');
const { dataDir } = require('./paths');
const SqliteSessionStore = require('./sqlite-session-store');
const production = process.env.NODE_ENV === 'production';

if (production && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
    throw new Error('SESSION_SECRET must contain at least 32 characters in production.');
}

const sessionCookieName = 'daen.sid';
const sessionMiddleware = session({
    name: sessionCookieName,
    secret: process.env.SESSION_SECRET || randomBytes(32).toString('hex'),
    resave: false,
    saveUninitialized: false,
    // 개발 환경은 기본 메모리 저장소, 운영 환경은 SQLite 저장소를 사용한다.
    store: production ? new SqliteSessionStore(path.join(dataDir, 'sessions.sqlite')) : undefined,
    cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: production,
        maxAge: 8 * 60 * 60 * 1000,
    },
});

module.exports = { sessionMiddleware, sessionCookieName };
