// 마이페이지: 서버에서 내 활동을 한 번에 받아 작성한 글과 참가한 글을 표시한다.
import { api, won, writingPath } from './writing-api.js';
import { badge, dateLabel, participantLabel, text } from './community-ui.js';

const get = id => document.getElementById(id);
let data;
// written은 내가 작성한 글, joined는 참가한 글이며 현재 선택한 탭의 데이터 키로도 사용한다.
let selected = 'written';
let filter = 'all';
// 삭제 처리가 끝나기 전 다시 삭제 버튼을 누르는 것을 막는 상태값이다.
let busy = false;
const status = get('mypage-status');

// 작성한 글/참가한 글과 모집 상태를 선택해 표시한다. 필터나 정렬 변경은 받은 데이터로 처리한다.
function render() {
    get('username').textContent = data.user.username;
    get('user-role').textContent = data.user.role === 'ADMIN' ? '대N 관리자' : '대N 공동구매 멤버';
    get('written-count').textContent = data.written.length + '개';
    get('joined-count').textContent = data.joined.length + '개';
    get('active-count').textContent = data.written.filter(post => post.recruitmentStatus !== 'CLOSED').length + '개';
    get('personal-list-title').textContent = selected === 'written' ? '내가 작성한 글' : '내가 참가한 글';
    const list = data[selected];
    // 탭별 전체/모집 중/마감 개수를 계산해 필터 버튼 옆 숫자를 맞춘다.
    for (const state of ['all', 'open', 'closed']) {
        const count = list.filter(post => state === 'all' || (post.recruitmentStatus === 'CLOSED') === (state === 'closed')).length;
        get('filter-count-' + state).textContent = '(' + count + ')';
    }
    // 선택한 탭 목록에 모집 상태 필터를 적용하고 최신순 또는 금액순으로 정렬한다.
    const filtered = list.filter(post => filter === 'all' || (post.recruitmentStatus === 'CLOSED') === (filter === 'closed'))
        .sort((a, b) => get('personal-sort').value === 'price' ? (a.expectedPricePerPerson ?? Infinity) - (b.expectedPricePerPerson ?? Infinity) || b.id - a.id : (b.createdAt || b.id) - (a.createdAt || a.id));
    get('personal-list-count').textContent = '총 ' + filtered.length + '개의 글이 있어요.';
    get('personal-empty').hidden = filtered.length > 0;
    const container = get('personal-list');
    // 이전에 표시한 행을 지운 뒤 현재 필터 결과로 다시 채운다.
    container.replaceChildren();
    for (const post of filtered) {
        const row = text('article', '', 'personal-row');
        const photoLink = document.createElement('a');
        photoLink.href = writingPath(post.id);
        photoLink.setAttribute('aria-label', post.title + ' 상세 보기');
        const photo = document.createElement('img');
        photo.src = post.photoUrl || '/image/basket-cutout.png';
        photo.alt = '';
        // 목록 아래에 있는 이미지는 브라우저가 필요할 때 불러오도록 한다.
        photo.loading = 'lazy';
        photo.className = 'personal-photo';
        photoLink.append(photo);
        const info = text('div', '', 'personal-info');
        const title = text('h3', '');
        const titleLink = text('a', post.title);
        titleLink.href = writingPath(post.id);
        title.append(titleLink, badge(post));
        const metadata = text('div', '', 'personal-metadata');
        if (post.createdAt) {
            metadata.append(text('span', dateLabel(post.createdAt)));
        }
        metadata.append(text('span', '현재 ' + participantLabel(post)), text('span', '1인 예상 ' + won(post.expectedPricePerPerson)));
        info.append(title, text('p', post.content || '함께하는 학교 공동구매'), metadata);
        const actions = text('div', '', 'row-actions');
        // 내 작성 목록의 모집 중인 글만 수정/삭제 버튼을 표시한다. 참가한 글에는 상세 보기만 표시한다.
        const canEdit = selected === 'written' && post.recruitmentStatus !== 'CLOSED';
        const edit = text('a', canEdit ? '수정' : '상세 보기');
        // 같은 자리에 놓인 링크를 편집 가능한 글은 수정 화면, 나머지는 상세 화면으로 연결한다.
        edit.href = canEdit ? '/html/create.html?edit=' + post.id : writingPath(post.id);
        actions.append(edit);
        if (canEdit) {
            const remove = text('button', '삭제', 'danger');
            remove.type = 'button';
            remove.addEventListener('click', () => deletePost(post, remove));
            actions.append(remove);
        }
        row.append(photoLink, info, actions);
        container.append(row);
    }
}

// 프로필, 작성한 글, 참가한 글을 한 번에 받으므로 전체 공개 목록이나 글별 상세를 다시 조회하지 않는다.
async function load() {
    data = await api('/api/other/mypage');
    get('my-dashboard').hidden = false;
    render();
}

// 확인창에서 동의한 경우에만 삭제 요청을 보내고 성공 후 목록과 통계를 다시 불러온다.
async function deletePost(post, button) {
    if (busy || !confirm('“' + post.title + '” 글을 삭제할까요?')) return;
    busy = true;
    button.disabled = true;
    try {
        await api('/api/writing/' + post.id, 'DELETE');
        await load();
        status.textContent = '게시글을 삭제했어요.';
    } catch (error) { status.textContent = error.message; }
    finally { busy = false; button.disabled = false; }
}

for (const button of document.querySelectorAll('[data-personal-list]')) button.addEventListener('click', () => {
    selected = button.dataset.personalList;
    for (const item of document.querySelectorAll('[data-personal-list]')) item.setAttribute('aria-current', String(item === button));
    render();
});
for (const button of document.querySelectorAll('[data-personal-filter]')) button.addEventListener('click', () => {
    filter = button.dataset.personalFilter;
    for (const item of document.querySelectorAll('[data-personal-filter]')) item.setAttribute('aria-pressed', String(item === button));
    render();
});
get('personal-sort').addEventListener('change', render);
try { await load(); }
catch (error) {
    status.textContent = error.status === 401 ? '로그인 후 내 활동을 확인할 수 있어요.' : error.message;
    status.classList.add('error-box');
    // 로그인하지 않은 방문자에게는 마이페이지 내용 대신 로그인 화면으로 갈 링크를 보여 준다.
    if (error.status === 401) {
        const link = text('a', '로그인하기', 'primary');
        link.href = '/html/login.html';
        status.append(document.createTextNode(' '), link);
    }
}
