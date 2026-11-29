const allowedDestinations = new Set(['/', '/html/MainPage.html', '/html/Mypage.html', '/html/create.html', '/html/detail.html', '/html/admin.html']);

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
