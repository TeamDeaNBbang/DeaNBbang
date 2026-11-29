// 사용자 저장소: SQL로 계정을 저장하거나 조회한다. 가입과 로그인 규칙은 서비스에서 처리한다.
const db = require('../config/db');

// 개발용 사용자를 만드는 스크립트에서 이미 존재하는 아이디인지 확인한다.
function findByUsername(username) {
    return db.prepare(`
    SELECT id, username, password_hash, role
    FROM users
    WHERE username = ?
  `).get(username);
}

// 서비스가 만든 비밀번호 해시를 저장한다. role 생략 시 DB 기본값인 USER로 가입된다.
function createUser({ email, username, studentNumber, passwordHash }) {
    const result = db.prepare(`
    INSERT INTO users (email, username, student_number, password_hash)
    VALUES (?, ?, ?, ?)
  `).run(email, username, studentNumber, passwordHash);

    return result.lastInsertRowid;
}

// 화면과 권한 검사에 필요한 필드만 조회하며 비밀번호 해시는 반환하지 않는다.
function findById(id) {
    return db.prepare(`
        SELECT id, username, role
        FROM users
        WHERE id = ?
    `).get(id);
}

// 로그인 비교에 필요한 해시까지 조회한다. 이메일의 대소문자는 구분하지 않는다.
function findByEmail(email) {
    return db.prepare(`
        SELECT id, username, password_hash, role
        FROM users
        WHERE email = ? COLLATE NOCASE
    `).get(email);
}

module.exports = { findByUsername, createUser, findById, findByEmail };
