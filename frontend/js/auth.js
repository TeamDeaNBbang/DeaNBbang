// 로그인 화면: 이메일과 비밀번호를 서버에 보내고 성공하면 원래 이동하려던 화면으로 돌아간다.
import { initializeAuthPage } from './auth-navigation.js';
import { api } from './writing-api.js';

// next 주소와 비밀번호 버튼을 준비하고 로그인 성공 시 돌아갈 경로를 받는다.
const returnTo = initializeAuthPage();
const loginForm = document.querySelector('#login-form');
const loginStatus = document.querySelector('#login-status');

// 폼의 기본 새로고침을 막고 로그인 API를 호출한다. 처리 중에는 중복 제출을 막는다.
loginForm.addEventListener('submit', async event => {
    // 폼의 기본 새로고침 전송을 막고 아래의 공통 API 함수로 로그인 요청을 보낸다.
    event.preventDefault();
    const submitButton = loginForm.querySelector('button[type="submit"]');
    // name 속성을 기준으로 폼 입력값을 읽는다. 화면 id와 서버에 보낼 필드 이름은 서로 다를 수 있다.
    const fields = new FormData(loginForm);
    submitButton.disabled = true;
    loginStatus.textContent = '';
    loginStatus.dataset.kind = '';

    try {
        // 세션 저장이 끝나 성공 응답을 받아야 다음 화면으로 이동한다.
        await api(loginForm.action, 'POST', {
            email: fields.get('email'),
            password: fields.get('password'),
        });
        window.location.assign(returnTo);
    } catch (error) {
        // 이메일/비밀번호 오류는 전용 문구로, 나머지 실패는 공통 요청 함수의 메시지로 안내한다.
        loginStatus.textContent = error.status === 401
            ? '이메일 또는 비밀번호를 확인해 주세요.'
            : error.message;
        loginStatus.dataset.kind = 'error';
    // 성공/실패 어느 경우에도 중복 제출을 막았던 버튼을 원래 상태로 되돌린다.
    } finally {
        submitButton.disabled = false;
    }
});
