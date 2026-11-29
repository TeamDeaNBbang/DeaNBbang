// 권한 검사: 로그인 검사에서 조회한 req.user의 role이 ADMIN인지 확인한다.
function requireAdmin(req, res, next) {
    if (req.user?.role !== 'ADMIN') {
        return res.status(403).json({ code: 'FORBIDDEN', message: '관리자 권한이 필요합니다.' });
    }
    next();
}

module.exports = requireAdmin;
