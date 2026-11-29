let viewerRequest;

export async function api(path, method = 'GET', body) {
    const options = { method, credentials: 'same-origin' };
    if (body instanceof FormData) {
        options.body = body;
    } else if (body !== undefined) {
        options.headers = { 'Content-Type': 'application/json' };
        options.body = JSON.stringify(body);
    }

    let response;
    try {
        response = await fetch(path, options);
    } catch {
        throw new Error('서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
    }
    const data = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) {
        const fields = data?.fieldErrors && Object.values(data.fieldErrors).join(' ');
        const error = new Error(fields || data?.message || '요청을 처리하지 못했어요.');
        error.status = response.status;
        error.code = data?.code;
        throw error;
    }
    return data;
}

export function viewer() {
    viewerRequest ??= api('/api/auth/me').catch(error => {
        if (error.status === 401) return null;
        viewerRequest = undefined;
        throw error;
    });
    return viewerRequest;
}

export async function allPages(path) {
    const items = [];
    let page = 0;
    let response;
    do {
        response = await api(path + '?page=' + page++ + '&size=100');
        items.push(...response.items);
        if (response.hasNext && !response.items.length) throw new Error('목록을 다시 불러와 주세요.');
    } while (response.hasNext);
    return items;
}

export function writingPath(id) {
    return '/html/detail.html?id=' + encodeURIComponent(id);
}

export function won(amount) {
    return Number.isFinite(amount) ? amount.toLocaleString('ko-KR') + '원' : '미설정';
}
