// 메인 화면: 목록 데이터를 받은 뒤 검색, 모집 상태 필터, 정렬과 화면 페이지 나누기를 처리한다.
import { allPages } from './writing-api.js';
import { recruitment, renderCards } from './community-ui.js';

// HTML의 id로 요소를 찾는 짧은 도우미다. 서버 요청이 아니라 현재 문서 안에서 요소를 찾는다.
const get = id => document.getElementById(id);
// 이 값은 한 화면에 표시할 카드 수다. 서버에서 한 번에 받는 목록 크기와는 별개다.
const pageSize = 9;
const search = get('header-search');
// 서버 목록 원본을 보관하고 page와 filter는 현재 사용자가 선택한 화면 상태를 보관한다.
let writings = [];
let page = 0;
let filter = 'all';
// 요청마다 번호를 붙여 나중에 시작한 요청보다 먼저 보낸 응답이 늦게 도착해도 화면을 덮지 못하게 한다.
let loadId = 0;
// 주소에 q 검색어가 있으면 검색창에 복원하므로 새로고침해도 같은 검색 조건을 유지한다.
search.value = new URLSearchParams(location.search).get('q') || '';

// 필터 조건과 검색어 조건을 모두 만족하는 글만 true로 반환한다.
function matches(writing) {
    const state = recruitment(writing).type;
    // OPEN 상태에는 정원을 달성한 글도 포함된다. 모집 마감은 작성자가 별도로 처리하는 상태다.
    const statusMatches = filter === 'all' || (filter === 'open' && writing.recruitmentStatus !== 'CLOSED') || state === filter;
    return statusMatches && writing.title.toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase());
}

// 이미 받은 목록을 검색/정렬한 뒤 현재 페이지에 해당하는 글만 표시한다. 여기서는 서버 요청을 하지 않는다.
function render() {
    // 원본 배열을 filter로 복사한 뒤 정렬한다. 예상 금액이 없으면 Infinity를 사용해 뒤로 보낸다.
    const filtered = writings.filter(matches).sort((a, b) => get('listing-sort').value === 'price'
        ? (a.expectedPricePerPerson ?? Infinity) - (b.expectedPricePerPerson ?? Infinity) || b.id - a.id
        : (b.createdAt || b.id) - (a.createdAt || a.id));
    const pages = Math.ceil(filtered.length / pageSize);
    // 검색 결과가 줄어도 현재 페이지 번호가 범위 밖으로 벗어나지 않게 보정한다.
    page = Math.max(0, Math.min(page, pages - 1));
    // 현재 페이지의 시작과 끝 인덱스만 잘라 카드 생성 함수에 넘긴다.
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

// 모집 상태를 바꾸면 첫 페이지로 돌아가고 눌린 버튼 표시도 갱신한다.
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
    // 페이지 전체를 다시 요청하지 않고 주소의 검색어만 바꾼다. 필터링은 이미 받은 목록으로 처리한다.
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
// 뒤로 가기로 저장된 화면이 복원되거나 다른 탭에서 돌아올 때 최신 목록을 다시 확인한다.
window.addEventListener('pageshow', event => { if (event.persisted) load(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') load(); });
await load();
