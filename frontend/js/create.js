// 모집 글 작성/수정 화면: 사진 선택, 예상 금액 계산, 입력 정보 전송을 처리한다.
import { api, viewer, writingPath } from './writing-api.js';
import { text } from './community-ui.js';
import { authPath } from './auth-navigation.js';

const get = id => document.getElementById(id);
const form = get('create-form');
const fields = get('writing-fields');
const submit = get('submit-writing');
const image = get('product-image');
const status = get('form-message');
// 주소에 edit 글 번호가 있으면 수정 모드이며, 없으면 새 글 작성 모드다.
const editingId = new URLSearchParams(location.search).get('edit');
const today = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
// 선택한 파일과 미리보기 주소를 순서대로 보관한다. 기존 사진은 이미 업로드된 주소도 함께 가진다.
let photos = [];
// 큰 미리보기로 보여 줄 사진의 배열 인덱스다. 화면의 1번 사진은 배열의 0번이다.
let selectedPhoto = 0;
let original;
let pending = false;
get('deadline-date').min = today;

// 선택한 사진을 서버 전송 전에 미리 보여 준다. 첫 번째 사진이 대표 사진이다.
function renderPhotos() {
    // 사진을 지운 뒤 선택 번호가 남은 배열 범위를 벗어나지 않도록 보정한다.
    selectedPhoto = Math.max(0, Math.min(selectedPhoto, photos.length - 1));
    const current = photos[selectedPhoto];
    get('image-preview').hidden = !current;
    if (current) get('image-preview').src = current.url;
    else get('image-preview').removeAttribute('src');
    get('upload-zone').classList.toggle('has-photos', photos.length > 0);
    get('image-count').textContent = photos.length + ' / 5';
    get('select-images').disabled = photos.length >= 5;
    const list = get('image-list');
    list.replaceChildren();
    photos.forEach((photo, index) => {
        const tile = text('div', '', 'image-tile');
        const show = text('button', '');
        show.type = 'button';
        show.setAttribute('aria-label', (index + 1) + '번 사진 미리보기' + (index === 0 ? ' (대표 사진)' : ''));
        // 현재 큰 미리보기로 선택한 사진을 썸네일 버튼의 상태로 표시한다.
        show.setAttribute('aria-pressed', String(index === selectedPhoto));
        const thumbnail = document.createElement('img');
        thumbnail.src = photo.url;
        thumbnail.alt = '';
        show.append(thumbnail);
        show.addEventListener('click', () => { selectedPhoto = index; renderPhotos(); });
        const remove = text('button', '×', 'image-remove');
        remove.type = 'button';
        remove.setAttribute('aria-label', (index + 1) + '번 사진 선택 취소');
        remove.addEventListener('click', () => {
            // 브라우저가 만든 임시 주소만 해제해 취소한 파일의 미리보기가 메모리를 계속 잡지 않게 한다.
            if (photo.file) URL.revokeObjectURL(photo.url);
            photos.splice(index, 1);
            get('image-error').textContent = '';
            renderPhotos();
        });
        tile.append(show, remove);
        list.append(tile);
    });
    // 선택하지 않은 나머지 자리도 표시해 최대 다섯 장을 등록할 수 있음을 보여 준다.
    for (let index = photos.length; index < 5; index++) {
        const slot = text('span', '사진 ' + (index + 1), 'empty-image-slot');
        slot.setAttribute('aria-hidden', 'true');
        list.append(slot);
    }
}

// 사진은 최대 5장까지 받으며, 미리보기용 임시 주소를 만들어 선택 목록에 넣는다.
function selectFiles(files) {
    if (pending || fields.disabled || !files.length) return;
    get('image-error').textContent = '';
    if (photos.length + files.length > 5) { get('image-error').textContent = '사진은 최대 5장까지 선택할 수 있어요.'; return; }
    if (files.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024)) {
        get('image-error').textContent = '사진당 5MB 이하의 JPG, PNG, WebP 파일을 선택해 주세요.';
        return;
    }
    // 파일을 서버에 보내기 전에 Object URL로 미리 볼 수 있다. 이 주소는 실제 업로드 URL과 다르다.
    photos.push(...files.map(file => ({ file, url: URL.createObjectURL(file) })));
    selectedPhoto = photos.length - files.length;
    renderPhotos();
}

get('select-images').addEventListener('click', () => image.click());
image.addEventListener('change', () => { selectFiles([...image.files]); image.value = ''; });
get('upload-zone').addEventListener('dragover', event => { event.preventDefault(); if (!fields.disabled) get('upload-zone').classList.add('drag-over'); });
get('upload-zone').addEventListener('dragleave', () => get('upload-zone').classList.remove('drag-over'));
// 파일을 끌어 놓으면 브라우저의 기본 파일 열기를 막고 파일 선택과 같은 검사 함수를 호출한다.
get('upload-zone').addEventListener('drop', event => { event.preventDefault(); get('upload-zone').classList.remove('drag-over'); selectFiles([...event.dataTransfer.files]); });

// 총금액을 작성자 포함 목표 인원으로 나눈 올림 금액을 입력 중에 미리 보여 준다.
function updateEstimate() {
    const total = get('total-price').valueAsNumber;
    const count = get('target-count').valueAsNumber;
    // 총금액/목표 인원이 올바르기 전에는 숫자 대신 대시를 표시하고, 올바르면 나눈 금액을 올림한다.
    const amount = Number.isSafeInteger(total) && total > 0 && Number.isSafeInteger(count) && count >= 2 ? Math.ceil(total / count).toLocaleString('ko-KR') : '—';
    get('expected-price').replaceChildren(document.createTextNode(amount), text('small', '원'));
}
for (const name of ['total-price', 'target-count']) get(name).addEventListener('input', updateEstimate);
for (const name of ['title', 'content']) get(name).addEventListener('input', () => { get(name + '-count').textContent = get(name).value.length; });
get('deadline-date').addEventListener('input', () => {
    const input = get('deadline-date');
    input.setCustomValidity(input.value < today && input.value !== original?.deadlineDate ? '마감 예정일은 오늘 이후로 선택해 주세요.' : '');
});
get('cancel-link').addEventListener('click', event => { if (pending) event.preventDefault(); });

