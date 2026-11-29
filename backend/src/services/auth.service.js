// 인증 서비스: 이메일 인증, 비밀번호 비교, 회원가입 조건 등 실제 인증 규칙을 처리한다.
const { createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const users = require('../repositories/user.repository');
const verifications = require('../repositories/verification.repository');
const mail = require('./email.service');
const db = require('../config/db');

// 콜백 방식 함수를 await로 기다릴 수 있게 바꿔 비밀번호 계산 순서를 따라가기 쉽게 한다.
const deriveKey = promisify(scrypt);
const scryptOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
// DB 비밀번호는 scrypt$솔트$해시 형식이다. 정규식 그룹으로 솔트와 해시를 꺼낸다.
const hashPattern = /^scrypt\$([a-f0-9]{32})\$([a-f0-9]{128})$/;
const verificationSecret = process.env.EMAIL_VERIFICATION_SECRET || randomBytes(32);
// 인증 코드의 유효 시간은 10분이며, 아래의 재발송 대기 시간은 1분이다. 단위는 밀리초다.
const codeLifetime = 10 * 60 * 1000;
const resendDelay = 60 * 1000;

if (process.env.NODE_ENV === 'production' && (!process.env.EMAIL_VERIFICATION_SECRET || process.env.EMAIL_VERIFICATION_SECRET.length < 32)) {
    throw new Error('EMAIL_VERIFICATION_SECRET must contain at least 32 characters in production.');
}

// 가입과 로그인에서 같은 이메일을 비교하도록 앞뒤 공백을 없애고 소문자로 맞춘다.
function normalizeEmail(value) {
    return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function validEmail(email) {
    return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// 인증 코드를 이메일과 함께 해시로 만들어 DB에는 코드 원문 대신 이 값을 저장한다.
function codeHashFor(email, code) {
    return createHmac('sha256', verificationSecret).update(email + '\n' + code).digest('hex');
}

// 입력한 비밀번호를 DB에 저장된 솔트로 계산한 뒤 저장된 해시와 비교한다.
async function authenticate({ email, password }) {
    if (typeof email !== 'string' || !email.trim() ||
        typeof password !== 'string' || !password || password.length > 256) {
        return null;
    }

    const user = users.findByEmail(normalizeEmail(email));
    // 계정이 없거나 저장 형식이 다르면 아래의 임시 값으로 계산한 뒤 로그인 실패 처리한다.
    const storedHash = user?.password_hash.match(hashPattern);
    // 솔트는 가입 때 해시에 함께 사용한 임의 값이다. 같은 솔트로 계산해야 저장된 해시와 비교할 수 있다.
    const salt = Buffer.from(storedHash?.[1] ?? '0'.repeat(32), 'hex');
    const expected = Buffer.from(storedHash?.[2] ?? '0'.repeat(128), 'hex');
    // 입력 비밀번호를 같은 조건으로 계산하는 과정이며 저장된 비밀번호를 복호화하는 것은 아니다.
    const actual = await deriveKey(password, salt, expected.length, scryptOptions);

    if (!timingSafeEqual(actual, expected) || !storedHash) {
        return null;
    }

    return { id: user.id, username: user.username, role: user.role };
}

// 6자리 코드를 만들고 만료 시각을 저장한다. 메일 발송이 실패하면 해당 코드를 취소한다.
async function issueVerification(body) {
    const email = normalizeEmail(body.email);
    if (!validEmail(email)) return { status: 400, code: 'VALIDATION_ERROR' };
    if (users.findByEmail(email)) return { status: 409, code: 'EMAIL_ALREADY_EXISTS' };

    const now = Date.now();
    const previous = verifications.findByEmail(email);
    // 이전 만료 시각에서 발급 시각을 역산해 1분 안에 연속으로 메일을 보내지 않도록 한다.
    if (previous && previous.expiresAt - codeLifetime + resendDelay > now) {
        return { status: 429, code: 'TOO_MANY_REQUESTS' };
    }

    // 0으로 시작하는 코드도 여섯 자리가 유지되도록 문자열로 바꾸고 앞을 0으로 채운다.
    const code = String(randomInt(0, 1000000)).padStart(6, '0');
    const codeHash = codeHashFor(email, code);
    // 인증에 사용할 해시와 만료 시각을 DB에 저장하고 실제 코드는 이메일로 전달한다.
    verifications.saveVerification({ email, codeHash, expiresAt: now + codeLifetime });
    try {
        await mail.sendVerificationCode(email, code);
    } catch {
        verifications.deleteVerification(email, codeHash);
        return { status: 503, code: 'EMAIL_DELIVERY_FAILED' };
    }

    return { status: 204 };
}

// 코드 일치 여부와 만료 시각을 확인하고, 가입에 사용할 인증 결과를 반환한다.
function verifyEmail(body) {
    const email = normalizeEmail(body.email);
    const { code } = body;
    if (!validEmail(email) || typeof code !== 'string' || !/^\d{6}$/.test(code)) {
        return { status: 400, code: 'VALIDATION_ERROR' };
    }

    const record = verifications.findByEmail(email);
    if (!record) return { status: 400, code: 'EMAIL_VERIFICATION_NOT_FOUND' };
    const now = Date.now();
    if (record.expiresAt <= now) return { status: 400, code: 'EMAIL_VERIFICATION_EXPIRED' };
    const codeHash = codeHashFor(email, code);
    // DB의 해시와 입력 코드의 해시를 바이트 배열로 만들어 비교한다.
    const storedCode = Buffer.from(record.codeHash, 'hex');
    const submittedCode = Buffer.from(codeHash, 'hex');
    if (storedCode.length !== submittedCode.length || !timingSafeEqual(storedCode, submittedCode)) {
        return { status: 400, code: 'INVALID_VERIFICATION_CODE' };
    }
    // 같은 코드를 다시 확인해도 처음 기록한 인증 완료 시각은 덮어쓰지 않는다.
    if (record.verifiedAt == null) {
        verifications.markVerified({ email, codeHash, verifiedAt: now });
    }

    return {
        status: 204,
        verification: { email, codeHash, expiresAt: record.expiresAt },
    };
}

// DB의 인증 기록과 현재 브라우저 세션의 인증 결과가 같은 이메일과 코드인지 확인한다.
function signupEligibility(email, verification) {
    if (users.findByEmail(email)) return { status: 409, code: 'EMAIL_ALREADY_EXISTS' };
    const record = verifications.findByEmail(email);
    if (!record) return { status: 400, code: 'EMAIL_VERIFICATION_NOT_FOUND' };
    if (record.verifiedAt == null || record.expiresAt <= Date.now() ||
        verification?.email !== email || verification?.codeHash !== record.codeHash ||
        verification?.expiresAt !== record.expiresAt) {
        return { status: 400, code: 'EMAIL_NOT_VERIFIED' };
    }
    return { record };
}

// 비밀번호 해시를 만든 뒤 사용자 생성과 사용한 인증 코드 삭제를 같은 트랜잭션에서 처리한다.
async function signup(body, verification) {
    const email = normalizeEmail(body.email);
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const studentNumber = typeof body.studentNumber === 'string' ? body.studentNumber.trim() : '';
    const { password, passwordConfirmation } = body;
    if (!validEmail(email) || !username || username.length > 64 ||
        !studentNumber || studentNumber.length > 32 ||
        typeof password !== 'string' || password.length < 8 || password.length > 256 ||
        password !== passwordConfirmation) {
        return { status: 400, code: 'VALIDATION_ERROR' };
    }

    const eligibility = signupEligibility(email, verification);
    if (eligibility.code) return eligibility;
    // 회원마다 새 솔트를 만든 다음 비밀번호 해시와 함께 저장한다.
    const salt = randomBytes(16);
    const key = await deriveKey(password, salt, 64, scryptOptions);
    const passwordHash = ['scrypt', salt.toString('hex'), key.toString('hex')].join('$');

    // 사용자 생성과 인증 기록 삭제를 한 묶음으로 처리해 중간에 실패하면 모두 취소한다.
    db.exec('BEGIN IMMEDIATE');
    try {
        // 해시 계산을 기다리는 사이 가입 상태가 바뀔 수 있어 저장 직전에 다시 확인한다.
        const current = signupEligibility(email, verification);
        if (current.code) {
            db.exec('ROLLBACK');
            return current;
        }
        const id = users.createUser({ email, username, studentNumber, passwordHash });
        verifications.deleteVerification(email, current.record.codeHash);
        db.exec('COMMIT');
        return { status: 201, user: { id, username, role: 'USER' } };
    } catch (error) {
        db.exec('ROLLBACK');
        // 이메일, 아이디, 학번 중복으로 발생한 DB 오류를 화면이 이해할 수 있는 오류 이름으로 바꾼다.
        const duplicateCodes = {
            'UNIQUE constraint failed: users.email': 'EMAIL_ALREADY_EXISTS',
            'UNIQUE constraint failed: users.username': 'USERNAME_ALREADY_EXISTS',
            'UNIQUE constraint failed: users.student_number': 'STUDENT_NUMBER_ALREADY_EXISTS',
        };
        const code = duplicateCodes[error.message];
        if (code) return { status: 409, code };
        throw error;
    }
}

module.exports = { authenticate, issueVerification, verifyEmail, signup };
