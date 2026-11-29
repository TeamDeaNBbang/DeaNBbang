// DB와 업로드 사진의 저장 위치를 정한다. 운영에서는 Railway 볼륨 경로를 사용한다.
const path = require('node:path');
const { mkdirSync } = require('node:fs');

const dataDir = path.resolve(process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, '../../data'));
mkdirSync(dataDir, { recursive: true });

module.exports = { dataDir };
