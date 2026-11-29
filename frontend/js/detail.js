// 상세 화면: 글과 사진을 표시하고 참가/취소, 신고, 작성자의 수정/마감/삭제 버튼을 연결한다.
import { api, viewer, won } from './writing-api.js';
import { recruitment, text } from './community-ui.js';
import { authPath } from './auth-navigation.js';

const params = new URLSearchParams(location.search);
// 상세 주소의 id 또는 기존 writingId 쿼리를 숫자로 바꿔 API 대상 글을 정한다.
const writingId = Number(params.get('id') ?? params.get('writingId'));
const endpoint = '/api/writing/' + writingId;
const get = id => document.getElementById(id);
const status = get('detail-message');
const panel = get('post-detail');
const participation = get('participation');
const closeButton = get('close-button');
const deleteButton = get('delete-button');
const reportButton = get('report-button');
const reportForm = get('report-form');
const reportSubmit = reportForm.querySelector('[type=submit]');
// post는 최신 글 정보, user는 계정 정보이며 pending은 버튼 처리 중인지 나타낸다.
let post;
let user;
let pending = false;

function renderPhotos() {
    // 새 사진 배열이 없으면 이전 대표 사진 필드를 한 장짜리 배열로 바꿔 표시한다.
    const urls = post.photoUrls || (post.photoUrl ? [post.photoUrl] : []);
    const image = get('main-image');
    image.hidden = !urls.length;
    get('no-photo').hidden = Boolean(urls.length);
    if (urls.length) image.src = urls[0];
    else image.removeAttribute('src');
    const container = get('detail-photos');
    // 사진이 한 장뿐이면 고를 필요가 없으므로 썸네일 목록은 숨긴다.
    container.hidden = urls.length < 2;
    container.replaceChildren();
    urls.forEach((url, index) => {
        const button = text('button', '');
        button.type = 'button';
        button.setAttribute('aria-label', (index + 1) + '번 상품 사진 보기');
        button.setAttribute('aria-pressed', String(index === 0));
        const thumbnail = document.createElement('img');
        thumbnail.src = url;
        thumbnail.alt = '';
        button.append(thumbnail);
        // 썸네일을 누르면 큰 사진 주소와 설명, 선택한 버튼 상태만 바꾼다.
        button.addEventListener('click', () => {
            image.src = url;
            image.alt = post.title + ' · ' + (index + 1) + '번 사진';
            for (const item of container.children) item.setAttribute('aria-pressed', String(item === button));
        });
        container.append(button);
    });
    image.alt = post.title + ' · 1번 사진';
}

// 작성자 여부, 참가 여부, 정원과 마감 상태에 따라 사용할 수 있는 버튼을 정한다.
function renderActions() {
    // 현재 계정 번호와 글의 작성자 번호를 비교해 작성자 전용 버튼을 표시할지 판단한다.
    const owner = user?.id === post.author_id;
    const closed = post.recruitmentStatus === 'CLOSED';
    const validPurchase = post.totalPrice > 0 && post.targetCount >= 2;
    const full = validPurchase && post.participantCount >= post.targetCount;
    const edit = get('edit-link');
    get('owner-actions').hidden = !owner || closed;
    get('closed-notice').hidden = !owner || !closed;
    edit.hidden = !owner || closed;
    edit.href = '/html/create.html?edit=' + writingId;
    edit.setAttribute('aria-disabled', String(pending));
    closeButton.hidden = !owner || closed;
    deleteButton.hidden = !owner || closed;
    closeButton.disabled = pending;
    deleteButton.disabled = pending;
    reportButton.disabled = pending;
    reportSubmit.disabled = pending;
    participation.hidden = owner;
    // 처리 중, 마감, 정원 초과 등의 상황에서는 참가 버튼을 잠그되 이미 참가한 사람의 취소 가능 여부도 구분한다.
    participation.disabled = pending || closed || (!post.isJoined && (full || !validPurchase));
    if (closed) participation.textContent = '모집 마감';
    else if (post.isJoined) participation.textContent = '참가 취소';
    else if (!validPurchase) participation.textContent = '참가할 수 없는 글';
    else if (full) participation.textContent = '정원이 찼어요';
    else participation.textContent = '참가하기';
}

