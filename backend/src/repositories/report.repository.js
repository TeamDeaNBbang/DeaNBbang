// 신고 저장소: 중복 신고 없이 저장하고, 커서 방식의 신고 목록을 조회한다.
// 삭제되지 않은 글에만 신고를 추가하며 같은 글/사용자 조합의 중복은 DB 제약으로 막는다.
function createReport(db, { writingId, reporterId, reason }) {
    return db.prepare(`
        INSERT INTO reports (writing_id, reporter_id, reason, created_at)
        SELECT id, ?, ?, ?
        FROM writings WHERE id = ? AND deleted_at IS NULL
        ON CONFLICT(writing_id, reporter_id) DO NOTHING
    `).run(reporterId, reason, Date.now(), writingId);
}

// 앞에서 새 신고가 생겨도 다음 조회가 밀리지 않게 마지막으로 받은 번호보다 작은 신고를 읽는다.
function listPending(db, before, limit) {
    return db.prepare(`
        SELECT r.id, r.reason, r.created_at AS createdAt,
               r.writing_id AS writingId, w.title, w.content,
               w.author_id AS authorId, a.username AS authorName,
               r.reporter_id AS reporterId, u.username AS reporterName
        FROM reports r
        JOIN writings w ON w.id = r.writing_id
        JOIN users a ON a.id = w.author_id
        JOIN users u ON u.id = r.reporter_id
        WHERE w.deleted_at IS NULL AND r.id < ?
        ORDER BY r.id DESC LIMIT ?
    `).all(before, limit);
}

module.exports = { createReport, listPending };
