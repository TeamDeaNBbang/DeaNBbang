// 인증 컨트롤러: 요청을 서비스에 전달하고, 로그인 세션과 HTTP 응답을 처리한다.
const { promisify } = require('node:util');
const auth = require('../services/auth.service');
const { sessionCookieName } = require('../config/session');

// 계정 확인에 성공하면 새 세션 ID를 발급하고 userId를 저장한 뒤 응답한다.
async function login(req, res) {
    // req.body는 화면이 보낸 이메일과 비밀번호다. 서비스가 확인에 성공하면 사용자 정보를 반환한다.
    const user = await auth.authenticate(req.body ?? {});
    if (!user) {
        return res.status(401).json({ code: 'INVALID_CREDENTIALS' });
    }

    const regenerate = promisify(req.session.regenerate.bind(req.session));
    await regenerate();
    // 서버 세션에 사용자 ID를 기록한다. 이후 요청은 이 값으로 현재 로그인 계정을 찾는다.
    req.session.userId = user.id;
    // 로그인 응답 전에 세션 저장을 기다려 바로 다음 화면에서도 로그인 상태를 읽을 수 있게 한다.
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

// 서비스의 상태 코드, 오류 이름, 사용자 정보를 공통 HTTP 응답 형식으로 바꾼다.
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
        // 이 브라우저에서 어떤 이메일의 인증을 완료했는지 세션에도 기록한다.
        req.session.emailVerification = result.verification;
        await promisify(req.session.save.bind(req.session))();
    }
    return sendResult(res, result);
}

// 세션의 인증 정보를 서비스에 전달하고, 가입이 완료되면 사용한 인증 정보를 비운다.
async function signup(req, res) {
    const result = await auth.signup(req.body ?? {}, req.session.emailVerification);
    if (result.status === 201) {
        // 가입에 사용한 인증 정보를 비워 다음 가입 요청에서 다시 사용하지 않게 한다.
        delete req.session.emailVerification;
        await promisify(req.session.save.bind(req.session))();
    }
    return sendResult(res, result);
}

module.exports = { login, logout, getSessionStatus, issueVerification, verifyEmail, signup };
