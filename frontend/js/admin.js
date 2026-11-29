// 신고 관리 화면: 신고된 글을 검색하고 상세 신고 내용과 삭제 사유 입력 기능을 제공한다.
import { api, allPages, writingPath } from './writing-api.js';
import { dateLabel, text } from './community-ui.js';

const get = id => document.getElementById(id);
// 관리자 목록 한 화면에는 글 6개를 표시하며 서버 목록의 페이지 크기와는 다르다.
const pageSize = 6;
let reports = [];
let page = 0;
// 현재 상세 영역에서 보고 있는 글 번호다. 선택한 글이 없을 때는 null이다.
let selectedId = null;
let busy = false;
let pageCount = 0;
// 아직 조회하지 못했거나 조회가 실패한 상태를 실제 신고 0건인 상태와 구분한다.
let loaded = false;

// 서버 처리 중에는 검색/삭제/페이지 버튼을 잠그고 끝나면 조회 상태에 맞춰 다시 활성화한다.
function setBusy(value) {
    busy = value;
    for (const control of document.querySelectorAll('.admin-controls input,.admin-controls select,.admin-controls button,#delete-form button')) control.disabled = value || (!loaded && control.id !== 'refresh');
    get('reports-previous').disabled = value || !loaded || page === 0;
    get('reports-next').disabled = value || !loaded || page + 1 >= pageCount;
}

// 선택한 글의 내용과 신고 사유를 표시하고, 이전에 입력한 삭제 사유는 비운다.
function renderDetails(report) {
    selectedId = report?.writingId ?? null;
    get('report-detail').hidden = !report;
    for (const row of get('reports').children) row.classList.toggle('selected', Number(row.dataset.writingId) === selectedId);
    // 대상 글이 없으면 상세 패널을 숨기는 것까지만 처리하고 속성에 접근하지 않는다.
    if (!report) return;
    get('selected-report-meta').textContent = '게시글 #' + report.writingId + ' · 신고 ' + report.reportCount + '건';
    const container = get('reported-post');
    container.replaceChildren();
    const photo = document.createElement('img');
    photo.src = report.photoUrl || '/image/basket-cutout.png';
    photo.alt = '';
    const summary = document.createElement('div');
    summary.append(text('h3', report.title), text('p', '작성자 ' + report.authorName, 'profile-meta'), text('p', report.content, 'reported-content'));
    const link = text('a', '게시글 상세 보기', 'post-detail-link');
    link.href = writingPath(report.writingId);
    summary.append(link);
    container.append(photo, summary);
    get('opinion-count').textContent = '(총 ' + report.reportCount + '건)';
    get('report-opinions').replaceChildren();
    // 같은 글에 달린 여러 신고를 순회해 사유, 신고자와 신고 시각을 표시한다.
    for (const opinion of report.reports) {
        const item = text('li', opinion.reason);
        item.append(text('div', opinion.reporterName + ' · ' + dateLabel(opinion.createdAt), 'profile-meta'));
        get('report-opinions').append(item);
    }
    get('delete-reason').value = '';
    // 이전 입력 오류가 남아 새 글의 삭제 사유 입력을 막지 않도록 브라우저 검사 메시지를 비운다.
    get('delete-reason').setCustomValidity('');
}

function render() {
    if (!loaded) return;
    const query = get('report-search').value.trim().toLocaleLowerCase();
    const reason = get('report-reason-filter').value;
    // 글 제목/작성자 검색과 신고 사유 조건을 동시에 적용한 뒤 선택한 기준으로 정렬한다.
    const filtered = reports.filter(report => (report.title + ' ' + report.authorName).toLocaleLowerCase().includes(query)
        && (reason === 'all' || report.reports.some(opinion => opinion.reason === reason)))
        .sort((a, b) => get('report-sort').value === 'reports' ? b.reportCount - a.reportCount || b.latestReportAt - a.latestReportAt : b.latestReportAt - a.latestReportAt);
    const pages = Math.ceil(filtered.length / pageSize);
    pageCount = pages;
    page = Math.max(0, Math.min(page, pages - 1));
    const visible = filtered.slice(page * pageSize, (page + 1) * pageSize);
    // 신고된 글 수, 신고 총건수, 한 글의 최다 신고 수는 서로 다른 통계다.
    get('reported-post-count').textContent = reports.length + '개';
    get('total-report-count').textContent = reports.reduce((total, report) => total + report.reportCount, 0) + '건';
    get('max-report-count').textContent = Math.max(0, ...reports.map(report => report.reportCount)) + '건';
    get('report-count-description').textContent = filtered.length ? '총 ' + filtered.length + '개 중 ' + (page * pageSize + 1) + '–' + Math.min((page + 1) * pageSize, filtered.length) + '개 표시' : '표시할 게시글이 없어요';
    get('reports-page').textContent = pages ? (page + 1) + ' / ' + pages : '0';
    get('reports-previous').disabled = busy || page === 0;
    get('reports-next').disabled = busy || page + 1 >= pages;
    get('report-empty').hidden = filtered.length > 0;
    get('reports').closest('.table-panel').hidden = filtered.length === 0;
    get('reports').replaceChildren();
    for (const report of visible) {
        const row = document.createElement('tr');
        row.className = 'report-row';
        row.dataset.writingId = report.writingId;
        const title = text('td', report.title, 'title-cell');
        title.title = report.title;
        const reasonCell = text('td', report.reason, 'reason-cell');
        reasonCell.title = report.reason;
        const state = document.createElement('td');
        state.append(text('span', '검토 대기', 'state-badge pending-badge'));
        const actions = document.createElement('td');
        const view = text('button', '상세 보기', 'table-button');
        view.type = 'button';
        view.setAttribute('aria-label', report.title + ' 신고 상세 보기');
        actions.append(view);
        row.append(text('td', '#' + String(report.writingId).padStart(4, '0')), title, reasonCell, text('td', report.authorName), text('td', report.reportCount + '건'), text('td', dateLabel(report.latestReportAt)), state, actions);
        // 행을 누르면 서버 요청을 반복하지 않고 이미 받은 신고 정보로 상세 영역을 바꾼다.
        row.addEventListener('click', () => renderDetails(report));
        get('reports').append(row);
    }
    renderDetails(visible.find(report => report.writingId === selectedId) || visible[0]);
}

