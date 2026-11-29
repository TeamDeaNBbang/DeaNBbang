// 공통 오류 처리: 잘못된 JSON, 본문 크기 초과, 예상하지 못한 서버 오류를 JSON 응답으로 통일한다.
function errorHandler(error, req, res, next) {
    if (res.headersSent) return next(error);
    if (error.type === 'entity.parse.failed') {
        return res.status(400).json({
            code: 'VALIDATION_ERROR', message: '요청 값을 확인해 주세요.',
            fieldErrors: { body: '올바른 JSON을 보내 주세요.' }
        });
    }
    if (error.type === 'entity.too.large') {
        if (req.method === 'POST' && req.originalUrl.split('?')[0] === '/api/writing/photo') {
            return res.status(413).json({ code: 'PHOTO_TOO_LARGE', message: '사진은 5MB까지 올릴 수 있습니다.' });
        }
        return res.status(413).json({ code: 'PAYLOAD_TOO_LARGE', message: '요청 본문이 너무 큽니다.' });
    }
    const code = req.originalUrl.startsWith('/api/admin/') ? 'INTERNAL_SERVER_ERROR' : 'INTERNAL_ERROR';
    console.error('요청 처리 실패', { code: error.code || code });
    return res.status(500).json({ code, message: '요청을 처리하지 못했습니다.' });
}

module.exports = errorHandler;
