import { api, won, writingPath } from './writing-api.js';

export function text(tag, value, className) {
    const node = document.createElement(tag);
    node.textContent = value ?? '';
    if (className) node.className = className;
    return node;
}

export function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(svg.namespaceURI, 'use');
    use.setAttribute('href', '/image/ui-icons.svg#' + name);
    svg.append(use);
    return svg;
}

export function recruitment(writing) {
    if (writing.recruitmentStatus === 'CLOSED') return { type: 'closed', label: '모집 마감' };
    if (!Number.isInteger(writing.targetCount) || writing.targetCount <= 0 || !Number.isInteger(writing.participantCount) || writing.participantCount < 0) {
        return { type: 'open', label: '모집 중' };
    }
    const remaining = Math.max(0, writing.targetCount - writing.participantCount);
    if (remaining === 0) return { type: 'full', label: '정원 달성' };
    return { type: remaining === 1 ? 'last' : 'open', label: remaining + '자리 남음' };
}

export function badge(writing) {
    const state = recruitment(writing);
    return text('span', state.label, 'state-badge ' + state.type);
}

export function participantLabel(writing) {
    return (writing.participantCount ?? 0) + (writing.targetCount ? ' / ' + writing.targetCount : '') + '명';
}

export async function allWritings() {
    const writings = [];
    let page = 0;
    let response;
    do {
        response = await api('/api/other/main?page=' + page + '&size=100');
        writings.push(...response.items);
        if (response.hasNext && !response.items.length) throw new Error('목록을 다시 불러와 주세요.');
        page++;
    } while (response.hasNext);
    return writings;
}

export function renderCards(container, writings) {
    container.replaceChildren();
    for (const writing of writings) {
        const card = text('article', '', 'post-card');
        const link = document.createElement('a');
        link.href = writingPath(writing.id);
        const photo = text('div', '', 'card-photo');
        if (writing.photoUrl) {
            const image = document.createElement('img');
            image.src = writing.photoUrl;
            image.alt = '';
            image.loading = 'lazy';
            photo.append(image);
        } else photo.append(text('span', '등록된 사진이 없어요', 'no-photo'));
        photo.append(badge(writing));
        const summary = text('div', '', 'card-summary');
        summary.append(text('h3', writing.title));
        summary.append(text('p', writing.content || (writing.targetCount ? '목표 ' + writing.targetCount + '명이 함께 구매해요.' : '학교 친구들과 함께 구매해요.'), 'card-description'));
        const prices = text('div', '', 'card-prices');
        for (const [symbol, label, value] of [['wallet', '총액', writing.totalPrice], ['user', '1인당 예상 금액', writing.expectedPricePerPerson]]) {
            const cell = text('div', '', 'price-cell');
            const numbers = document.createElement('div');
            numbers.append(text('span', label), text('strong', won(value)));
            cell.append(icon(symbol), numbers);
            prices.append(cell);
        }
        const foot = text('div', '', 'card-foot');
        foot.append(icon('users'), text('span', '현재'), text('b', participantLabel(writing)));
        const track = text('div', '', 'progress-track');
        const progress = document.createElement('span');
        progress.style.width = writing.targetCount > 0 ? Math.min(100, 100 * writing.participantCount / writing.targetCount) + '%' : '0%';
        track.setAttribute('aria-hidden', 'true');
        track.append(progress);
        summary.append(prices, foot, track);
        link.append(photo, summary);
        card.append(link);
        container.append(card);
    }
}

export function dateLabel(timestamp) {
    if (!timestamp) return '';
    return new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(timestamp));
}
