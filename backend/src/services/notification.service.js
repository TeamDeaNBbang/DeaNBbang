// 삭제 메일 작업자: DB의 대기 작업을 가져와 보내고, 실패한 작업은 나중에 다시 시도하도록 예약한다.
const notifications = require('../repositories/notification.repository');
const mail = require('./email.service');
let running = false;

async function deliverPending() {
    if (running) return;
    running = true;
    try {
        for (let i = 0; i < 10; i++) {
            const job = notifications.claimNext();
            if (!job) break;
            try {
                await mail.sendDeletionNotice(job);
            } catch {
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
