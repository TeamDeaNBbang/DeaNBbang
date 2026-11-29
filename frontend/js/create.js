import { api, viewer, writingPath } from './writing-api.js';
import { icon, text } from './community-ui.js';
import { authPath } from './auth-navigation.js';

const get = id => document.getElementById(id);
const form = get('create-form');
const fields = get('writing-fields');
const submit = get('submit-writing');
const image = get('product-image');
const status = get('form-message');
const editingId = new URLSearchParams(location.search).get('edit');
const today = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
let photos = [];
let selectedPhoto = 0;
let original;
let pending = false;
get('deadline-date').min = today;

function renderPhotos() {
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
            if (photo.file) URL.revokeObjectURL(photo.url);
            photos.splice(index, 1);
            get('image-error').textContent = '';
            renderPhotos();
        });
        tile.append(show, remove);
        list.append(tile);
    });
    for (let index = photos.length; index < 5; index++) {
        const slot = text('span', '', 'empty-image-slot');
        slot.setAttribute('aria-hidden', 'true');
        slot.append(icon('image'));
        list.append(slot);
    }
}

function selectFiles(files) {
    if (pending || fields.disabled || !files.length) return;
    get('image-error').textContent = '';
    if (photos.length + files.length > 5) { get('image-error').textContent = '사진은 최대 5장까지 선택할 수 있어요.'; return; }
    if (files.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024)) {
        get('image-error').textContent = '사진당 5MB 이하의 JPG, PNG, WebP 파일을 선택해 주세요.';
        return;
    }
    photos.push(...files.map(file => ({ file, url: URL.createObjectURL(file) })));
    selectedPhoto = photos.length - files.length;
    renderPhotos();
}

get('select-images').addEventListener('click', () => image.click());
image.addEventListener('change', () => { selectFiles([...image.files]); image.value = ''; });
get('upload-zone').addEventListener('dragover', event => { event.preventDefault(); if (!fields.disabled) get('upload-zone').classList.add('drag-over'); });
get('upload-zone').addEventListener('dragleave', () => get('upload-zone').classList.remove('drag-over'));
get('upload-zone').addEventListener('drop', event => { event.preventDefault(); get('upload-zone').classList.remove('drag-over'); selectFiles([...event.dataTransfer.files]); });

function updateEstimate() {
    const total = get('total-price').valueAsNumber;
    const count = get('target-count').valueAsNumber;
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

async function initialize() {
    renderPhotos();
    const user = await viewer();
    if (!user) { location.replace(authPath('login', location.pathname + location.search)); return; }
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
        for (const name of ['productName', 'productUrl', 'totalPrice', 'targetCount']) form.elements[name].disabled = true;
        get('edit-purchase-note').hidden = false;
        if (original.deadlineDate && original.deadlineDate < today) get('deadline-date').min = original.deadlineDate;
        photos = (original.photoUrls || (original.photoUrl ? [original.photoUrl] : [])).map(url => ({url, uploadedUrl: url}));
        renderPhotos();
    }
    updateEstimate();
    for (const name of ['title', 'content']) get(name + '-count').textContent = get(name).value.length;
    fields.disabled = false;
    submit.disabled = false;
}

form.addEventListener('submit', async event => {
    event.preventDefault();
    if (pending || submit.disabled) return;
    if (!photos.length) {
        get('image-error').textContent = '상품 사진을 한 장 이상 선택해 주세요.';
        get('select-images').focus();
        return;
    }
    const values = new FormData(form);
    const body = {title: values.get('title').trim(), content: values.get('content').trim()};
    for (const name of ['pickupLocation', 'deadlineDate']) {
        const value = values.get(name).trim();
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
            if (!photo.uploadedUrl) {
                const upload = new FormData();
                upload.set('photo', photo.file);
                photo.uploadedUrl = (await api('/api/writing/photo', 'POST', upload)).photoUrl;
            }
            urls.push(photo.uploadedUrl);
        }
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
    } finally {
        pending = false;
        form.removeAttribute('aria-busy');
        fields.disabled = false;
        submit.disabled = false;
        submit.textContent = editingId ? '수정하기' : '등록하기';
    }
});

initialize().catch(error => { status.textContent = error.message; status.classList.add('error-box'); });
