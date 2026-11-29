// 삭제 메일 작업자: DB의 대기 작업을 가져와 보내고, 실패한 작업은 나중에 다시 시도하도록 예약한다.
const notifications = require('../repositories/notification.repository');
const mail = require('./email.service');
// 같은 프로세스에서 이전 발송이 끝나기 전에 주기 실행이 겹치는 것을 막는다.
let running = false;

async function deliverPending() {
    if (running) return;
    running = true;
    try {
        // 한 번에 최대 10건만 처리해 대기열을 무한히 붙잡고 있지 않도록 한다.
        for (let i = 0; i < 10; i++) {
            const job = notifications.claimNext();
            if (!job) break;
            try {
                await mail.sendDeletionNotice(job);
            } catch {
                // 일시적인 메일 실패는 게시글 삭제를 취소하지 않고 다음 발송 시각을 다시 예약한다.
                notifications.scheduleRetry(job.id, job.attempts);
                console.error('Deletion email failed', { notificationId: job.id, attempt: job.attempts });
                continue;
            }
            notifications.markSent(job.id, job.attempts);
        }
    } finally {
        running = false;
    }
}

module.exports = { deliverPending };
