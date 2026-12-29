import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createPasswordHash, extractBearerToken, verifyPassword } from '../../../src/services/auth';

describe('Auth service (pure helpers)', () => {
	it('extracts token from valid Bearer header and ignores malformed headers', () => {
		assert.equal(extractBearerToken('Bearer abc.def.ghi'), 'abc.def.ghi');
		assert.equal(extractBearerToken('Basic abc123'), undefined);
		assert.equal(extractBearerToken(undefined), undefined);
	});

	it('hashes and verifies passwords with unique random salts', async () => {
		const hash1 = await createPasswordHash('S3cur3!Pass');
		const hash2 = await createPasswordHash('S3cur3!Pass');

		assert.notEqual(hash1, hash2);
		assert.equal(await verifyPassword('S3cur3!Pass', hash1), true);
		assert.equal(await verifyPassword('WrongPass', hash1), false);
		assert.equal(await verifyPassword('S3cur3!Pass', undefined), false);
	});
});
