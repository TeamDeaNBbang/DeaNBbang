// 관리자 저장소: 글별 신고를 묶어 조회하고, 글 삭제와 삭제 안내 메일 예약을 한 번에 저장한다.
const { runInTransaction } = require('../../db/transaction');

// 먼저 글별 신고 수와 최근 신고 시각을 구하고, 그 글들에 달린 신고 사유를 묶는다.
function findReportedWritings(db, { size, offset }) {
    const items = db.prepare(`
        SELECT w.id AS writingId, w.title, w.content, w.photo_url AS photoUrl,
               w.author_id AS authorId, u.username AS authorName,
               COUNT(r.id) AS reportCount, MAX(r.created_at) AS latestReportAt
        FROM writings w
        JOIN reports r ON r.writing_id = w.id
        JOIN users u ON u.id = w.author_id
        WHERE w.deleted_at IS NULL
        GROUP BY w.id
        ORDER BY latestReportAt DESC, MAX(r.id) DESC, w.id DESC
        LIMIT ? OFFSET ?
    `).all(size, offset);
    if (!items.length) return [];

    const reports = db.prepare(`
        SELECT r.id, r.writing_id AS writingId, r.reporter_id AS reporterId,
               u.username AS reporterName, r.reason, r.created_at AS createdAt
        FROM reports r
        JOIN users u ON u.id = r.reporter_id
        WHERE r.writing_id IN (${items.map(() => '?').join(',')})
        ORDER BY r.created_at DESC, r.id DESC
    `).all(...items.map(item => item.writingId));
    const byWriting = new Map(items.map(item => [item.writingId, []]));
    for (const report of reports) {
        const { writingId, ...details } = report;
        byWriting.get(writingId).push(details);
    }
    return items.map(item => ({
        ...item,
        reason: byWriting.get(item.writingId)[0]?.reason,
        createdAt: item.latestReportAt,
        reports: byWriting.get(item.writingId)
    }));
}

function countReportedWritings(db) {
    return db.prepare(`
        SELECT COUNT(*) AS count FROM writings w
        WHERE w.deleted_at IS NULL AND EXISTS (SELECT 1 FROM reports r WHERE r.writing_id = w.id)
    `).get().count;
}

// 삭제 표시와 안내 메일 예약을 함께 저장해 삭제만 되고 메일 예약이 빠지는 일을 막는다.
function deleteWritingAndQueueNotice(db, { writingId, adminId, reason }) {
    return runInTransaction(db, () => {
        const writing = db.prepare(`
            SELECT w.title, u.email FROM writings w JOIN users u ON u.id = w.author_id
            WHERE w.id = ? AND w.deleted_at IS NULL
        `).get(writingId);
        if (!writing) return false;
        const deletedAt = Date.now();
        db.prepare(`
            UPDATE writings SET deleted_at = ?, deleted_by = ?, deletion_reason = ?
            WHERE id = ? AND deleted_at IS NULL
        `).run(deletedAt, adminId, reason, writingId);
        db.prepare(`
            INSERT INTO deletion_notifications (writing_id, recipient, title, deleted_at, deletion_reason)
            VALUES (?, ?, ?, ?, ?)
        `).run(writingId, writing.email, writing.title, deletedAt, reason);
        return true;
    });
}

module.exports = { findReportedWritings, countReportedWritings, deleteWritingAndQueueNotice };
