import { api, won, writingPath } from './writing-api.js';
import { allWritings, badge, dateLabel, icon, participantLabel, text } from './community-ui.js';

const get = id => document.getElementById(id);
let data;
let selected = 'written';
let filter = 'all';
let busy = false;
const status = get('mypage-status');

function render() {
    get('username').textContent = data.user.username;
    get('user-role').textContent = data.user.role === 'ADMIN' ? '대N 관리자' : '대N 공동구매 멤버';
    get('written-count').textContent = data.written.length + '개';
    get('joined-count').textContent = data.joined.length + '개';
    get('active-count').textContent = data.written.filter(post => post.recruitmentStatus !== 'CLOSED').length + '개';
    get('personal-list-title').textContent = selected === 'written' ? '내가 작성한 글' : '내가 참가한 글';
    const list = data[selected];
    for (const state of ['all', 'open', 'closed']) {
        const count = list.filter(post => state === 'all' || (post.recruitmentStatus === 'CLOSED') === (state === 'closed')).length;
        get('filter-count-' + state).textContent = '(' + count + ')';
    }
    const filtered = list.filter(post => filter === 'all' || (post.recruitmentStatus === 'CLOSED') === (filter === 'closed'))
        .sort((a, b) => get('personal-sort').value === 'price' ? (a.expectedPricePerPerson ?? Infinity) - (b.expectedPricePerPerson ?? Infinity) || b.id - a.id : (b.createdAt || b.id) - (a.createdAt || a.id));
    get('personal-list-count').textContent = '총 ' + filtered.length + '개의 글이 있어요.';
    get('personal-empty').hidden = filtered.length > 0;
    const container = get('personal-list');
    container.replaceChildren();
    for (const post of filtered) {
        const row = text('article', '', 'personal-row');
        const photoLink = document.createElement('a');
        photoLink.href = writingPath(post.id);
        photoLink.setAttribute('aria-label', post.title + ' 상세 보기');
        const photo = document.createElement('img');
        photo.src = post.photoUrl || '/image/basket-cutout.png';
        photo.alt = '';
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
            const created = text('span', '');
            created.append(icon('clock'), document.createTextNode(dateLabel(post.createdAt)));
            metadata.append(created);
        }
        const people = text('span', '');
        people.append(icon('users'), document.createTextNode('현재 ' + participantLabel(post)));
        const price = text('span', '');
        price.append(icon('wallet'), document.createTextNode('1인 예상 ' + won(post.expectedPricePerPerson)));
        metadata.append(people, price);
        info.append(title, text('p', post.content || '함께하는 학교 공동구매'), metadata);
        const actions = text('div', '', 'row-actions');
        const canEdit = selected === 'written' && post.recruitmentStatus !== 'CLOSED';
        const edit = text('a', '');
        edit.href = canEdit ? '/html/create.html?edit=' + post.id : writingPath(post.id);
        edit.append(icon(canEdit ? 'edit' : 'arrow'), document.createTextNode(canEdit ? '수정' : '상세 보기'));
        actions.append(edit);
        if (canEdit) {
            const remove = text('button', '', 'danger');
            remove.type = 'button';
            remove.append(icon('trash'), document.createTextNode('삭제'));
            remove.addEventListener('click', () => deletePost(post, remove));
            actions.append(remove);
        }
        row.append(photoLink, info, actions);
        container.append(row);
    }
}

async function load() {
    const response = await api('/api/other/mypage');
    const publicPosts = await allWritings();
    const metadata = new Map(publicPosts.map(post => [post.id, post]));
    const posts = new Map();
    await Promise.all([...response.written, ...response.joined].map(async post => {
        if (!posts.has(post.id)) posts.set(post.id, api('/api/writing/' + post.id).then(detail => ({ ...metadata.get(post.id), ...post, ...detail })).catch(error => {
            if (error.status === 404) return null;
            throw error;
        }));
        await posts.get(post.id);
    }));
    data = { user: response.user };
    for (const category of ['written', 'joined']) data[category] = (await Promise.all(response[category].map(post => posts.get(post.id)))).filter(Boolean);
    get('my-dashboard').hidden = false;
    render();
}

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
    if (error.status === 401) {
        const link = text('a', '로그인하기', 'primary');
        link.href = '/html/login.html';
        status.append(document.createTextNode(' '), link);
    }
}
