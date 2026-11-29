// 커서 목록 검사: before보다 작은 신고 번호를 다음 목록의 조회 기준으로 사용한다.
function validateCursor(req, res, next) {
    const value = req.query.before;
    // 첫 조회는 기준 번호가 없으므로 큰 숫자를 사용해 최신 신고부터 읽는다.
    const before = value === undefined ? Number.MAX_SAFE_INTEGER : Number(value);
    if (value !== undefined && (typeof value !== 'string' ||
        !/^[1-9][0-9]*$/.test(value) || !Number.isSafeInteger(before))) {
        return res.status(400).json({
            code: 'VALIDATION_ERROR', message: '요청 값을 확인해 주세요.',
            fieldErrors: { before: '올바른 목록 위치를 입력해 주세요.' }
        });
    }
    res.locals.before = before;
    next();
}

module.exports = validateCursor;
