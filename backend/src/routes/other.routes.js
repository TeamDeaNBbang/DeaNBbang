// 메인 목록 조회와 로그인한 사용자의 마이페이지 조회 주소를 연결한다.
const { Router } = require('express');
const { listMainWritings, requireWritingLogin, getMyPageInfo } = require('../controllers/writing.controller');

const router = Router();
router.get('/main', listMainWritings);
router.get('/mypage', requireWritingLogin, getMyPageInfo);

module.exports = router;
