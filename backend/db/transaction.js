// 트랜잭션: 여러 DB 작업을 한 묶음으로 실행해 모두 성공하면 확정하고, 하나라도 실패하면 되돌린다.
function runInTransaction(db, work) {
    db.exec('BEGIN IMMEDIATE');
    try {
        const result = work();
        db.exec('COMMIT');
        return result;
    } catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
}

module.exports = { runInTransaction };
