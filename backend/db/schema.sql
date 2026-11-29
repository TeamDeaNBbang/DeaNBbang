-- 사용자 계정: 이메일, 아이디, 학번, 비밀번호 해시와 USER/ADMIN 권한을 저장한다.
CREATE TABLE IF NOT EXISTS users (
                                     -- 사용자 식별 번호. 값을 생략해 저장하면 SQLite가 정수 키를 배정한다.
                                     id INTEGER PRIMARY KEY,
                                     -- 로그인에 쓰는 이메일이며 비어 있거나 다른 계정과 중복될 수 없다.
                                     email TEXT NOT NULL UNIQUE,
                                     -- 화면에 표시하는 아이디이며 중복 가입을 허용하지 않는다.
                                     username TEXT NOT NULL UNIQUE,
                                     -- 학번은 앞의 0을 유지할 수 있도록 숫자가 아닌 TEXT로 저장한다.
                                     student_number TEXT NOT NULL UNIQUE,
                                     -- 원래 비밀번호가 아니라 솔트와 해시를 조합한 문자열을 저장한다.
                                     password_hash TEXT NOT NULL,
                                     -- 가입 기본값은 USER이며 허용하는 권한 값은 USER와 ADMIN 두 가지다.
                                     role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ADMIN'))
    );

-- 이메일 인증 기록: 코드 해시와 만료/확인 시각을 저장하고 가입 완료 시 사용한 기록을 지운다.
CREATE TABLE IF NOT EXISTS email_verifications (
    -- 같은 이메일의 인증 기록은 하나만 보관하므로 이메일 자체를 키로 사용한다.
    email TEXT PRIMARY KEY NOT NULL,
    -- 입력한 인증 코드와 비교할 해시이며 코드 원문은 저장하지 않는다.
    code_hash TEXT NOT NULL,
    -- 코드를 사용할 수 있는 마지막 시각을 밀리초로 저장한다.
    expires_at INTEGER NOT NULL,
    -- 코드를 확인한 시각. NULL이면 아직 인증을 완료하지 않은 상태다.
    verified_at INTEGER
);

-- 모집 글: 상품, 총금액, 목표 인원, 모집 상태, 수령 정보와 삭제 표시를 저장한다.
CREATE TABLE IF NOT EXISTS writings (
    id INTEGER PRIMARY KEY,
    -- 목록과 상세에 표시할 글 제목이다.
    title TEXT NOT NULL,
    -- 사용자가 입력한 상세 설명이다.
    content TEXT NOT NULL,
    -- 첫 번째 대표 사진 주소이며 이전 단일 사진 형식과도 호환된다.
    photo_url TEXT NOT NULL,
    -- 이 글을 작성한 users.id를 가리킨다.
    author_id INTEGER NOT NULL REFERENCES users(id),
    -- 원본 상품의 이름이다. 이전 형식의 글에는 값이 없을 수 있다.
    product_name TEXT,
    -- 원본 상품 보기 버튼으로 연결할 주소다.
    product_url TEXT,
    -- 참가자들이 나눌 상품의 총 구매 금액이다.
    total_price INTEGER,
    -- 작성자를 포함해 함께 구매할 목표 인원이다.
    target_participant_count INTEGER,
    -- 함께 구매한 상품을 받을 거래/수령 장소다.
    pickup_location TEXT,
    -- 날짜는 YYYY-MM-DD로 보관하며 표시용 예정일이고 자동 마감 기준은 아니다.
    deadline_date TEXT,
    -- 작성자 수동 마감 전에는 OPEN, 마감 후에는 CLOSED가 된다.
    recruitment_status TEXT NOT NULL DEFAULT 'OPEN' CHECK (recruitment_status IN ('OPEN', 'CLOSED')),
    -- 목록 최신순 정렬에 사용할 생성 시각이다.
    created_at INTEGER,
    -- NULL이면 공개 중이고 시각이 들어 있으면 논리 삭제한 글이다.
    deleted_at INTEGER,
    -- 삭제를 처리한 사용자의 계정 번호다.
    deleted_by INTEGER REFERENCES users(id),
    -- 관리자 삭제 시 작성자에게 안내할 사유를 남긴다.
    deletion_reason TEXT
);

