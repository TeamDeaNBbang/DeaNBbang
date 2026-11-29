// 화면에서 함께 쓰는 서버 요청, 로그인 계정 조회, 목록 조회와 표시 형식을 모아 둔다.
// 진행 중이거나 완료된 계정 조회 Promise를 저장한다. 페이지를 새로 열면 이 변수도 새로 만들어진다.
let viewerRequest;

// 일반 데이터는 JSON으로, 사진 업로드는 FormData로 보낸다. 실패 응답은 화면에서 잡을 오류로 바꾼다.
export async function api(path, method = 'GET', body) {
    // 같은 사이트로 요청할 때 브라우저의 세션 쿠키를 함께 보내 로그인 상태를 전달한다.
    const options = { method, credentials: 'same-origin' };
    // 사진은 브라우저가 multipart 경계를 정해야 하므로 Content-Type을 직접 지정하지 않는다.
    if (body instanceof FormData) {
        options.body = body;
    // 일반 객체는 JSON 문자열로 변환하고 서버가 JSON으로 읽도록 헤더를 붙인다.
    } else if (body !== undefined) {
        options.headers = { 'Content-Type': 'application/json' };
        options.body = JSON.stringify(body);
    }

    let response;
    try {
        // fetch는 네트워크가 끊겼을 때 예외를 던진다. 400/401 같은 HTTP 실패는 아래에서 별도로 확인한다.
        response = await fetch(path, options);
    } catch {
        throw new Error('서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
    }
    // 204 응답에는 JSON 본문이 없으므로 파싱하지 않고 null로 처리한다.
    const data = response.status === 204 ? null : await response.json().catch(() => null);
    // HTTP 상태가 실패 범위면 화면 코드의 catch에서 처리할 수 있도록 Error로 바꾼다.
    if (!response.ok) {
        const fields = data?.fieldErrors && Object.values(data.fieldErrors).join(' ');
        const error = new Error(fields || data?.message || '요청을 처리하지 못했어요.');
        // 상태 코드와 서버 오류 이름을 Error에 붙여 로그인 실패, 입력 오류 등을 화면에서 구분한다.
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
        // 통신 장애 등으로 실패한 조회는 저장하지 않아 다시 확인할 수 있도록 한다.
        viewerRequest = undefined;
        throw error;
    });
    return viewerRequest;
}

// 서버 목록을 100개씩 받아 hasNext가 없어질 때까지 합친다. 화면에서 보여줄 개수는 별도로 정한다.
export async function allPages(path) {
    // 페이지별로 받은 목록을 합칠 배열이며 서버의 페이지 번호는 0부터 시작한다.
    const items = [];
    let page = 0;
    let response;
    do {
        response = await api(path + '?page=' + page++ + '&size=100');
        items.push(...response.items);
        // 다음 페이지가 있다면서 항목이 비어 있으면 반복 요청을 계속하지 않고 멈춘다.
        if (response.hasNext && !response.items.length) throw new Error('목록을 다시 불러와 주세요.');
    } while (response.hasNext);
    return items;
}

// 여러 화면이 같은 상세 주소를 사용하도록 글 번호로 이동 경로를 만드는 함수를 공유한다.
export function writingPath(id) {
    return '/html/detail.html?id=' + encodeURIComponent(id);
}

// 유효한 숫자면 천 단위 쉼표와 원을 붙이고, 금액이 없는 예전 글은 미설정으로 표시한다.
export function won(amount) {
    return Number.isFinite(amount) ? amount.toLocaleString('ko-KR') + '원' : '미설정';
}
