import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Exception } from '../../src/errors';

describe('Exception', () => {
	it('defaults code to INTERNAL_ERROR for plain messages', () => {
		const err = new Exception('Something went wrong');
		assert.equal(err.name, 'Exception');
		assert.equal(err.message, 'Something went wrong');
		assert.equal(err.code, 'INTERNAL_ERROR');
	});

	it('preserves custom code and cause chaining', () => {
		const cause = new Error('DB connection failed');
		const err = new Exception('Query failed', { code: 'DB_ERROR', cause });
		const json = err.toJson();

		assert.equal(err.code, 'DB_ERROR');
		assert.equal(err.cause, cause);
		assert.equal(json.code, 'DB_ERROR');
		assert.equal(json.message, 'Query failed');
		assert.equal(json.cause?.message, 'DB connection failed');
	});

	it('wraps an existing Error via Exception.from()', () => {
		const original = new Error('Timeout');
		const wrapped = Exception.from(original, { code: 'TIMEOUT' });

		assert.ok(wrapped instanceof Exception);
		assert.equal(wrapped.message, 'Timeout');
		assert.equal(wrapped.code, 'TIMEOUT');
	});
});