-- 참가 기록: 어떤 사용자가 어떤 글에 참가했는지 연결하며 작성자도 참가자로 포함한다.
CREATE TABLE IF NOT EXISTS writing_participants (
    -- 참가한 글의 번호다.
    writing_id INTEGER NOT NULL REFERENCES writings(id),
    -- 참가한 사용자의 번호다.
    user_id INTEGER NOT NULL REFERENCES users(id),
    -- 참가한 시각을 저장한다.
    joined_at INTEGER NOT NULL,
    -- 같은 글/사용자 조합을 키로 삼아 중복 참가 기록을 허용하지 않는다.
    PRIMARY KEY (writing_id, user_id)
);

-- 글별 사진 목록: position 순서대로 최대 5장을 표시하고 첫 사진을 대표 사진으로 사용한다.
CREATE TABLE IF NOT EXISTS writing_photos (
    -- 사진이 속한 글의 번호다.
    writing_id INTEGER NOT NULL REFERENCES writings(id),
    -- 순서는 0부터 4까지이며 0번 사진이 대표 사진이다.
    position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 4),
    -- 브라우저가 불러올 사진 주소다.
    photo_url TEXT NOT NULL,
    -- 한 글의 같은 순서에는 사진 하나만 연결할 수 있다.
    PRIMARY KEY (writing_id, position)
);

-- 신고 기록: 글, 신고자, 사유와 신고 시각을 저장한다.
CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY,
    -- 신고 대상 글의 번호다.
    writing_id INTEGER NOT NULL REFERENCES writings(id),
    -- 신고한 사용자의 번호다.
    reporter_id INTEGER NOT NULL REFERENCES users(id),
    -- 앞뒤 공백을 뺀 사유가 1~1000자인지 DB에서도 검사한다.
    reason TEXT NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 1000),
    -- 최근 신고순 정렬과 관리자 안내에 사용할 신고 시각이다.
    created_at INTEGER NOT NULL,
    -- 같은 사용자가 같은 글을 여러 번 신고할 수 없도록 조합을 제한한다.
    UNIQUE (writing_id, reporter_id)
);

CREATE INDEX IF NOT EXISTS idx_reports_writing ON reports(writing_id);

-- 삭제 안내 메일 대기열: 수신자, 삭제 사유, 발송 시도 횟수와 재시도 시각을 저장한다.
CREATE TABLE IF NOT EXISTS deletion_notifications (
    id INTEGER PRIMARY KEY,
    -- 삭제한 글의 번호이며 같은 글에 안내 작업이 중복 생성되지 않게 한다.
    writing_id INTEGER NOT NULL UNIQUE REFERENCES writings(id),
    -- 안내 메일을 받을 작성자의 이메일이다.
    recipient TEXT NOT NULL,
    -- 삭제 당시 글 제목을 보관해 원본 글의 현재 상태와 관계없이 메일을 작성한다.
    title TEXT NOT NULL,
    -- 메일에 안내할 삭제 시각이다.
    deleted_at INTEGER NOT NULL,
    -- 메일 본문에 넣을 삭제 사유다.
    deletion_reason TEXT NOT NULL DEFAULT '관리자 검토 후 삭제되었습니다.',
    -- 발송을 시도한 횟수이며 최초 값은 0이다.
    attempts INTEGER NOT NULL DEFAULT 0,
    -- 이 시각 이후에만 발송 작업을 가져갈 수 있다. 예약과 재시도에 사용한다.
    next_attempt_at INTEGER NOT NULL DEFAULT 0,
    -- 발송을 완료하면 시각을 넣는다. NULL이면 완료 전이다.
    sent_at INTEGER
);
