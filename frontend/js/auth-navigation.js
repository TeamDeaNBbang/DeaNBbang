// 인증 화면 공통 기능: 로그인 후 돌아갈 주소, 로그인/회원가입 탭 이동, 비밀번호 표시 전환을 처리한다.
// 로그인 후 돌아갈 수 있는 내부 화면 주소를 목록으로 정해 둔다.
const allowedDestinations = new Set(['/', '/html/MainPage.html', '/html/Mypage.html', '/html/create.html', '/html/detail.html', '/html/admin.html']);

// 로그인 후 이동은 이 사이트의 허용된 화면으로만 제한하고, 주소가 잘못되면 홈으로 돌려보낸다.
export function safeReturnPath(value, origin = location.origin) {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\r\n]/.test(value)) return '/';
    try {
        // 상대 경로도 현재 사이트를 기준으로 해석하고 외부 주소나 허용하지 않은 경로면 홈으로 바꾼다.
        const url = new URL(value, origin);
        return url.origin === origin && allowedDestinations.has(url.pathname) ? url.pathname + url.search : '/';
    } catch { return '/'; }
}

// 복귀 주소가 홈이 아니면 next 쿼리에 넣는다. encodeURIComponent로 경로의 특수문자를 인코딩한다.
export function authPath(page, returnTo) {
    const next = safeReturnPath(returnTo);
    return '/html/' + (page === 'signup' ? 'signup' : 'login') + '.html' + (next === '/' ? '' : '?next=' + encodeURIComponent(next));
}

// 로그인/회원가입을 오가도 복귀 주소를 유지하고, 눈 버튼으로 비밀번호 표시 여부를 바꾼다.
export function initializeAuthPage() {
    const next = safeReturnPath(new URLSearchParams(location.search).get('next'));
    // 로그인에서 회원가입으로 탭을 바꿔도 같은 next 주소를 유지한다.
    for (const link of document.querySelectorAll('[data-auth-page]')) link.href = authPath(link.dataset.authPage, next);
    for (const toggle of document.querySelectorAll('[data-password-toggle]')) {
        const input = document.getElementById(toggle.dataset.passwordToggle);
        toggle.addEventListener('click', () => {
            // 값 자체는 그대로 두고 input의 type만 password/text로 바꿔 보기/숨기기를 전환한다.
            const visible = input.type === 'password';
            input.type = visible ? 'text' : 'password';
            // 눌림 상태와 버튼의 읽기용 설명도 바꿔 보조기기에서 현재 동작을 구분할 수 있게 한다.
            toggle.setAttribute('aria-pressed', String(visible));
            toggle.setAttribute('aria-label', visible ? '비밀번호 숨기기' : '비밀번호 보기');
            toggle.querySelector('use').setAttribute('href', '/image/ui-icons.svg#' + (visible ? 'eye-off' : 'eye'));
        });
    }
    return next;
}
