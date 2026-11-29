// 게시글 API 주소를 연결한다. 조회 외에 작성, 수정, 참가, 신고 등에는 로그인 확인을 먼저 거친다.
const express = require('express');
const {
    listWritings, getWritingDetail, postWriting, patchWriting, postWritingPhoto, postWritingJoin, postWritingLeave,
    requireWritingLogin, readWritingId, deleteWritingByOwner, postWritingReport, getMyWritingList,
    postWritingClose
} = require('../controllers/writing.controller');
const { writingPhotoDir } = require('../services/writing-photo.service');

const router = express.Router();
router.get('/', listWritings);
router.post('/', requireWritingLogin, express.json(), postWriting);
router.post('/photo', requireWritingLogin,
    express.raw({ type: 'multipart/form-data', limit: '6mb', inflate: false }), postWritingPhoto);
router.use('/photo', express.static(writingPhotoDir, {
    index: false,
    redirect: false,
    setHeaders(res) { res.setHeader('X-Content-Type-Options', 'nosniff'); }
}));
router.post('/close', requireWritingLogin, express.json(), readWritingId, postWritingClose);
router.post('/join', requireWritingLogin, express.json(), readWritingId, postWritingJoin);
router.post('/leave', requireWritingLogin, express.json(), readWritingId, postWritingLeave);
router.post('/accuse/:writingId', requireWritingLogin, readWritingId, express.json(), postWritingReport);
router.get('/me', requireWritingLogin, getMyWritingList);
router.get('/:writingId', readWritingId, getWritingDetail);
router.patch('/:writingId', requireWritingLogin, readWritingId, express.json(), patchWriting);
router.delete('/:writingId', requireWritingLogin, readWritingId, deleteWritingByOwner);

module.exports = router;