// 작성 화면에 들어올 때 로그인부터 확인한다. 수정 모드라면 기존 글을 채우고 변경 불가 항목은 잠근다.
async function initialize() {
    renderPhotos();
    const user = await viewer();
    if (!user) { location.replace(authPath('login', location.pathname + location.search)); return; }
    // 수정 모드에서는 서버의 기존 글을 읽어 작성자/마감 상태를 확인하고 폼에 채운다.
    if (editingId !== null) {
        if (!/^[1-9]\d*$/.test(editingId)) throw new Error('글 번호가 올바르지 않아요.');
        original = await api('/api/writing/' + editingId);
        if (original.author_id !== user.id) throw new Error('작성자만 글을 수정할 수 있어요.');
        get('cancel-link').href = writingPath(editingId);
        if (original.recruitmentStatus === 'CLOSED') throw new Error('마감한 글은 수정하거나 삭제할 수 없습니다.');
        document.title = '모집 글 수정 | 대N';
        get('form-title').textContent = get('breadcrumb-title').textContent = '모집 글 수정';
        get('cancel-link').href = writingPath(editingId);
        submit.textContent = '수정하기';
        for (const name of ['title', 'content', 'productName', 'productUrl', 'totalPrice', 'targetCount', 'pickupLocation', 'deadlineDate']) form.elements[name].value = original[name] ?? '';
        // 참가자에게 영향을 주는 상품 정보/금액/정원은 등록 후 수정 입력을 잠근다.
        for (const name of ['productName', 'productUrl', 'totalPrice', 'targetCount']) form.elements[name].disabled = true;
        get('edit-purchase-note').hidden = false;
        if (original.deadlineDate && original.deadlineDate < today) get('deadline-date').min = original.deadlineDate;
        photos = (original.photoUrls || (original.photoUrl ? [original.photoUrl] : [])).map(url => ({url, uploadedUrl: url}));
        renderPhotos();
    }
    updateEstimate();
    for (const name of ['title', 'content']) get(name + '-count').textContent = get(name).value.length;
    // 로그인과 수정 가능 여부 확인이 끝난 뒤 폼을 활성화한다.
    fields.disabled = false;
    submit.disabled = false;
}

// 사진을 한 장씩 업로드한 주소들을 글 정보와 함께 저장한다. 수정은 PATCH, 새 작성은 POST를 사용한다.
form.addEventListener('submit', async event => {
    event.preventDefault();
    if (pending || submit.disabled) return;
    if (!photos.length) {
        get('image-error').textContent = '상품 사진을 한 장 이상 선택해 주세요.';
        get('select-images').focus();
        return;
    }
    // 폼의 name 속성으로 입력값을 모으고 숫자 필드는 아래에서 Number로 변환한다.
    const values = new FormData(form);
    const body = {title: values.get('title').trim(), content: values.get('content').trim()};
    for (const name of ['pickupLocation', 'deadlineDate']) {
        const value = values.get(name).trim();
        // 수정에서는 실제로 달라진 수령 정보만 본문에 넣어 불필요한 갱신을 피한다.
        if (!editingId || value !== original[name]) body[name] = value;
    }
    if (!editingId) {
        body.productName = values.get('productName').trim();
        body.productUrl = values.get('productUrl').trim();
        body.totalPrice = Number(values.get('totalPrice'));
        body.targetCount = Number(values.get('targetCount'));
    }
    pending = true;
    form.setAttribute('aria-busy', 'true');
    fields.disabled = true;
    submit.disabled = true;
    submit.textContent = editingId ? '수정 중…' : '등록 중…';
    status.textContent = '';
    try {
        const urls = [];
        for (const photo of photos) {
            // 이미 업로드에 성공한 사진은 재시도할 때 다시 전송하지 않는다.
            if (!photo.uploadedUrl) {
                const upload = new FormData();
                // 사진 업로드 API의 필드 이름 photo에 파일 한 장을 담는다. 여러 장은 이 과정을 순서대로 반복한다.
                upload.set('photo', photo.file);
                photo.uploadedUrl = (await api('/api/writing/photo', 'POST', upload)).photoUrl;
            }
            urls.push(photo.uploadedUrl);
        }
        // 업로드한 주소의 배열 순서가 대표 사진과 상세 썸네일 순서가 된다.
        body.photoUrls = urls;
        if (editingId) {
            await api('/api/writing/' + editingId, 'PATCH', body);
            location.assign(writingPath(editingId));
        } else {
            const {writingId} = await api('/api/writing', 'POST', body);
            location.assign(writingPath(writingId));
        }
    } catch (error) {
        status.textContent = error.message;
        status.classList.add('error-box');
        status.scrollIntoView({block:'center'});
    // 실패하더라도 폼을 다시 입력할 수 있게 처리 상태와 버튼을 복원한다.
    } finally {
        pending = false;
        form.removeAttribute('aria-busy');
        fields.disabled = false;
        submit.disabled = false;
        submit.textContent = editingId ? '수정하기' : '등록하기';
    }
});

initialize().catch(error => { status.textContent = error.message; status.classList.add('error-box'); });
