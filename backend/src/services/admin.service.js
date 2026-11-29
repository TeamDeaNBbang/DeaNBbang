// 관리자 서비스: 신고 목록을 만들고 삭제 사유를 확인한 뒤 삭제와 메일 예약을 요청한다.
const db = require('../config/db');
const { runInTransaction } = require('../../db/transaction');
const { findReportedWritings, countReportedWritings, deleteWritingAndQueueNotice } = require('../repositories/admin.repository');

// 목록과 전체 개수를 한 트랜잭션에서 읽어 두 결과가 서로 다른 시점의 값이 되지 않게 한다.
function listReports(page, size) {
    return runInTransaction(db, () => {
        const offset = page * size;
        const items = findReportedWritings(db, { size, offset });
        const totalElements = countReportedWritings(db);
        return { items, page, size, totalElements, hasNext: offset + items.length < totalElements };
    });
}

// 삭제 사유의 공백을 없애고 1~1000자로 검사한 뒤 정리된 값만 저장소에 전달한다.
function deleteWriting(writingId, adminId, body) {
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    if (!reason || reason.length > 1000) {
        return { code: 'VALIDATION_ERROR', fieldErrors: { reason: '삭제 사유를 1자 이상 1,000자 이하로 입력해 주세요.' } };
    }
    return deleteWritingAndQueueNotice(db, { writingId, adminId, reason }) ? {} : { code: 'POST_NOT_FOUND' };
}

module.exports = { listReports, deleteWriting };
