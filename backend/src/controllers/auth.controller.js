// 인증 컨트롤러: 요청을 서비스에 전달하고, 로그인 세션과 HTTP 응답을 처리한다.
const { promisify } = require('node:util');
const auth = require('../services/auth.service');
const { sessionCookieName } = require('../config/session');

// 계정 확인에 성공하면 새 세션 ID를 발급하고 userId를 저장한 뒤 응답한다.
async function login(req, res) {
    const user = await auth.authenticate(req.body ?? {});
    if (!user) {
        return res.status(401).json({ code: 'INVALID_CREDENTIALS' });
    }

    const regenerate = promisify(req.session.regenerate.bind(req.session));
    await regenerate();
    req.session.userId = user.id;
    await promisify(req.session.save.bind(req.session))();

    return res.json(user);
}

// 서버의 세션과 브라우저의 세션 쿠키를 함께 지운다.
async function logout(req, res) {
    await promisify(req.session.destroy.bind(req.session))();
    return res.clearCookie(sessionCookieName, {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
    }).status(204).end();
}

function getSessionStatus(req, res) {
    return res.set('Cache-Control', 'no-store').json({
        authenticated: req.session.userId != null,
    });
}

function sendResult(res, { status, code, user }) {
    if (code) return res.status(status).json({ code });
    if (user) return res.status(status).json(user);
    return res.status(status).end();
}

async function issueVerification(req, res) {
    return sendResult(res, await auth.issueVerification(req.body ?? {}));
}

// 인증에 성공한 이메일 정보를 이 브라우저의 세션에도 기록한다.
async function verifyEmail(req, res) {
    const result = auth.verifyEmail(req.body ?? {});
    if (result.verification) {
        req.session.emailVerification = result.verification;
        await promisify(req.session.save.bind(req.session))();
    }
    return sendResult(res, result);
}

// 세션의 인증 정보를 서비스에 전달하고, 가입이 완료되면 사용한 인증 정보를 비운다.
async function signup(req, res) {
    const result = await auth.signup(req.body ?? {}, req.session.emailVerification);
    if (result.status === 201) {
        delete req.session.emailVerification;
        await promisify(req.session.save.bind(req.session))();
    }
    return sendResult(res, result);
}

module.exports = { login, logout, getSessionStatus, issueVerification, verifyEmail, signup };
