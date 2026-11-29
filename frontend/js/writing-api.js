// 화면에서 함께 쓰는 서버 요청, 로그인 계정 조회, 목록 조회와 표시 형식을 모아 둔다.
let viewerRequest;

// 일반 데이터는 JSON으로, 사진 업로드는 FormData로 보낸다. 실패 응답은 화면에서 잡을 오류로 바꾼다.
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

// 같은 페이지의 여러 코드가 계정 정보를 요청해도 하나의 Promise를 공유한다. 401은 비로그인으로 처리한다.
export function viewer() {
    viewerRequest ??= api('/api/auth/me').catch(error => {
        if (error.status === 401) return null;
        viewerRequest = undefined;
        throw error;
    });
    return viewerRequest;
}

// 서버 목록을 100개씩 받아 hasNext가 없어질 때까지 합친다. 화면에서 보여줄 개수는 별도로 정한다.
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
