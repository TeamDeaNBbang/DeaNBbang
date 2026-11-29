// 관리자 저장소: 글별 신고를 묶어 조회하고, 글 삭제와 삭제 안내 메일 예약을 한 번에 저장한다.
const { runInTransaction } = require('../../db/transaction');

// 먼저 글별 신고 수와 최근 신고 시각을 구하고, 그 글들에 달린 신고 사유를 묶는다.
function findReportedWritings(db, { size, offset }) {
    // 글별로 여러 신고를 한 행으로 묶고 신고 수와 마지막 신고 시각을 구한다.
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
    // 조회할 글이 없으면 두 번째 SQL을 실행하지 않고 빈 IN 조건도 만들지 않는다.
    if (!items.length) return [];

    // 현재 페이지 글들의 신고 사유를 한꺼번에 읽어 글마다 SQL을 반복하지 않는다.
    const reports = db.prepare(`
        SELECT r.id, r.writing_id AS writingId, r.reporter_id AS reporterId,
               u.username AS reporterName, r.reason, r.created_at AS createdAt
        FROM reports r
        JOIN users u ON u.id = r.reporter_id
        WHERE r.writing_id IN (${items.map(() => '?').join(',')})
        ORDER BY r.created_at DESC, r.id DESC
    `).all(...items.map(item => item.writingId));
    // 글 번호를 키로, 해당 글의 신고 사유 배열을 값으로 보관한다.
    const byWriting = new Map(items.map(item => [item.writingId, []]));
    for (const report of reports) {
        const { writingId, ...details } = report;
        // 신고를 글 번호별로 분류한 뒤 아래에서 글의 요약 정보와 합친다.
        byWriting.get(writingId).push(details);
    }
    return items.map(item => ({
        ...item,
        reason: byWriting.get(item.writingId)[0]?.reason,
        createdAt: item.latestReportAt,
        reports: byWriting.get(item.writingId)
    }));
}

// 신고 건수 합계가 아니라 신고가 하나 이상 있는 글의 개수를 센다.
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
        // 삭제 표시와 메일 대기열에 같은 삭제 시각을 기록한다.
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
