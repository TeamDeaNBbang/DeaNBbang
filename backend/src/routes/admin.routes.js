// 관리자 API는 로그인 여부와 ADMIN 권한을 확인한 뒤 신고 조회와 게시글 삭제를 실행한다.
const { Router, json } = require('express');
const requireLogin = require('../middleware/requireLogin');
const requireAdmin = require('../middleware/requireAdmin');
const validateCursor = require('../middleware/validateCursor');
const { readWritingId } = require('../controllers/writing.controller');
const admin = require('../controllers/admin.controller');

const router = Router();
// 왼쪽부터 실행하며 로그인 검사에서 채운 req.user를 관리자 권한 검사에서 사용한다.
router.use(requireLogin, requireAdmin);
router.use(json());
router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});
router.get('/accuse', admin.listAccusedWritings);
router.get('/reports', validateCursor, admin.listReports);
router.delete('/writing/:writingId', readWritingId, admin.deleteWriting);
router.delete('/:writingId', readWritingId, admin.deleteAccusedWriting);

module.exports = router;
