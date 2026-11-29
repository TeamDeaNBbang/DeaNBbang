-- 사용자 계정: 이메일, 아이디, 학번, 비밀번호 해시와 USER/ADMIN 권한을 저장한다.
CREATE TABLE IF NOT EXISTS users (
                                     id INTEGER PRIMARY KEY,
                                     email TEXT NOT NULL UNIQUE,
                                     username TEXT NOT NULL UNIQUE,
                                     student_number TEXT NOT NULL UNIQUE,
                                     password_hash TEXT NOT NULL,
                                     role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ADMIN'))
    );

-- 이메일 인증 기록: 코드 해시와 만료/확인 시각을 저장하고 가입 완료 시 사용한 기록을 지운다.
CREATE TABLE IF NOT EXISTS email_verifications (
    email TEXT PRIMARY KEY NOT NULL,
    code_hash TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    verified_at INTEGER
);

-- 모집 글: 상품, 총금액, 목표 인원, 모집 상태, 수령 정보와 삭제 표시를 저장한다.
CREATE TABLE IF NOT EXISTS writings (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    photo_url TEXT NOT NULL,
    author_id INTEGER NOT NULL REFERENCES users(id),
    product_name TEXT,
    product_url TEXT,
    total_price INTEGER,
    target_participant_count INTEGER,
    pickup_location TEXT,
    deadline_date TEXT,
    recruitment_status TEXT NOT NULL DEFAULT 'OPEN' CHECK (recruitment_status IN ('OPEN', 'CLOSED')),
    created_at INTEGER,
    deleted_at INTEGER,
    deleted_by INTEGER REFERENCES users(id),
    deletion_reason TEXT
);

-- 참가 기록: 어떤 사용자가 어떤 글에 참가했는지 연결하며 작성자도 참가자로 포함한다.
CREATE TABLE IF NOT EXISTS writing_participants (
    writing_id INTEGER NOT NULL REFERENCES writings(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    joined_at INTEGER NOT NULL,
    PRIMARY KEY (writing_id, user_id)
);

-- 글별 사진 목록: position 순서대로 최대 5장을 표시하고 첫 사진을 대표 사진으로 사용한다.
CREATE TABLE IF NOT EXISTS writing_photos (
    writing_id INTEGER NOT NULL REFERENCES writings(id),
    position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 4),
    photo_url TEXT NOT NULL,
    PRIMARY KEY (writing_id, position)
);

-- 신고 기록: 글, 신고자, 사유와 신고 시각을 저장한다.
CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY,
    writing_id INTEGER NOT NULL REFERENCES writings(id),
    reporter_id INTEGER NOT NULL REFERENCES users(id),
    reason TEXT NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 1000),
    created_at INTEGER NOT NULL,
    UNIQUE (writing_id, reporter_id)
);

CREATE INDEX IF NOT EXISTS idx_reports_writing ON reports(writing_id);

-- 삭제 안내 메일 대기열: 수신자, 삭제 사유, 발송 시도 횟수와 재시도 시각을 저장한다.
CREATE TABLE IF NOT EXISTS deletion_notifications (
    id INTEGER PRIMARY KEY,
    writing_id INTEGER NOT NULL UNIQUE REFERENCES writings(id),
    recipient TEXT NOT NULL,
    title TEXT NOT NULL,
    deleted_at INTEGER NOT NULL,
    deletion_reason TEXT NOT NULL DEFAULT '관리자 검토 후 삭제되었습니다.',
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at INTEGER NOT NULL DEFAULT 0,
    sent_at INTEGER
);
