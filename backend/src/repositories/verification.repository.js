// 이메일 인증 저장소: 인증 코드의 해시, 만료 시각, 확인 시각을 DB에서 관리한다.
const db = require('../config/db');

// 재발급 시 같은 이메일의 이전 코드를 덮어쓰고 인증 완료 시각을 초기화한다.
function saveVerification({ email, codeHash, expiresAt }) {
    db.prepare(`
        INSERT INTO email_verifications (email, code_hash, expires_at)
        VALUES (?, ?, ?)
        ON CONFLICT(email) DO UPDATE SET
            code_hash = excluded.code_hash,
            expires_at = excluded.expires_at,
            verified_at = NULL
    `).run(email, codeHash, expiresAt);
}

function findByEmail(email) {
    return db.prepare(`
        SELECT email, code_hash AS codeHash, expires_at AS expiresAt,
               verified_at AS verifiedAt
        FROM email_verifications
        WHERE email = ?
    `).get(email);
}

// 같은 코드이고 아직 만료/확인되지 않은 기록에만 인증 완료 시각을 넣는다.
function markVerified({ email, codeHash, verifiedAt }) {
    const result = db.prepare(`
        UPDATE email_verifications
        SET verified_at = ?
        WHERE email = ? AND code_hash = ?
          AND verified_at IS NULL AND expires_at > ?
    `).run(verifiedAt, email, codeHash, verifiedAt);

    return result.changes === 1;
}

// 나중에 재발급된 기록을 잘못 지우지 않도록 이메일과 코드 해시를 모두 비교한다.
function deleteVerification(email, codeHash) {
    db.prepare('DELETE FROM email_verifications WHERE email = ? AND code_hash = ?')
        .run(email, codeHash);
}

module.exports = { saveVerification, findByEmail, markVerified, deleteVerification };
