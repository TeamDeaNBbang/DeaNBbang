// 게시글 서비스: 작성자, 모집 상태, 참가 정원 등을 확인한 뒤 저장소 함수를 호출한다.
const db = require('../config/db');
const { findById: findUserById } = require('../repositories/user.repository');
const { runInTransaction } = require('../../db/transaction');
const { createReport } = require('../repositories/report.repository');
const {
    findAllWritings, findWritingById, createWriting, updateWritingFields,
    hasParticipant, addParticipant, removeParticipant, markWritingDeleted, markRecruitmentClosed,
    findWrittenByUser, findJoinedByUser, findMainWritings, countVisibleWritings
} = require('../repositories/writing.repository');

const editableFields = {
    title: '제목을 입력해 주세요.',
    content: '본문을 입력해 주세요.',
    photoUrl: '사진 주소를 입력해 주세요.'
};

function getWritings() {
    return findAllWritings(db);
}

function hasPurchaseLimits(writing) {
    return writing.totalPrice > 0 && writing.targetCount >= 2;
}

// 총금액을 현재 인원 또는 목표 인원으로 나누고, 소수 금액은 올림해서 1인당 금액을 만든다.
function withEstimatedPrices(writing) {
    const valid = hasPurchaseLimits(writing);
    return {
        ...writing,
        pricePerPerson: valid && writing.participantCount > 0
            ? Math.ceil(writing.totalPrice / writing.participantCount)
            : null,
        expectedPricePerPerson: valid ? Math.ceil(writing.totalPrice / writing.targetCount) : null
    };
}

// 상세 응답에는 금액 계산 결과와 현재 사용자의 참가 여부를 함께 넣는다.
function withWritingDetails(writing, userId) {
    return {
        ...withEstimatedPrices(writing),
        isJoined: userId != null && hasParticipant(db, writing.id, userId)
    };
}

function getWriting(writingId, userId) {
    const writing = findWritingById(db, writingId);
    return writing && withWritingDetails(writing, userId);
}

