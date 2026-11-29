// 실행 시작점: HTTP 서버를 켜고 삭제 안내 메일 대기열을 주기적으로 처리한다.
const app = require('./app');
const { deliverPending } = require('./services/notification.service');
// Railway가 제공한 PORT를 우선 사용하고, 로컬에서는 기본 3000번 포트를 사용한다.
const port = process.env.PORT || 3000;

app.listen(port, '0.0.0.0', () => {
  console.log(`서버 주소: http://localhost:${port}`);
  const deliver = () => deliverPending().catch(() => console.error('삭제 안내 메일 처리 실패'));
  deliver();
  // 5초마다 메일 대기열을 확인한다. unref는 이 타이머만으로 프로세스가 계속 살아 있지 않게 한다.
  setInterval(deliver, 5000).unref();
});
