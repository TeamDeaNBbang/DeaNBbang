// 공통 화면 구성: 서버에서 받은 글을 카드로 만들고 모집 상태, 참가 인원, 날짜를 표시한다.
import { won, writingPath } from './writing-api.js';

// 문자열을 HTML 코드로 해석하지 않고 요소의 글자로 넣는 공통 생성 함수다.
export function text(tag, value, className) {
    const node = document.createElement(tag);
    // null/undefined는 빈 글자로 바꾸며 문자열을 HTML 태그로 해석하지 않는다.
    node.textContent = value ?? '';
    if (className) node.className = className;
    return node;
}

// 남은 인원으로 모집 표시를 정한다. 정원 달성과 작성자의 모집 마감은 서로 다른 상태다.
export function recruitment(writing) {
    if (writing.recruitmentStatus === 'CLOSED') return { type: 'closed', label: '모집 마감' };
    if (!Number.isInteger(writing.targetCount) || writing.targetCount <= 0 || !Number.isInteger(writing.participantCount) || writing.participantCount < 0) {
        return { type: 'open', label: '모집 중' };
    }
    // 참가 인원이 목표를 넘어도 남은 자리가 음수로 표시되지 않게 최소값을 0으로 둔다.
    const remaining = Math.max(0, writing.targetCount - writing.participantCount);
    if (remaining === 0) return { type: 'full', label: '정원 달성' };
    return { type: remaining === 1 ? 'last' : 'open', label: remaining + '자리 남음' };
}

// 모집 상태를 공통 문구와 색상 클래스가 있는 작은 표시 요소로 만든다.
export function badge(writing) {
    const state = recruitment(writing);
    return text('span', state.label, 'state-badge ' + state.type);
}

// 목표가 있으면 현재/목표 인원을, 이전 글처럼 목표가 없으면 현재 인원만 표시한다.
export function participantLabel(writing) {
    return (writing.participantCount ?? 0) + (writing.targetCount ? ' / ' + writing.targetCount : '') + '명';
}

// 목록 응답만으로 카드의 제목, 설명, 목표 인원 기준 예상 금액과 참가 현황을 그린다.
export function renderCards(container, writings) {
    // 새 검색/필터 결과를 그릴 때 기존 카드를 먼저 비워 중복 표시를 막는다.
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
            // 화면 아래쪽의 상품 이미지는 필요할 때 불러와 초기 이미지 요청을 줄인다.
            image.loading = 'lazy';
            photo.append(image);
        } else photo.append(text('span', '등록된 사진이 없어요', 'no-photo'));
        photo.append(badge(writing));
        const summary = text('div', '', 'card-summary');
        summary.append(text('h3', writing.title));
        summary.append(text('p', writing.content || (writing.targetCount ? '목표 ' + writing.targetCount + '명이 함께 구매해요.' : '학교 친구들과 함께 구매해요.'), 'card-description'));
        const prices = text('div', '', 'card-prices');
        // 총금액과 목표 인원 기준 1인당 예상 금액을 같은 구조로 반복해서 만든다.
        for (const [label, value] of [['총액', writing.totalPrice], ['1인당 예상 금액', writing.expectedPricePerPerson]]) {
            const cell = text('div', '', 'price-cell');
            const numbers = document.createElement('div');
            numbers.append(text('span', label), text('strong', won(value)));
            cell.append(numbers);
            prices.append(cell);
        }
        const foot = text('div', '', 'card-foot');
        foot.append(text('span', '현재'), text('b', participantLabel(writing)));
        const track = text('div', '', 'progress-track');
        const progress = document.createElement('span');
        // 참가 비율을 퍼센트로 바꾸고 최대 100%로 제한해 진행 막대가 카드 밖으로 넘지 않게 한다.
        progress.style.width = writing.targetCount > 0 ? Math.min(100, 100 * writing.participantCount / writing.targetCount) + '%' : '0%';
        track.setAttribute('aria-hidden', 'true');
        track.append(progress);
        summary.append(prices, foot, track);
        link.append(photo, summary);
        card.append(link);
        container.append(card);
    }
}

// 서버의 밀리초 시각을 브라우저의 시간대를 기준으로 한국어 날짜/시간 형식으로 표시한다.
export function dateLabel(timestamp) {
    if (!timestamp) return '';
    return new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(timestamp));
}
