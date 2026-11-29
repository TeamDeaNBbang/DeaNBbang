// 게시글 컨트롤러: 요청의 글 번호를 읽고 서비스 결과를 상태 코드와 JSON 응답으로 바꾼다.
const {
    getWritings, getWriting, addWriting, updateWriting, joinWriting, leaveWriting, deleteWriting, reportWriting,
    getMyWritings, closeWriting, getMainWritings, getMyPage
} = require('../services/writing.service');
const { saveWritingPhoto } = require('../services/writing-photo.service');
const { readPagination } = require('../middleware/pagination');

// 서비스 오류 이름마다 HTTP 상태 코드와 사용자 안내 문구를 정의해 같은 형식으로 응답한다.
const writingErrors = {
    UNAUTHORIZED: [401, '로그인이 필요합니다.'],
    USER_NOT_FOUND: [404, '사용자를 찾을 수 없습니다.'],
    POST_NOT_FOUND: [404, '글을 찾을 수 없습니다.'],
    POST_ACCESS_DENIED: [403, '작성자만 글을 수정·삭제하거나 모집을 마감할 수 있습니다.'],
    VALIDATION_ERROR: [400, '요청 값을 확인해 주세요.'],
    PHOTO_TOO_LARGE: [413, '사진은 5MB까지 올릴 수 있습니다.'],
    ALREADY_JOINED: [409, '이미 참가한 공동구매입니다.'],
    CAPACITY_EXCEEDED: [409, '모집 정원이 다 찼습니다.'],
    RECRUITMENT_CLOSED: [409, '참가와 탈퇴가 가능한 모집 상태가 아닙니다.'],
    WRITING_LOCKED: [409, '마감한 글은 수정하거나 삭제할 수 없습니다.'],
    OWNER_CANNOT_LEAVE: [403, '작성자는 탈퇴할 수 없습니다.'],
    ALREADY_REPORTED: [409, '이미 신고한 글입니다.']
};

// fieldErrors는 입력 항목별 오류 설명이다. 화면에서 어떤 값을 고쳐야 하는지 표시할 때 사용한다.
function sendWritingError(res, { code, fieldErrors }) {
    const [status, message] = writingErrors[code];
    const body = { code, message };
    if (fieldErrors) body.fieldErrors = fieldErrors;
    return res.status(status).json(body);
}

// 세션에 로그인 정보가 없으면 401로 끝낸다. next()를 호출해야 다음 처리가 실행된다.
function requireWritingLogin(req, res, next) {
    if (req.session?.userId == null) {
        return sendWritingError(res, { code: 'UNAUTHORIZED' });
    }
    return next();
}

// 주소의 writingId 또는 요청 본문의 writingId를 검사해 res.locals에 전달한다.
function readWritingId(req, res, next) {
    // 주소의 writingId는 문자열이다. 숫자로 변환하기 전 원래 값도 검사에 사용한다.
    const rawId = req.params.writingId;
    const writingId = rawId === undefined ? req.body?.writingId : Number(rawId);
    if ((rawId !== undefined && !/^\d+$/.test(rawId)) || !Number.isSafeInteger(writingId) || writingId < 1) {
        return sendWritingError(res, {
            code: 'VALIDATION_ERROR',
            fieldErrors: { writingId: '글 번호는 양의 정수여야 합니다.' }
        });
    }
    // 이번 요청에서만 공유하는 공간에 검사된 글 번호를 넣어 다음 컨트롤러로 전달한다.
    res.locals.writingId = writingId;
    return next();
}

function listWritings(req, res) {
    return res.json(getWritings());
}

// 로그인 사용자 ID를 같이 넘겨 글 정보와 이 사용자의 참가 여부를 계산한다.
function getWritingDetail(req, res) {
    const writing = getWriting(res.locals.writingId, req.session?.userId);
    if (!writing) return sendWritingError(res, { code: 'POST_NOT_FOUND' });
    return res.set('Cache-Control', 'private, no-store').json(writing);
}

