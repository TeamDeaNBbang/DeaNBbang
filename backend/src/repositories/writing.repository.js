// 게시글 저장소: 글, 참가자, 사진을 SQL로 읽고 저장한다. 삭제된 글은 조회에서 제외한다.
const { runInTransaction } = require('../../db/transaction');

// 메인과 마이페이지에서 공통으로 필요한 조회 항목을 재사용한다.
const summaryColumns = `
    w.id, w.title, w.content, w.photo_url AS photoUrl, w.created_at AS createdAt,
    w.total_price AS totalPrice, w.target_participant_count AS targetCount,
    w.recruitment_status AS recruitmentStatus,
    (SELECT COUNT(*) FROM writing_participants p WHERE p.writing_id = w.id) AS participantCount
`;

const detailColumns = `
    id, title, author_id, content, photo_url AS photoUrl,
    product_name AS productName, product_url AS productUrl, total_price AS totalPrice,
    target_participant_count AS targetCount, recruitment_status AS recruitmentStatus,
    pickup_location AS pickupLocation, deadline_date AS deadlineDate,
    (SELECT COUNT(*) FROM writing_participants p WHERE p.writing_id = writings.id) AS participantCount
`;

// 기존 간단 목록 API용 조회다. all()은 여러 행을 배열로 반환한다.
function findAllWritings(db) {
    return db.prepare(`
        SELECT id, title, photo_url AS photoUrl
        FROM writings WHERE deleted_at IS NULL
    `).all();
}

// OFFSET만큼 건너뛴 뒤 LIMIT만큼 읽고, 생성 시각이 같으면 글 번호 내림차순으로 정렬한다.
function findMainWritings(db, { size, offset }) {
    return db.prepare(`
        SELECT ${summaryColumns}
        FROM writings w WHERE w.deleted_at IS NULL
        ORDER BY w.created_at DESC, w.id DESC
        LIMIT ? OFFSET ?
    `).all(size, offset);
}

// 삭제되지 않은 전체 글 수를 세어 화면의 페이지 정보 계산에 사용한다.
function countVisibleWritings(db) {
    return db.prepare('SELECT COUNT(*) AS count FROM writings WHERE deleted_at IS NULL').get().count;
}

// 사진은 등록 순서대로 읽는다. 이전 형식의 글은 대표 사진 한 장을 사진 목록으로 반환한다.
function findWritingById(db, writingId) {
    const writing = db.prepare(`
        SELECT ${detailColumns}
        FROM writings
        WHERE id = ? AND deleted_at IS NULL
    `).get(writingId);
    if (!writing) return undefined;
    // 사진의 position은 등록 순서다. SQL의 ?에는 뒤에서 전달한 글 번호가 바인딩된다.
    const photos = db.prepare('SELECT photo_url AS url FROM writing_photos WHERE writing_id = ? ORDER BY position').all(writingId);
    return { ...writing, photoUrls: photos.length ? photos.map(photo => photo.url) : writing.photoUrl ? [writing.photoUrl] : [] };
}

// 글과 사진의 연결 목록을 교체하는 함수이며 실제 이미지 파일을 삭제하는 작업은 아니다.
function replacePhotos(db, writingId, photoUrls) {
    db.prepare('DELETE FROM writing_photos WHERE writing_id = ?').run(writingId);
    const insert = db.prepare('INSERT INTO writing_photos(writing_id, position, photo_url) VALUES (?, ?, ?)');
    photoUrls.forEach((url, position) => insert.run(writingId, position, url));
}

