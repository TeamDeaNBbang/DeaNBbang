// 운영용 세션 저장소: 세션을 SQLite 파일에 저장해 서버 재시작 후에도 읽을 수 있게 한다.
const session = require('express-session');
const { DatabaseSync } = require('node:sqlite');

class SqliteSessionStore extends session.Store {
    // 세션 저장소를 만들 때 파일을 열고 만료 시각으로 조회할 수 있는 인덱스도 준비한다.
    constructor(filename) {
        super();
        this.db = new DatabaseSync(filename, { timeout: 5000 });
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS sessions (
                sid TEXT PRIMARY KEY,
                data TEXT NOT NULL,
                expires_at INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
        `);
        this.cleanup = setInterval(() => {
            try {
                this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
            } catch {
                console.error('만료 세션 정리에 실패했습니다.');
            }
        }, 60000);
        this.cleanup.unref();
    }

    // 세션 쿠키에 정해진 만료 시각을 사용하고, 없다면 현재부터 8시간 뒤로 계산한다.
    expiresAt(data) {
        const expires = data.cookie?.expires && new Date(data.cookie.expires).getTime();
        return Number.isFinite(expires) ? expires : Date.now() + 8 * 60 * 60 * 1000;
    }

    // sid는 브라우저가 보낸 세션 ID다. 저장된 JSON을 읽되 만료된 세션은 삭제하고 없다고 응답한다.
    get(sid, callback) {
        try {
            const row = this.db.prepare('SELECT data, expires_at FROM sessions WHERE sid = ?').get(sid);
            if (!row) return callback(null, null);
            if (row.expires_at <= Date.now()) {
                this.db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
                return callback(null, null);
            }
            return callback(null, JSON.parse(row.data));
        } catch (error) {
            return callback(error);
        }
    }

    // 세션 객체를 JSON 문자열로 저장한다. 같은 sid가 있으면 INSERT 대신 기존 값을 갱신한다.
    set(sid, data, callback = () => {}) {
        try {
            this.db.prepare(`
                INSERT INTO sessions (sid, data, expires_at) VALUES (?, ?, ?)
                ON CONFLICT(sid) DO UPDATE SET data = excluded.data, expires_at = excluded.expires_at
            `).run(sid, JSON.stringify(data), this.expiresAt(data));
            callback(null);
        } catch (error) {
            callback(error);
        }
    }

    // 세션 내용 전체를 다시 쓰지 않고 만료 시각만 갱신하는 저장소 메서드다.
    touch(sid, data, callback = () => {}) {
        try {
            this.db.prepare('UPDATE sessions SET expires_at = ? WHERE sid = ?').run(this.expiresAt(data), sid);
            callback(null);
        } catch (error) {
            callback(error);
        }
    }

    // 로그아웃 등으로 세션을 폐기할 때 DB에서 해당 sid를 삭제한다.
    destroy(sid, callback = () => {}) {
        try {
            this.db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
            callback(null);
        } catch (error) {
            callback(error);
        }
    }

    // 테스트나 종료 과정에서 정리 타이머와 DB 연결을 함께 해제한다.
    close() {
        clearInterval(this.cleanup);
        this.db.close();
    }
}

module.exports = SqliteSessionStore;
