// 로그인 화면: 이메일과 비밀번호를 서버에 보내고 성공하면 원래 이동하려던 화면으로 돌아간다.
import { initializeAuthPage } from './auth-navigation.js';
import { api } from './writing-api.js';

const returnTo = initializeAuthPage();
const loginForm = document.querySelector('#login-form');
const loginStatus = document.querySelector('#login-status');

// 폼의 기본 새로고침을 막고 로그인 API를 호출한다. 처리 중에는 중복 제출을 막는다.
loginForm.addEventListener('submit', async event => {
    event.preventDefault();
    const submitButton = loginForm.querySelector('button[type="submit"]');
    const fields = new FormData(loginForm);
    submitButton.disabled = true;
    loginStatus.textContent = '';
    loginStatus.dataset.kind = '';

    try {
        await api(loginForm.action, 'POST', {
            email: fields.get('email'),
            password: fields.get('password'),
        });
        window.location.assign(returnTo);
    } catch (error) {
        loginStatus.textContent = error.status === 401
            ? '이메일 또는 비밀번호를 확인해 주세요.'
            : error.message;
        loginStatus.dataset.kind = 'error';
    } finally {
        submitButton.disabled = false;
    }
});