// 공통 목록 함수를 이용해 신고된 글을 모두 받은 뒤 필터와 상세 화면을 갱신한다.
async function loadReports() {
    setBusy(true);
    get('status').classList.remove('error-box');
    get('status').textContent = '신고 목록을 불러오고 있어요.';
    try {
        reports = await allPages('/api/admin/accuse');
        loaded = true;
        // 새로고침할 때도 기존 신고 사유 선택이 새 목록에 존재하면 선택 상태를 유지한다.
        const previousReason = get('report-reason-filter').value;
        const options = [new Option('전체 사유', 'all')];
        for (const reason of new Set(reports.flatMap(report => report.reports.map(opinion => opinion.reason)))) options.push(new Option(reason, reason));
        get('report-reason-filter').replaceChildren(...options);
        if (options.some(option => option.value === previousReason)) get('report-reason-filter').value = previousReason;
        get('status').textContent = '';
        render();
        return true;
    } catch (error) {
        // 조회가 실패하면 이전 목록과 통계를 비워 오래된 결과를 현재 결과처럼 보여 주지 않는다.
        loaded = false;
        reports = [];
        selectedId = null;
        get('reports').replaceChildren();
        get('reported-post-count').textContent = '—';
        get('total-report-count').textContent = '—';
        get('max-report-count').textContent = '—';
        get('status').textContent = error.status === 401 ? '로그인 후 이용해 주세요.' : error.status === 403 ? '관리자만 신고 내역을 확인할 수 있어요.' : error.message;
        get('status').classList.add('error-box');
        get('report-detail').hidden = true;
        get('reports').closest('.table-panel').hidden = true;
        get('report-empty').hidden = true;
        return false;
    } finally {
        setBusy(false);
    }
}

get('admin-search-form').addEventListener('submit', event => { event.preventDefault(); page = 0; render(); });
get('report-reason-filter').addEventListener('change', () => { page = 0; render(); });
get('report-sort').addEventListener('change', () => { page = 0; render(); });
get('refresh').addEventListener('click', () => { if (!busy) loadReports(); });
get('reports-previous').addEventListener('click', () => { page--; render(); });
get('reports-next').addEventListener('click', () => { page++; render(); });
get('delete-reason').addEventListener('input', () => get('delete-reason').setCustomValidity(''));
// 작성자에게 전달할 삭제 사유를 입력받아 관리자 삭제 API로 보낸다.
get('delete-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !selectedId) return;
    const reasonInput = get('delete-reason');
    const reason = reasonInput.value.trim();
    reasonInput.setCustomValidity(reason ? '' : '삭제 사유를 입력해 주세요.');
    // 공백만 입력한 사유를 걸러 브라우저 안내를 표시하고 삭제 확인을 받은 뒤 요청한다.
    if (!reasonInput.reportValidity() || !confirm('입력한 사유로 이 게시글을 삭제할까요?')) return;
    setBusy(true);
    try {
        await api('/api/admin/' + selectedId, 'DELETE', { reason });
        selectedId = null;
        if (await loadReports()) get('status').textContent = '게시글을 삭제했어요. 작성자에게 삭제 사유를 안내해요.';
    } catch (error) { get('status').textContent = error.message; }
    finally { setBusy(false); }
});
await loadReports();
