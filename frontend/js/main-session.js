// 공통 헤더: 로그인 상태에 따라 이름과 메뉴를 표시하고, 글쓰기 이동과 로그아웃을 처리한다.
import { api, viewer } from './writing-api.js';
import { authPath } from './auth-navigation.js';

const loginLink = document.querySelector('#login-link');
const logoutButtons = [...document.querySelectorAll('[data-action="logout"]')];
const myPageLink = document.querySelector('#my-page-link');
const adminLink = document.querySelector('#admin-link');
const status = document.querySelector('#session-status');
// 로그인 확인 중 자리와 표시 상태를 유지할 계정 영역이다. 상세처럼 이 영역이 없는 화면도 있다.
const sessionAccount = document.querySelector('.session-account');
let retryButton;
if (loginLink) loginLink.href = authPath('login', new URLSearchParams(location.search).get('next') || location.pathname + location.search);

// 비로그인 사용자가 글쓰기를 누르면 로그인 화면으로 보내고 돌아올 주소도 기억한다.
document.addEventListener('click', async event => {
    const link = event.target.closest('a[href]');
    // 다른 버튼이나 새 탭 열기용 클릭은 가로채지 않고 일반적인 글쓰기 링크 클릭만 처리한다.
    if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || link.target === '_blank') return;
    const destination = new URL(link.href, location.origin);
    if (destination.origin !== location.origin || destination.pathname !== '/html/create.html') return;
    event.preventDefault();
    try {
        const user = await viewer();
        const path = destination.pathname + destination.search;
        // 로그인 사용자는 글쓰기 화면으로, 비로그인 사용자는 복귀 경로를 담은 로그인 화면으로 보낸다.
        location.assign(user ? path : authPath('login', path));
    } catch (error) { if (status) status.textContent = error.message; }
});

// 계정 확인이 끝난 뒤 이름이나 로그인 버튼을 표시해 화면 이동 중 로그인 버튼이 먼저 보이지 않게 한다.
async function displaySession() {
    // 확인 중 상태를 CSS와 보조기기에 알린다. ?.는 해당 요소가 없는 화면에서도 오류 없이 건너뛴다.
    sessionAccount?.setAttribute('aria-busy', 'true');
    if (retryButton) retryButton.hidden = true;
    if (status) status.textContent = '';
    try {
        const user = await viewer();
        for (const name of document.querySelectorAll('[data-viewer-name]')) name.textContent = user?.username || '내 계정';
        if (loginLink) loginLink.hidden = Boolean(user);
        for (const button of logoutButtons) button.hidden = !user;
        if (myPageLink) myPageLink.hidden = !user;
        // 관리자 계정에만 신고 관리 메뉴를 표시한다. 실제 권한 판정은 서버 API에서도 다시 수행한다.
        if (adminLink) adminLink.hidden = user?.role !== 'ADMIN';
        const accountLink = document.querySelector('#account-link');
        if (accountLink) accountLink.hidden = !user;
    } catch (error) {
        if (status) status.textContent = error.message;
        if (!retryButton && loginLink) {
            // 통신 장애를 로그아웃으로 오해해 로그인 버튼을 보여 주는 대신 계정 상태 재확인 버튼을 만든다.
            retryButton = document.createElement('button');
            retryButton.type = 'button';
            retryButton.className = 'session-retry';
            retryButton.textContent = '다시 확인';
            retryButton.setAttribute('aria-label', '로그인 상태 다시 확인');
            retryButton.addEventListener('click', displaySession);
            loginLink.parentElement.append(retryButton);
        }
        if (retryButton) retryButton.hidden = false;
    } finally {
        sessionAccount?.setAttribute('aria-busy', 'false');
    }
}

displaySession();

// 로그아웃 요청을 성공하면 홈으로 이동해 헤더와 페이지 상태를 새 로그인 상태에 맞춘다.
for (const logoutButton of logoutButtons) logoutButton.addEventListener('click', async () => {
    for (const button of logoutButtons) button.disabled = true;
    try {
        await api('/api/auth/logout', 'POST');
        location.assign('/');
    } catch (error) {
        const message = document.querySelector('#mypage-status') || status;
        if (message) message.textContent = error.message;
        for (const button of logoutButtons) button.disabled = false;
    }
});