// 글과 사진을 저장하고 작성자도 첫 참가자로 등록한다. 중간에 실패하면 전체를 되돌린다.
function createWriting(db, {
    title, author_id, content, photoUrl, photoUrls, productName, productUrl,
    totalPrice, targetCount, pickupLocation, deadlineDate
}) {
    return runInTransaction(db, () => {
        const createdAt = Date.now();
        // 방금 저장한 글 번호를 이어지는 사진과 참가자 저장에 사용한다.
        const { lastInsertRowid } = db.prepare(`
            INSERT INTO writings (
                title, author_id, content, photo_url, product_name, product_url,
                total_price, target_participant_count, created_at, pickup_location, deadline_date
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(title, author_id, content, photoUrls?.[0] ?? photoUrl, productName, productUrl, totalPrice, targetCount, createdAt, pickupLocation ?? null, deadlineDate ?? null);

        replacePhotos(db, lastInsertRowid, photoUrls ?? [photoUrl]);

        // 작성자도 첫 참가자로 등록해 목표/현재 인원이 모두 작성자를 포함하도록 한다.
        addParticipant(db, lastInsertRowid, author_id, createdAt);
        return lastInsertRowid;
    });
}

// 전달된 항목만 갱신하고, 새 사진 목록이 전달됐을 때만 사진을 교체한다.
function updateWritingFields(db, { writingId, author_id, title, content, photoUrl, photoUrls, pickupLocation, deadlineDate }) {
    return runInTransaction(db, () => {
        const result = db.prepare(`
        UPDATE writings
        SET title = COALESCE(?, title),
            content = COALESCE(?, content),
            photo_url = COALESCE(?, photo_url),
            pickup_location = COALESCE(?, pickup_location),
            deadline_date = COALESCE(?, deadline_date)
        WHERE id = ? AND author_id = ? AND deleted_at IS NULL AND recruitment_status = 'OPEN'
        `).run(title ?? null, content ?? null, photoUrls?.[0] ?? photoUrl ?? null, pickupLocation ?? null, deadlineDate ?? null, writingId, author_id);
        // 수정 조건에 맞는 글이 없으면 사진 목록도 바꾸지 않고 실패를 알린다.
        if (!result.changes) return undefined;
        if (photoUrls || photoUrl) replacePhotos(db, writingId, photoUrls ?? [photoUrl]);
        return findWritingById(db, writingId);
    });
}

// 모집 상태만 CLOSED로 바꾸며 글 내용과 조회 기능은 유지한다.
function markRecruitmentClosed(db, writingId) {
    db.prepare("UPDATE writings SET recruitment_status = 'CLOSED' WHERE id = ?")
        .run(writingId);
}

// 행 자체를 지우지 않고 삭제 시각/처리자를 남긴다. 일반 조회에서 이 표시가 있는 글을 제외한다.
function markWritingDeleted(db, writingId, userId) {
    return db.prepare(`
        UPDATE writings SET deleted_at = ?, deleted_by = ?
        WHERE id = ? AND author_id = ? AND deleted_at IS NULL AND recruitment_status = 'OPEN'
    `).run(Date.now(), userId, writingId, userId).changes;
}

// 참가 기록이 있는지만 필요하므로 전체 내용 대신 SELECT 1로 존재 여부를 확인한다.
function hasParticipant(db, writingId, userId) {
    return Boolean(db.prepare(`
        SELECT 1 FROM writing_participants WHERE writing_id = ? AND user_id = ?
    `).get(writingId, userId));
}

function addParticipant(db, writingId, userId, joinedAt = Date.now()) {
    db.prepare('INSERT INTO writing_participants (writing_id, user_id, joined_at) VALUES (?, ?, ?)')
        .run(writingId, userId, joinedAt);
}

function removeParticipant(db, writingId, userId) {
    db.prepare('DELETE FROM writing_participants WHERE writing_id = ? AND user_id = ?')
        .run(writingId, userId);
}

// 작성자 ID가 현재 사용자와 같은 글만 조회한다.
function findWrittenByUser(db, userId) {
    return db.prepare(`
        SELECT ${summaryColumns}
        FROM writings w
        WHERE w.author_id = ? AND w.deleted_at IS NULL
        ORDER BY w.id DESC
    `).all(userId);
}

// 참가 테이블과 글 테이블을 연결해 현재 사용자가 참가한 글을 조회한다.
function findJoinedByUser(db, userId) {
    return db.prepare(`
        SELECT ${summaryColumns}
        FROM writings w
        JOIN writing_participants joined ON joined.writing_id = w.id
        WHERE joined.user_id = ? AND w.deleted_at IS NULL
        ORDER BY w.id DESC
    `).all(userId);
}

module.exports = {
    findAllWritings, findWritingById, createWriting, updateWritingFields,
    hasParticipant, addParticipant, removeParticipant, markWritingDeleted, markRecruitmentClosed,
    findWrittenByUser, findJoinedByUser, findMainWritings, countVisibleWritings
};
