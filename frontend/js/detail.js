// 상세 화면: 글과 사진을 표시하고 참가/취소, 신고, 작성자의 수정/마감/삭제 버튼을 연결한다.
import { api, viewer, won } from './writing-api.js';
import { recruitment, text } from './community-ui.js';
import { authPath } from './auth-navigation.js';

const params = new URLSearchParams(location.search);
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
let post;
let user;
let pending = false;

function renderPhotos() {
    const urls = post.photoUrls || (post.photoUrl ? [post.photoUrl] : []);
    const image = get('main-image');
    image.hidden = !urls.length;
    get('no-photo').hidden = Boolean(urls.length);
    if (urls.length) image.src = urls[0];
    else image.removeAttribute('src');
    const container = get('detail-photos');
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
    get('expected-price').textContent = won(post.expectedPricePerPerson);
    get('participant-count').textContent = post.targetCount == null ? post.participantCount + '명'
        : post.participantCount + ' / ' + post.targetCount + '명';
    renderPhotos();
    get('pickup-location').textContent = post.pickupLocation || '';
    get('deadline-date').textContent = (post.deadlineDate || '').replaceAll('-', '. ');
    get('pickup-row').hidden = !post.pickupLocation;
    get('deadline-row').hidden = !post.deadlineDate;
    get('detail-logistics').hidden = !post.pickupLocation && !post.deadlineDate;

    const link = get('product-url');
    const url = post.productUrl && URL.canParse(post.productUrl) ? new URL(post.productUrl) : null;
    link.hidden = !url || !['http:', 'https:'].includes(url.protocol);
    if (!link.hidden) link.href = url.href;
    renderActions();
    panel.hidden = false;
}

function signIn() {
    if (user) return true;
    location.assign(authPath('login', location.pathname + location.search));
    return false;
}

// 참가/취소, 신고, 마감, 삭제 처리 중에는 중복 클릭을 막고 성공 또는 실패 메시지를 표시한다.
async function runAction(action, success) {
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

async function initialize() {
    if (!Number.isSafeInteger(writingId) || writingId < 1) throw new Error('글 번호가 올바르지 않아요.');
    user = await viewer();
    await loadDetails();
}

get('edit-link').addEventListener('click', event => { if (pending) event.preventDefault(); });

initialize().catch(error => { status.textContent = error.message; });