// 작성자 ID는 요청 본문이 아닌 세션에서 가져온다. 새 글 생성 성공은 201과 글 번호로 응답한다.
function postWriting(req, res) {
    const result = addWriting({ author_id: req.session.userId, body: req.body });
    if (result.code) return sendWritingError(res, result);
    return res.status(201).json({ writingId: result.writingId });
}

// PATCH는 바꿀 항목만 받는다. 응답에는 수정한 뒤의 글 정보를 담는다.
function patchWriting(req, res) {
    const result = updateWriting({
        writingId: res.locals.writingId,
        author_id: req.session.userId,
        body: req.body === undefined ? {} : req.body
    });
    if (result.code) return sendWritingError(res, result);
    return res.json(result.writing);
}

// 작성자 본인의 삭제 요청이다. 204는 성공했지만 응답 본문은 없다는 뜻이다.
function deleteWritingByOwner(req, res) {
    const result = deleteWriting(res.locals.writingId, req.session.userId);
    if (result.code) return sendWritingError(res, result);
    return res.status(204).end();
}

// 모집 마감은 글을 지우지 않고 모집 상태만 변경한다.
function postWritingClose(req, res) {
    const result = closeWriting(res.locals.writingId, req.session.userId);
    if (result.code) return sendWritingError(res, result);
    return res.status(204).end();
}

function postWritingJoin(req, res) {
    const result = joinWriting(res.locals.writingId, req.session.userId);
    if (result.code) return sendWritingError(res, result);
    return res.status(201).json(result);
}

function postWritingLeave(req, res) {
    const result = leaveWriting(res.locals.writingId, req.session.userId);
    if (result.code) return sendWritingError(res, result);
    return res.status(204).end();
}

// URL의 page와 size를 검사하고 목록과 전체 개수를 함께 반환한다.
function listMainWritings(req, res) {
    const { page, size, fieldErrors } = readPagination(req.query);
    if (Object.keys(fieldErrors).length) {
        return sendWritingError(res, { code: 'VALIDATION_ERROR', fieldErrors });
    }
    return res.json(getMainWritings(page, size));
}

// 다른 사람의 userId를 화면에서 받지 않고 현재 로그인한 사용자만 조회한다.
function getMyPageInfo(req, res) {
    const result = getMyPage(req.session.userId);
    if (result.code) return sendWritingError(res, result);
    return res.set('Cache-Control', 'private, no-store').json(result);
}

function getMyWritingList(req, res) {
    return res.json(getMyWritings(req.session.userId));
}

function postWritingReport(req, res) {
    const result = reportWriting(res.locals.writingId, req.session.userId, req.body);
    if (result.code) return sendWritingError(res, result);
    return res.status(201).json(result);
}

// 업로드 본문을 FormData로 해석해 사진 한 장을 저장 서비스에 전달한다.
async function postWritingPhoto(req, res) {
    let form;
    try {
        if (Buffer.isBuffer(req.body)) {
            // 실제로 HTTP를 보내는 코드가 아니라 업로드 바이트를 FormData로 해석하기 위한 Request 객체다.
            form = await new Request('http://localhost', {
                method: 'POST',
                headers: { 'content-type': req.get('content-type') },
                body: req.body
            }).formData();
        }
    } catch (error) {
        if (!(error instanceof TypeError)) throw error;
    }

    // 같은 이름으로 파일을 여러 개 보냈는지도 확인해야 하므로 get 대신 getAll을 사용한다.
    const photos = form?.getAll('photo');
    if (photos?.length !== 1) {
        return sendWritingError(res, {
            code: 'VALIDATION_ERROR',
            fieldErrors: { photo: 'multipart/form-data의 photo에 파일 한 개를 보내 주세요.' }
        });
    }
    const result = await saveWritingPhoto(photos[0]);
    if (result.code) return sendWritingError(res, result);
    return res.status(201).json({ photoUrl: result.photoUrl });
}

module.exports = {
    listWritings, getWritingDetail, postWriting, patchWriting, postWritingPhoto, postWritingJoin, postWritingLeave,
    requireWritingLogin, readWritingId, deleteWritingByOwner, postWritingReport, getMyWritingList,
    postWritingClose, listMainWritings, getMyPageInfo
};
