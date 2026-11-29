import { api, viewer } from './writing-api.js';

const loginLink = document.querySelector('#login-link');
const logoutButtons = [...document.querySelectorAll('[data-action="logout"]')];
const myPageLink = document.querySelector('#my-page-link');
const adminLink = document.querySelector('#admin-link');
const status = document.querySelector('#session-status');

viewer().then(user => {
    if (loginLink) loginLink.hidden = Boolean(user);
    for (const button of logoutButtons) button.hidden = !user;
    if (myPageLink) myPageLink.hidden = !user;
    if (adminLink) adminLink.hidden = user?.role !== 'ADMIN';
    const accountLink = document.querySelector('#account-link');
    if (accountLink) accountLink.hidden = !user;
    for (const name of document.querySelectorAll('[data-viewer-name]')) name.textContent = user?.username || '내 계정';
}).catch(error => {
    if (status) status.textContent = error.message;
});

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
