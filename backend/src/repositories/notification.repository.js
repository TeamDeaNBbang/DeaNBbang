// 메일 대기열 저장소: 보낼 작업을 확보하고 발송 완료 또는 재시도 시각을 기록한다.
const db = require('../config/db');

// 아직 발송하지 않은 작업 하나를 예약해 여러 작업자가 같은 메일을 동시에 보내지 않게 한다.
function claimNext() {
    // 작업 확보 시 시도 횟수를 늘리고 2분간 예약한다. 예약 중에는 다른 작업자가 건너뛴다.
    const now = Date.now();
    // Reserve one delivery before sending; another worker skips the reservation.
    return db.prepare(`
        UPDATE deletion_notifications
        SET attempts = attempts + 1, next_attempt_at = ?
        WHERE id = (
            SELECT id FROM deletion_notifications
            WHERE sent_at IS NULL AND attempts < 5 AND next_attempt_at <= ?
            ORDER BY id LIMIT 1
        )
        RETURNING id, writing_id AS writingId, recipient, title,
                  deleted_at AS deletedAt, deletion_reason AS reason, attempts
    `).get(now + 120000, now);
}

// 현재 처리한 시도 번호와 같은 작업에만 완료 시각을 기록한다.
function markSent(id, attempt) {
    db.prepare('UPDATE deletion_notifications SET sent_at = ? WHERE id = ? AND attempts = ? AND sent_at IS NULL')
        .run(Date.now(), id, attempt);
}

// 실패 횟수가 늘수록 다음 발송까지 기다리는 시간을 늘린다.
function scheduleRetry(id, attempt) {
    // 재시도 대기 시간은 첫 실패 1분, 다음은 2분, 그다음은 4분처럼 늘어난다.
    const delay = 60000 * (2 ** (attempt - 1));
    db.prepare('UPDATE deletion_notifications SET next_attempt_at = ? WHERE id = ? AND attempts = ? AND sent_at IS NULL')
        .run(Date.now() + delay, id, attempt);
}

module.exports = { claimNext, markSent, scheduleRetry };
