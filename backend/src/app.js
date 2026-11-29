// Express 앱 설정: 화면 파일을 제공하고 API에 세션, 출처 검사, 경로, 오류 처리를 순서대로 연결한다.
const express = require('express');
const path = require('node:path');
const { sessionMiddleware } = require('./config/session');
const authRoutes = require('./routes/auth.routes');
const adminRoutes = require('./routes/admin.routes');
const requireSameOrigin = require('./middleware/requireSameOrigin');
const errorHandler = require('./middleware/errorHandler');

const app = express();
// Railway가 앞에서 HTTPS 요청을 전달하므로 Express가 프록시 정보를 한 단계 신뢰하도록 설정한다.
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
// HTML, CSS, JS, 이미지 요청은 frontend 폴더의 파일을 찾아 응답한다.
app.use(express.static(path.join(__dirname, '../../frontend')));


// 도메인만 입력했을 때 메인 HTML 주소로 이동시킨다.
app.get('/', (req, res) => {
  res.redirect('/html/MainPage.html');
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// API에서는 먼저 세션을 읽어야 뒤의 컨트롤러가 로그인한 사용자를 확인할 수 있다.
app.use('/api', sessionMiddleware);
app.use('/api', requireSameOrigin);
// JSON 요청 본문을 req.body로 변환한 다음 인증 경로로 넘긴다.
app.use('/api/auth', express.json(), authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/writing', require('./routes/writing.routes'));
app.use('/api/other', require('./routes/other.routes'));
// 다른 처리 과정에서 발생한 오류는 마지막에 공통 오류 처리기로 모인다.
app.use(errorHandler);

module.exports = app;
