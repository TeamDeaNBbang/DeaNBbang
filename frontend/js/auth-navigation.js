// 인증 화면 공통 기능: 로그인 후 돌아갈 주소, 로그인/회원가입 탭 이동, 비밀번호 표시 전환을 처리한다.
const allowedDestinations = new Set(['/', '/html/MainPage.html', '/html/Mypage.html', '/html/create.html', '/html/detail.html', '/html/admin.html']);

// 로그인 후 이동은 이 사이트의 허용된 화면으로만 제한하고, 주소가 잘못되면 홈으로 돌려보낸다.
export function safeReturnPath(value, origin = location.origin) {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\r\n]/.test(value)) return '/';
    try {
        const url = new URL(value, origin);
        return url.origin === origin && allowedDestinations.has(url.pathname) ? url.pathname + url.search : '/';
    } catch { return '/'; }
}

export function authPath(page, returnTo) {
    const next = safeReturnPath(returnTo);
    return '/html/' + (page === 'signup' ? 'signup' : 'login') + '.html' + (next === '/' ? '' : '?next=' + encodeURIComponent(next));
}

// 로그인/회원가입을 오가도 복귀 주소를 유지하고, 눈 버튼으로 비밀번호 표시 여부를 바꾼다.
export function initializeAuthPage() {
    const next = safeReturnPath(new URLSearchParams(location.search).get('next'));
    for (const link of document.querySelectorAll('[data-auth-page]')) link.href = authPath(link.dataset.authPage, next);
    for (const toggle of document.querySelectorAll('[data-password-toggle]')) {
        const input = document.getElementById(toggle.dataset.passwordToggle);
        toggle.addEventListener('click', () => {
            const visible = input.type === 'password';
            input.type = visible ? 'text' : 'password';
            toggle.setAttribute('aria-pressed', String(visible));
            toggle.setAttribute('aria-label', visible ? '비밀번호 숨기기' : '비밀번호 보기');
            toggle.querySelector('use').setAttribute('href', '/image/ui-icons.svg#' + (visible ? 'eye-off' : 'eye'));
        });
    }
    return next;
}
