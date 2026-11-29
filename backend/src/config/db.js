// 앱에서 함께 사용할 SQLite 연결을 만들고 필요한 테이블과 기존 DB의 변경 사항을 준비한다.
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const { initializeDatabase } = require('../../db/init');
const { dataDir } = require('./paths');

const db = new DatabaseSync(path.join(dataDir, 'daen.sqlite'), { timeout: 5000 });
try {
    initializeDatabase(db);
} catch (error) {
    db.close();
    throw error;
}

module.exports = db;
