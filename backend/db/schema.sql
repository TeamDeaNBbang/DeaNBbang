CREATE TABLE IF NOT EXISTS users (
                                     id INTEGER PRIMARY KEY,
                                     email TEXT NOT NULL UNIQUE,
                                     username TEXT NOT NULL UNIQUE,
                                     student_number TEXT NOT NULL UNIQUE,
                                     password_hash TEXT NOT NULL,
                                     role TEXT NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ADMIN'))
    );

CREATE TABLE IF NOT EXISTS email_verifications (
    email TEXT PRIMARY KEY NOT NULL,
    code_hash TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    verified_at INTEGER
);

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

CREATE TABLE IF NOT EXISTS writing_participants (
    writing_id INTEGER NOT NULL REFERENCES writings(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    joined_at INTEGER NOT NULL,
    PRIMARY KEY (writing_id, user_id)
);

CREATE TABLE IF NOT EXISTS writing_photos (
    writing_id INTEGER NOT NULL REFERENCES writings(id),
    position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 4),
    photo_url TEXT NOT NULL,
    PRIMARY KEY (writing_id, position)
);

CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY,
    writing_id INTEGER NOT NULL REFERENCES writings(id),
    reporter_id INTEGER NOT NULL REFERENCES users(id),
    reason TEXT NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 1000),
    created_at INTEGER NOT NULL,
    UNIQUE (writing_id, reporter_id)
);

CREATE INDEX IF NOT EXISTS idx_reports_writing ON reports(writing_id);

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