function isWebUrl(value) {
    if (/[\s\\]/.test(value) || !/^https?:\/\//i.test(value)) return false;
    const url = URL.parse(value);
    return url !== null && !url.username && !url.password;
}

function isPhotoUrl(value) {
    return !/[\s\\]/.test(value) && (/^\/[^/]/.test(value) || isWebUrl(value));
}

function validatePurchase(body, values, errors) {
    const { productName, productUrl, totalPrice, targetCount } = body;
    if (typeof productName !== 'string' || !productName.trim()) {
        errors.push(['productName', '상품 이름을 입력해 주세요.']);
    }
    if (typeof productUrl !== 'string' || !isWebUrl(productUrl.trim())) {
        errors.push(['productUrl', '상품의 HTTP(S) 주소를 입력해 주세요.']);
    }
    if (!Number.isSafeInteger(totalPrice) || totalPrice < 1) {
        errors.push(['totalPrice', '총금액은 1 이상의 정수로 입력해 주세요.']);
    }
    if (!Number.isSafeInteger(targetCount) || targetCount < 2) {
        errors.push(['targetCount', '목표 인원은 작성자를 포함해 2명 이상이어야 합니다.']);
    }
    if (errors.length) return;

    values.productName = productName.trim();
    values.productUrl = productUrl.trim();
    values.totalPrice = totalPrice;
    values.targetCount = targetCount;
}

// 작성과 수정에서 함께 쓰는 입력 검사다. 수정 요청은 허용된 항목만 변경할 수 있다.
function validateWriting(body, isPatch) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return { code: 'VALIDATION_ERROR', fieldErrors: { body: 'JSON 객체를 보내 주세요.' } };
    }

    const errors = [];
    const values = {};
    if (isPatch) {
        for (const name of Object.keys(body)) {
            if (!Object.hasOwn(editableFields, name) && !['photoUrls', 'pickupLocation', 'deadlineDate'].includes(name)) {
                errors.push([name, '수정할 수 없는 항목입니다.']);
            }
        }
    }

    for (const [name, message] of Object.entries(editableFields)) {
        if (name === 'photoUrl' && Object.hasOwn(body, 'photoUrls')) continue;
        if (isPatch && !Object.hasOwn(body, name)) continue;
        const value = body[name];
        if (typeof value !== 'string' || !value.trim()) {
            errors.push([name, message]);
        } else if (name === 'photoUrl' && !isPhotoUrl(value.trim())) {
            errors.push([name, 'HTTP(S) 주소 또는 서버에서 받은 사진 경로를 입력해 주세요.']);
        } else {
            values[name] = value.trim();
        }
    }

    if (Object.hasOwn(body, 'photoUrls')) {
        if (!Array.isArray(body.photoUrls) || body.photoUrls.length < 1 || body.photoUrls.length > 5 ||
            body.photoUrls.some(url => typeof url !== 'string' || !isPhotoUrl(url.trim())) ||
            new Set(body.photoUrls.map(url => typeof url === 'string' ? url.trim() : url)).size !== body.photoUrls.length) {
            errors.push(['photoUrls', '서로 다른 사진 주소를 1개 이상 5개 이하로 보내 주세요.']);
        } else if (Object.hasOwn(body, 'photoUrl') && body.photoUrl !== body.photoUrls[0]) {
            errors.push(['photoUrl', '대표 사진은 첫 번째 사진과 같아야 합니다.']);
        } else {
            values.photoUrls = body.photoUrls.map(url => url.trim());
            values.photoUrl = values.photoUrls[0];
        }
    }
    if (Object.hasOwn(body, 'pickupLocation')) {
        if (typeof body.pickupLocation !== 'string' || !body.pickupLocation.trim() || body.pickupLocation.trim().length > 200) {
            errors.push(['pickupLocation', '거래 장소를 1자 이상 200자 이하로 입력해 주세요.']);
        } else values.pickupLocation = body.pickupLocation.trim();
    }
    if (Object.hasOwn(body, 'deadlineDate')) {
        const value = body.deadlineDate;
        const today = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
        if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
            !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value || value < today) {
            errors.push(['deadlineDate', '마감 예정일은 오늘 이후의 올바른 날짜로 입력해 주세요.']);
        } else values.deadlineDate = value;
    }

    if (!isPatch) validatePurchase(body, values, errors);
    if (errors.length) return { code: 'VALIDATION_ERROR', fieldErrors: Object.fromEntries(errors) };
    return { values };
}

function addWriting({ author_id, body }) {
    const validation = validateWriting(body, false);
    if (validation.code) return validation;
    if (!findUserById(author_id)) return { code: 'USER_NOT_FOUND' };

    return { writingId: createWriting(db, { ...validation.values, author_id }) };
}

function updateWriting({ writingId, author_id, body }) {
    const existing = findWritingById(db, writingId);
    if (!existing) return { code: 'POST_NOT_FOUND' };
    if (existing.author_id !== author_id) return { code: 'POST_ACCESS_DENIED' };
    if (existing.recruitmentStatus === 'CLOSED') return { code: 'WRITING_LOCKED' };

    const validation = validateWriting(body, true);
    if (validation.code) return validation;
    if (!Object.keys(validation.values).length) return { writing: withWritingDetails(existing, author_id) };

    const writing = updateWritingFields(db, { ...validation.values, writingId, author_id });
    if (!writing) return { code: findWritingById(db, writingId)?.recruitmentStatus === 'CLOSED' ? 'WRITING_LOCKED' : 'POST_NOT_FOUND' };
    return { writing: withWritingDetails(writing, author_id) };
}

// 모집 마감은 작성자가 직접 처리한다. 마감한 글은 이후 작성자 수정/삭제가 제한된다.
function closeWriting(writingId, userId) {
    return runInTransaction(db, () => {
        const writing = findWritingById(db, writingId);
        if (!writing) return { code: 'POST_NOT_FOUND' };
        if (writing.author_id !== userId) return { code: 'POST_ACCESS_DENIED' };
        if (writing.recruitmentStatus === 'OPEN') markRecruitmentClosed(db, writingId);
        return {};
    });
}

