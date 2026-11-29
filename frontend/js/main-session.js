// 공통 헤더: 로그인 상태에 따라 이름과 메뉴를 표시하고, 글쓰기 이동과 로그아웃을 처리한다.
import { api, viewer } from './writing-api.js';
import { authPath } from './auth-navigation.js';

const loginLink = document.querySelector('#login-link');
const logoutButtons = [...document.querySelectorAll('[data-action="logout"]')];
const myPageLink = document.querySelector('#my-page-link');
const adminLink = document.querySelector('#admin-link');
const status = document.querySelector('#session-status');
const sessionAccount = document.querySelector('.session-account');
let retryButton;
if (loginLink) loginLink.href = authPath('login', new URLSearchParams(location.search).get('next') || location.pathname + location.search);

// 비로그인 사용자가 글쓰기를 누르면 로그인 화면으로 보내고 돌아올 주소도 기억한다.
document.addEventListener('click', async event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || link.target === '_blank') return;
    const destination = new URL(link.href, location.origin);
    if (destination.origin !== location.origin || destination.pathname !== '/html/create.html') return;
    event.preventDefault();
    try {
        const user = await viewer();
        const path = destination.pathname + destination.search;
        location.assign(user ? path : authPath('login', path));
    } catch (error) { if (status) status.textContent = error.message; }
});

// 계정 확인이 끝난 뒤 이름이나 로그인 버튼을 표시해 화면 이동 중 로그인 버튼이 먼저 보이지 않게 한다.
async function displaySession() {
    sessionAccount?.setAttribute('aria-busy', 'true');
    if (retryButton) retryButton.hidden = true;
    if (status) status.textContent = '';
    try {
        const user = await viewer();
        for (const name of document.querySelectorAll('[data-viewer-name]')) name.textContent = user?.username || '내 계정';
        if (loginLink) loginLink.hidden = Boolean(user);
        for (const button of logoutButtons) button.hidden = !user;
        if (myPageLink) myPageLink.hidden = !user;
        if (adminLink) adminLink.hidden = user?.role !== 'ADMIN';
        const accountLink = document.querySelector('#account-link');
        if (accountLink) accountLink.hidden = !user;
    } catch (error) {
        if (status) status.textContent = error.message;
        if (!retryButton && loginLink) {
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
