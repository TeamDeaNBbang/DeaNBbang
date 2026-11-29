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

// 브라우저에 저장될 로그인 세션 쿠키의 이름이다.
const sessionCookieName = 'daen.sid';
const sessionMiddleware = session({
    name: sessionCookieName,
    secret: process.env.SESSION_SECRET || randomBytes(32).toString('hex'),
    // 세션 값이 바뀌지 않았으면 같은 내용을 다시 저장하지 않는다.
    resave: false,
    // 아직 로그인 등으로 사용하지 않은 빈 세션은 저장하지 않는다.
    saveUninitialized: false,
    // 개발 환경은 기본 메모리 저장소, 운영 환경은 SQLite 저장소를 사용한다.
    store: production ? new SqliteSessionStore(path.join(dataDir, 'sessions.sqlite')) : undefined,
    cookie: {
        // 이 쿠키는 브라우저 JS가 직접 읽는 대신 브라우저가 서버 요청에 자동으로 붙여 보낸다.
        httpOnly: true,
        sameSite: 'lax',
        // 운영에서는 HTTPS 연결에서만 쿠키를 전송한다. 로컬 HTTP 개발 환경에서는 꺼 둔다.
        secure: production,
        // 쿠키 유효 시간은 밀리초 단위이므로 8시간을 초와 밀리초로 바꿔 설정한다.
        maxAge: 8 * 60 * 60 * 1000,
    },
});

module.exports = { sessionMiddleware, sessionCookieName };
