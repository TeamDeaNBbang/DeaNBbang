// 사진 서비스: 실제 파일 형식과 크기를 확인하고 저장한 뒤 화면에서 사용할 사진 주소를 반환한다.
const { randomUUID } = require('node:crypto');
const { mkdir, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { dataDir } = require('../config/paths');

const writingPhotoDir = path.join(dataDir, 'writing-photos');
const maxPhotoBytes = 5 * 1024 * 1024;
const pngHeader = Buffer.from('89504e470d0a1a0a', 'hex');
const jpegHeader = Buffer.from('ffd8ff', 'hex');

// 파일 이름이 아니라 실제 파일 앞부분의 바이트로 PNG, JPEG, WebP 형식을 구분한다.
function fileExtension(bytes) {
    if (bytes.subarray(0, 8).equals(pngHeader)) return 'png';
    if (bytes.subarray(0, 3).equals(jpegHeader)) return 'jpg';
    if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' &&
        bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
    return undefined;
}

async function saveWritingPhoto(photo) {
    if (!(photo instanceof File) || photo.size === 0) {
        return { code: 'VALIDATION_ERROR', fieldErrors: { photo: '사진 파일을 올려 주세요.' } };
    }
    if (photo.size > maxPhotoBytes) {
        return { code: 'PHOTO_TOO_LARGE' };
    }

    // 브라우저가 보낸 File을 바이트로 읽어 실제 파일 형식을 확인한다.
    const bytes = Buffer.from(await photo.arrayBuffer());
    const extension = fileExtension(bytes);
    if (!extension) {
        return { code: 'VALIDATION_ERROR', fieldErrors: { photo: 'PNG, JPEG 또는 WebP 사진을 올려 주세요.' } };
    }

    // 같은 이름의 사진이 덮어써지지 않도록 임의의 고유 파일명을 만든다.
    const filename = randomUUID() + '.' + extension;
    await mkdir(writingPhotoDir, { recursive: true });
    // 같은 이름의 파일이 있다면 덮어쓰지 않고 실패하도록 wx 옵션을 사용한다.
    await writeFile(path.join(writingPhotoDir, filename), bytes, { flag: 'wx' });
    // 컴퓨터 내부 파일 경로 대신 브라우저가 요청할 수 있는 URL을 글에 저장한다.
    return { photoUrl: '/api/writing/photo/' + filename };
}

module.exports = { saveWritingPhoto, writingPhotoDir };
