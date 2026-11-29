const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes, scryptSync } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { initializeDatabase } = require('../db/init');
const { findWritingById, updateWritingFields } = require('../src/repositories/writing.repository');

test('multiple photos and pickup details preserve legacy posts, ownership and atomic updates', async t => {
    const db = new DatabaseSync(':memory:');
    initializeDatabase(db);
    const password = 'preview-test-password';
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(password, Buffer.from(salt, 'hex'), 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });
    const insert = db.prepare('INSERT INTO users(id,email,username,student_number,password_hash) VALUES(?,?,?,?,?)');
    for (const id of [1, 2]) insert.run(id, `details${id}@example.test`, `details${id}`, `details${id}`, `scrypt$${salt}$${hash.toString('hex')}`);
    require.cache[require.resolve('../src/config/db')] = { exports: db };
    const app = require('../src/app');
    const server = app.listen(0, '127.0.0.1');
    t.after(async () => { await new Promise(resolve => server.close(resolve)); db.close(); });
    await new Promise(resolve => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api`;
    async function request(method, route, body, cookie) {
        const response = await fetch(base + route, {
            method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
            body: body === undefined ? undefined : JSON.stringify(body)
        });
        return { status: response.status, body: response.status === 204 ? null : await response.json(), headers: response.headers };
    }
    async function login(id) {
        const result = await request('POST', '/auth/login', { email: `details${id}@example.test`, password });
        assert.equal(result.status, 200);
        return result.headers.get('set-cookie').split(';')[0];
    }
    const owner = await login(1);
    const other = await login(2);
    const photos = [1, 2, 3, 4, 5].map(id => `/images/details-${id}.png`);
    const valid = {
        title: 'Shared snacks', content: 'Meet at the school entrance.', productName: 'Snacks',
        productUrl: 'https://example.test/snacks', totalPrice: 10001, targetCount: 4,
        photoUrls: photos, pickupLocation: 'School entrance', deadlineDate: '2099-12-31'
    };
    const created = await request('POST', '/writing', valid, owner);
    assert.equal(created.status, 201);
    const endpoint = '/writing/' + created.body.writingId;
    const detail = (await request('GET', endpoint)).body;
    assert.deepEqual(detail.photoUrls, photos);
    assert.equal(detail.photoUrl, photos[0]);
    assert.equal(detail.pickupLocation, valid.pickupLocation);
    assert.equal(detail.deadlineDate, valid.deadlineDate);
    assert.equal(detail.expectedPricePerPerson, 2501);
    assert.equal(detail.participantCount, 1);

    for (const [field, value] of [
        ['photoUrls', []], ['photoUrls', [...photos, '/sixth.png']], ['photoUrls', [photos[0], photos[0]]],
        ['photoUrls', ['javascript:alert(1)']], ['pickupLocation', ' '], ['pickupLocation', 'x'.repeat(201)],
        ['deadlineDate', '2099-02-30'], ['deadlineDate', '2020-01-01'], ['deadlineDate', '2099-12-31T12:00:00Z']
    ]) {
        const invalid = await request('POST', '/writing', { ...valid, [field]: value }, owner);
        assert.equal(invalid.status, 400, field + ': ' + String(value));
        assert.ok(invalid.body.fieldErrors[field]);
    }
    assert.equal((await request('POST', '/writing', { ...valid, photoUrl: '/different.png' }, owner)).status, 400);
    assert.equal((await request('PATCH', endpoint, { photoUrls: [photos[4]], pickupLocation: 'Another place' }, other)).status, 403);
    assert.deepEqual((await request('GET', endpoint)).body.photoUrls, photos);

    const reordered = [photos[4], photos[1]];
    const edited = await request('PATCH', endpoint, { photoUrls: reordered, pickupLocation: 'Library entrance', deadlineDate: '2099-12-30' }, owner);
    assert.equal(edited.status, 200);
    assert.deepEqual(edited.body.photoUrls, reordered);
    assert.equal(edited.body.photoUrl, photos[4]);
    assert.equal(edited.body.pickupLocation, 'Library entrance');
    assert.equal((await request('GET', '/other/main')).body.items[0].photoUrl, photos[4]);
    initializeDatabase(db);
    assert.deepEqual(findWritingById(db, detail.id).photoUrls, reordered);

    db.exec(`CREATE TRIGGER reject_second_photo BEFORE INSERT ON writing_photos
        WHEN NEW.position = 1 BEGIN SELECT RAISE(ABORT, 'photo persistence failed'); END;`);
    assert.throws(() => updateWritingFields(db, {
        writingId: detail.id, author_id: 1, title: 'Must roll back', photoUrls: [photos[0], photos[2]], pickupLocation: 'Must roll back'
    }), /photo persistence failed/);
    const preserved = findWritingById(db, detail.id);
    assert.equal(preserved.title, valid.title);
    assert.equal(preserved.pickupLocation, 'Library entrance');
    assert.equal(preserved.photoUrl, photos[4]);
    assert.deepEqual(preserved.photoUrls, reordered);
    db.exec('DROP TRIGGER reject_second_photo');

    assert.equal((await request('POST', '/writing/close', { writingId: detail.id }, owner)).status, 204);
    const closed = (await request('GET', endpoint)).body;
    for (const body of [{ title: 'Changed after close' }, { photoUrls: [photos[0]] }, { pickupLocation: 'Changed after close' }, {}]) {
        const blocked = await request('PATCH', endpoint, body, owner);
        assert.equal(blocked.status, 409);
        assert.equal(blocked.body.code, 'WRITING_LOCKED');
    }
    assert.equal((await request('DELETE', endpoint, undefined, owner)).body.code, 'WRITING_LOCKED');
    assert.equal(updateWritingFields(db, { writingId: detail.id, author_id: 1, title: 'Repository bypass' }), undefined);
    assert.deepEqual((await request('GET', endpoint)).body, closed);

    const legacy = await request('POST', '/writing', { ...valid, photoUrls: undefined, photoUrl: '/legacy.png', pickupLocation: undefined, deadlineDate: undefined }, owner);
    assert.equal(legacy.status, 201);
    const legacyEndpoint = '/writing/' + legacy.body.writingId;
    assert.deepEqual((await request('GET', legacyEndpoint)).body.photoUrls, ['/legacy.png']);
    const replacement = await request('PATCH', legacyEndpoint, { photoUrl: '/legacy-new.png' }, owner);
    assert.equal(replacement.status, 200);
    assert.deepEqual(replacement.body.photoUrls, ['/legacy-new.png']);
    assert.equal(replacement.body.pickupLocation, null);
    assert.equal(replacement.body.deadlineDate, null);
});
