// 메인 화면: 목록 데이터를 받은 뒤 검색, 모집 상태 필터, 정렬과 화면 페이지 나누기를 처리한다.
import { allPages } from './writing-api.js';
import { recruitment, renderCards } from './community-ui.js';

const get = id => document.getElementById(id);
const pageSize = 9;
const search = get('header-search');
let writings = [];
let page = 0;
let filter = 'all';
let loadId = 0;
search.value = new URLSearchParams(location.search).get('q') || '';

function matches(writing) {
    const state = recruitment(writing).type;
    const statusMatches = filter === 'all' || (filter === 'open' && writing.recruitmentStatus !== 'CLOSED') || state === filter;
    return statusMatches && writing.title.toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase());
}

// 이미 받은 목록을 검색/정렬한 뒤 현재 페이지에 해당하는 글만 표시한다. 여기서는 서버 요청을 하지 않는다.
function render() {
    const filtered = writings.filter(matches).sort((a, b) => get('listing-sort').value === 'price'
        ? (a.expectedPricePerPerson ?? Infinity) - (b.expectedPricePerPerson ?? Infinity) || b.id - a.id
        : (b.createdAt || b.id) - (a.createdAt || a.id));
    const pages = Math.ceil(filtered.length / pageSize);
    page = Math.max(0, Math.min(page, pages - 1));
    const visible = filtered.slice(page * pageSize, (page + 1) * pageSize);
    renderCards(get('post-grid'), visible);
    get('listing-status').textContent = search.value.trim() ? '“' + search.value.trim() + '” 검색 결과 ' + filtered.length + '개' : '함께 구매할 수 있는 글 ' + filtered.length + '개';
    get('listing-empty').hidden = filtered.length > 0;
    get('empty-title').textContent = writings.length ? '조건에 맞는 공동구매가 없어요' : '첫 공동구매를 시작해 보세요';
    get('empty-description').textContent = writings.length ? '다른 검색어나 모집 상태로 찾아보세요.' : '함께 사고 싶은 물건이 있나요? 친구들을 모아 보세요.';
    get('listing-paging').hidden = pages < 2;
    get('previous-page').disabled = page === 0;
    get('next-page').disabled = page + 1 >= pages;
    get('page-number').textContent = (page + 1) + ' / ' + pages;
}

for (const button of document.querySelectorAll('[data-filter]')) button.addEventListener('click', () => {
    filter = button.dataset.filter;
    page = 0;
    for (const tab of document.querySelectorAll('[data-filter]')) tab.setAttribute('aria-pressed', String(tab === button));
    render();
});
get('listing-sort').addEventListener('change', () => { page = 0; render(); });
get('previous-page').addEventListener('click', () => { page--; render(); });
get('next-page').addEventListener('click', () => { page++; render(); });
search.form.addEventListener('submit', event => {
    event.preventDefault();
    const url = new URL(location.href);
    if (search.value.trim()) url.searchParams.set('q', search.value.trim());
    else url.searchParams.delete('q');
    history.replaceState(null, '', url);
    page = 0;
    render();
});
search.addEventListener('search', () => { page = 0; render(); });
// 목록을 새로 받는다. 여러 요청이 겹치면 가장 최근 요청의 결과만 화면에 반영한다.
async function load() {
    const requestId = ++loadId;
    try {
        const latest = await allPages('/api/other/main');
        if (requestId !== loadId) return;
        writings = latest;
        get('listing-status').classList.remove('error-box');
        render();
    } catch (error) {
        if (requestId !== loadId) return;
        get('listing-status').textContent = error.message;
        get('listing-status').classList.add('error-box');
    }
}
window.addEventListener('pageshow', event => { if (event.persisted) load(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') load(); });
await load();
