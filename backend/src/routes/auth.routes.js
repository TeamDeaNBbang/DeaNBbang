// 인증 API 주소와 컨트롤러를 연결한다. /me는 계정 정보, /session은 세션의 로그인 여부를 반환한다.
const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const auth = require('../controllers/auth.controller');
const requireLogin = require('../middleware/requireLogin');

const router = Router();
const throttle = limit => rateLimit({
    windowMs: 10 * 60 * 1000,
    limit,
    message: { code: 'TOO_MANY_REQUESTS' },
});

router.post('/login', throttle(30), auth.login);
router.post('/logout', auth.logout);
router.get('/session', auth.getSessionStatus);
router.get('/me', requireLogin, (req, res) => {
    return res.set('Cache-Control', 'no-store').json(req.user);
});
router.post('/email-verifications', throttle(10), auth.issueVerification);
router.post('/email-verifications/verify', throttle(20), auth.verifyEmail);
router.post('/signup', throttle(10), auth.signup);

module.exports = router;
