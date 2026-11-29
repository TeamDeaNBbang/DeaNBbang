// 앱에서 함께 사용할 SQLite 연결을 만들고 필요한 테이블과 기존 DB의 변경 사항을 준비한다.
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const { initializeDatabase } = require('../../db/init');
const { dataDir } = require('./paths');

// 앱의 사용자와 게시글을 저장할 DB 파일을 연다. 잠긴 경우에는 최대 5초 기다린다.
const db = new DatabaseSync(path.join(dataDir, 'daen.sqlite'), { timeout: 5000 });
try {
    // 처음 실행한 DB에는 테이블을 만들고, 이미 존재하는 DB에는 필요한 변경만 적용한다.
    initializeDatabase(db);
} catch (error) {
    // 초기화가 실패한 연결은 닫고 오류를 다시 전달해 불완전한 DB로 서버가 실행되지 않게 한다.
    db.close();
    throw error;
}

module.exports = db;
