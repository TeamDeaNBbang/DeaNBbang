// 관리자 컨트롤러: 신고 조회 조건과 삭제 사유를 서비스에 전달하고 결과를 응답한다.
const db = require('../config/db');
const { listPending } = require('../repositories/report.repository');
const admin = require('../services/admin.service');
const { readPagination } = require('../middleware/pagination');

// 커서 방식 목록은 50개보다 한 개 더 조회해 다음 페이지가 있는지 판단한다.
function listReports(req, res) {
    const reports = listPending(db, res.locals.before, 51);
    return res.json({
        reports: reports.slice(0, 50),
        nextCursor: reports.length > 50 ? reports[49].id : null
    });
}

// 현재 관리자 화면은 신고를 글별로 묶은 목록을 페이지 번호로 조회한다.
function listAccusedWritings(req, res) {
    const { page, size, fieldErrors } = readPagination(req.query);
    if (Object.keys(fieldErrors).length) {
        return res.status(400).json({ code: 'VALIDATION_ERROR', message: '요청 값을 확인해 주세요.', fieldErrors });
    }
    return res.json(admin.listReports(page, size));
}

// 두 삭제 경로가 공유한다. 사유 검사는 서비스에서 한 번 하고 입력 오류와 글 없음은 400/404로 구분한다.
function deleteWithReason(req, res, reason) {
    const result = admin.deleteWriting(res.locals.writingId, req.user.id, { reason });
    if (result.code) {
        const invalid = result.code === 'VALIDATION_ERROR';
        return res.status(invalid ? 400 : 404).json({
            ...result, message: invalid ? '요청 값을 확인해 주세요.' : '글을 찾을 수 없습니다.'
        });
    }
    return res.status(204).end();
}

function deleteWriting(req, res) {
    return deleteWithReason(req, res, req.body?.reason);
}

// 이전 호출 방식과 호환되도록 사유가 생략된 요청에만 기본 문구를 적용한다.
function deleteAccusedWriting(req, res) {
    const reason = req.body?.reason === undefined ? '관리자 검토 후 삭제되었습니다.' : req.body.reason;
    return deleteWithReason(req, res, reason);
}

module.exports = { listReports, listAccusedWritings, deleteWriting, deleteAccusedWriting };
