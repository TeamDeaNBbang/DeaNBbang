// 관리자 컨트롤러: 신고 조회 조건과 삭제 사유를 서비스에 전달하고 결과를 응답한다.
const db = require('../config/db');
const { listPending } = require('../repositories/report.repository');
const admin = require('../services/admin.service');
const { readPagination } = require('../middleware/pagination');

function listReports(req, res) {
    const reports = listPending(db, res.locals.before, 51);
    return res.json({
        reports: reports.slice(0, 50),
        nextCursor: reports.length > 50 ? reports[49].id : null
    });
}

function listAccusedWritings(req, res) {
    const { page, size, fieldErrors } = readPagination(req.query);
    if (Object.keys(fieldErrors).length) {
        return res.status(400).json({ code: 'VALIDATION_ERROR', message: '요청 값을 확인해 주세요.', fieldErrors });
    }
    return res.json(admin.listReports(page, size));
}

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

function deleteAccusedWriting(req, res) {
    const reason = req.body?.reason === undefined ? '관리자 검토 후 삭제되었습니다.' : req.body.reason;
    return deleteWithReason(req, res, reason);
}

module.exports = { listReports, listAccusedWritings, deleteWriting, deleteAccusedWriting };
