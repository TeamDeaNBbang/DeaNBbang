// 사용자 저장소: SQL로 계정을 저장하거나 조회한다. 가입과 로그인 규칙은 서비스에서 처리한다.
const db = require('../config/db');

function findByUsername(username) {
    return db.prepare(`
    SELECT id, username, password_hash, role
    FROM users
    WHERE username = ?
  `).get(username);
}

function createUser({ email, username, studentNumber, passwordHash }) {
    const result = db.prepare(`
    INSERT INTO users (email, username, student_number, password_hash)
    VALUES (?, ?, ?, ?)
  `).run(email, username, studentNumber, passwordHash);

    return result.lastInsertRowid;
}

function findById(id) {
    return db.prepare(`
        SELECT id, username, role
        FROM users
        WHERE id = ?
    `).get(id);
}

function findByEmail(email) {
    return db.prepare(`
        SELECT id, username, password_hash, role
        FROM users
        WHERE email = ? COLLATE NOCASE
    `).get(email);
}

module.exports = { findByUsername, createUser, findById, findByEmail };
