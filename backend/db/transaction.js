// 트랜잭션: 여러 DB 작업을 한 묶음으로 실행해 모두 성공하면 확정하고, 하나라도 실패하면 되돌린다.
function runInTransaction(db, work) {
    // 쓰기 잠금을 먼저 확보해 확인과 저장 사이에 다른 쓰기가 끼어드는 것을 제한한다.
    db.exec('BEGIN IMMEDIATE');
    try {
        const result = work();
        // work가 예외 없이 끝나면 이 묶음의 변경을 DB에 확정한다.
        db.exec('COMMIT');
        return result;
    } catch (error) {
        // 중간에 실패했다면 앞의 변경도 취소한 뒤 원래 오류를 호출한 곳으로 다시 전달한다.
        db.exec('ROLLBACK');
        throw error;
    }
}

module.exports = { runInTransaction };