// 최신 글 정보를 받아 사진, 인원, 금액, 거래 장소와 버튼 상태를 함께 갱신한다.
async function loadDetails() {
    post = await api(endpoint);
    document.title = post.title + ' | 대N';
    get('post-title').textContent = post.title;
    get('post-content').textContent = post.content ?? '';
    get('product-name').textContent = post.productName ?? '';
    const recruitmentState = recruitment(post);
    get('recruitment-status').textContent = recruitmentState.label;
    get('recruitment-status').dataset.state = recruitmentState.type;
    get('total-price').textContent = won(post.totalPrice);
    get('price-per-person').textContent = won(post.pricePerPerson);
    // 현재 인원 기준 금액과 목표 달성 기준 금액은 서버에서 각각 계산해 받은 값이다.
    get('expected-price').textContent = won(post.expectedPricePerPerson);
    get('participant-count').textContent = post.targetCount == null ? post.participantCount + '명'
        : post.participantCount + ' / ' + post.targetCount + '명';
    renderPhotos();
    get('pickup-location').textContent = post.pickupLocation || '';
    get('deadline-date').textContent = (post.deadlineDate || '').replaceAll('-', '. ');
    get('pickup-row').hidden = !post.pickupLocation;
    get('deadline-row').hidden = !post.deadlineDate;
    get('detail-logistics').hidden = !post.pickupLocation && !post.deadlineDate;

    // 외부 상품 주소가 올바른 HTTP(S) 주소일 때만 원본 상품 보기 링크를 표시한다.
    const link = get('product-url');
    const url = post.productUrl && URL.canParse(post.productUrl) ? new URL(post.productUrl) : null;
    link.hidden = !url || !['http:', 'https:'].includes(url.protocol);
    if (!link.hidden) link.href = url.href;
    renderActions();
    panel.hidden = false;
}

// 로그인이 필요한 행동은 먼저 계정을 확인하고 비로그인이면 이 상세 주소를 복귀 경로로 기억한다.
function signIn() {
    if (user) return true;
    location.assign(authPath('login', location.pathname + location.search));
    return false;
}

// 참가/취소, 신고, 마감, 삭제 처리 중에는 중복 클릭을 막고 성공 또는 실패 메시지를 표시한다.
async function runAction(action, success) {
    // 같은 처리 중에 참가/마감/삭제 요청이 반복 전송되지 않게 한다.
    if (pending) return;
    pending = true;
    renderActions();
    status.textContent = '';
    try {
        await action();
        status.textContent = success;
    } catch (error) {
        status.textContent = error.message;
        if (error.status === 404) panel.hidden = true;
        if (error.code === 'WRITING_LOCKED') post.recruitmentStatus = 'CLOSED';
    } finally {
        pending = false;
        renderActions();
    }
}

participation.addEventListener('click', () => {
    if (!signIn()) return;
    const leaving = post.isJoined;
    runAction(async () => {
        await api('/api/writing/' + (leaving ? 'leave' : 'join'), 'POST', { writingId });
        await loadDetails();
    }, leaving ? '참가를 취소했어요.' : '공동구매에 참가했어요.');
});

// 모집 마감은 이후 수정/삭제가 불가능하므로 확인창에서 이 조건을 안내한다.
closeButton.addEventListener('click', () => {
    if (!window.confirm('이 글의 모집을 마감할까요?\n\n마감 후에는 글을 수정하거나 삭제할 수 없습니다.')) return;
    runAction(async () => {
        await api('/api/writing/close', 'POST', { writingId });
        await loadDetails();
    }, '모집을 마감했어요.');
});

deleteButton.addEventListener('click', () => {
    if (!window.confirm('이 모집 글을 삭제할까요?')) return;
    runAction(async () => {
        await api(endpoint, 'DELETE');
        location.assign('/');
    }, '글을 삭제했어요.');
});

reportButton.addEventListener('click', () => {
    if (!signIn()) return;
    reportForm.hidden = false;
    reportButton.setAttribute('aria-expanded', 'true');
    get('report-reason').focus();
});
get('report-cancel').addEventListener('click', () => {
    reportForm.hidden = true;
    reportButton.setAttribute('aria-expanded', 'false');
    reportButton.focus();
});
// 신고 성공 후에는 입력 폼을 비우고 닫아 같은 입력이 남아 다시 제출되지 않도록 한다.
reportForm.addEventListener('submit', event => {
    event.preventDefault();
    const reason = get('report-reason').value.trim();
    runAction(async () => {
        await api('/api/writing/accuse/' + writingId, 'POST', { reason });
        reportForm.reset();
        reportForm.hidden = true;
        reportButton.setAttribute('aria-expanded', 'false');
    }, '신고를 접수했어요.');
});

// 주소의 글 번호를 검사한 뒤 계정 정보와 글 정보를 차례로 읽고 초기 화면을 만든다.
async function initialize() {
    if (!Number.isSafeInteger(writingId) || writingId < 1) throw new Error('글 번호가 올바르지 않아요.');
    user = await viewer();
    await loadDetails();
}

get('edit-link').addEventListener('click', event => { if (pending) event.preventDefault(); });

initialize().catch(error => { status.textContent = error.message; });