// 정원 확인과 참가자 추가를 같은 트랜잭션에서 처리해 동시에 참가해도 정원을 넘기지 않게 한다.
function joinWriting(writingId, userId) {
    return runInTransaction(db, () => {
        const writing = findWritingById(db, writingId);
        if (!writing) return { code: 'POST_NOT_FOUND' };
        if (writing.recruitmentStatus === 'CLOSED' || !hasPurchaseLimits(writing)) {
            return { code: 'RECRUITMENT_CLOSED' };
        }
        if (hasParticipant(db, writingId, userId)) return { code: 'ALREADY_JOINED' };
        if (writing.participantCount >= writing.targetCount) return { code: 'CAPACITY_EXCEEDED' };

        addParticipant(db, writingId, userId);
        return { writingId, participantCount: writing.participantCount + 1, joined: true };
    });
}

// 참가를 취소한다. 작성자는 기본 참가자이므로 자신의 글에서 탈퇴할 수 없다.
function leaveWriting(writingId, userId) {
    return runInTransaction(db, () => {
        const writing = findWritingById(db, writingId);
        if (!writing) return { code: 'POST_NOT_FOUND' };
        if (writing.author_id === userId) return { code: 'OWNER_CANNOT_LEAVE' };
        if (writing.recruitmentStatus === 'CLOSED') return { code: 'RECRUITMENT_CLOSED' };

        removeParticipant(db, writingId, userId);
        return {};
    });
}

// 작성자와 모집 상태를 확인한 뒤 삭제 표시를 남겨 일반 조회에서 제외한다.
function deleteWriting(writingId, userId) {
    const writing = findWritingById(db, writingId);
    if (!writing) return { code: 'POST_NOT_FOUND' };
    if (writing.author_id !== userId) return { code: 'POST_ACCESS_DENIED' };
    if (writing.recruitmentStatus === 'CLOSED') return { code: 'WRITING_LOCKED' };
    if (!markWritingDeleted(db, writingId, userId)) return { code: findWritingById(db, writingId)?.recruitmentStatus === 'CLOSED' ? 'WRITING_LOCKED' : 'POST_NOT_FOUND' };
    return {};
}

// 존재하는 글에 신고 사유를 저장하며, 같은 사용자의 같은 글 신고는 중복으로 받지 않는다.
function reportWriting(writingId, reporterId, body) {
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    if (!reason || reason.length > 1000) {
        return { code: 'VALIDATION_ERROR', fieldErrors: { reason: '신고 사유를 1자 이상 1,000자 이하로 입력해 주세요.' } };
    }

    const result = createReport(db, { writingId, reporterId, reason });
    if (result.changes) return { id: result.lastInsertRowid, writingId };
    if (!findWritingById(db, writingId)) return { code: 'POST_NOT_FOUND' };
    return { code: 'ALREADY_REPORTED' };
}

// 목록 표시 정보와 총 개수를 함께 반환한다. 화면이 글마다 상세 API를 다시 부를 필요가 없다.
function getMainWritings(page, size) {
    const offset = page * size;
    const items = findMainWritings(db, { size, offset }).map(withEstimatedPrices);
    const totalElements = countVisibleWritings(db);
    return { items, page, size, totalElements, hasNext: offset + items.length < totalElements };
}

function getMyPage(userId) {
    const user = findUserById(userId);
    if (!user) return { code: 'UNAUTHORIZED' };
    return { user, ...getMyWritings(userId) };
}

// 내가 작성한 글과 참가한 글에 금액/인원 정보를 붙여 한 번의 마이페이지 요청으로 표시한다.
function getMyWritings(userId) {
    return {
        written: findWrittenByUser(db, userId).map(withEstimatedPrices),
        joined: findJoinedByUser(db, userId).map(withEstimatedPrices)
    };
}

module.exports = {
    getWritings, getWriting, addWriting, updateWriting, joinWriting, leaveWriting, deleteWriting, reportWriting,
    getMyWritings, closeWriting, getMainWritings, getMyPage
};
