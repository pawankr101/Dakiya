import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ApiResponse } from '../../../src/app/response';

describe('ApiResponse', () => {
	it('stores status and data payload', () => {
		const res = new ApiResponse(200, { id: 'u1' });
		assert.equal(res.status, 200);
		assert.deepEqual(res.data, { id: 'u1' });
		assert.equal(res.pagination, undefined);
		assert.equal(res.meta, undefined);
	});

	it('attaches optional pagination and meta', () => {
		const res = new ApiResponse(
			200,
			['item1'],
			{ pagination: { cursor: 'hlc-1', hasMore: true }, meta: { count: 1 } }
		);
		assert.deepEqual(res.pagination, { cursor: 'hlc-1', hasMore: true });
		assert.deepEqual(res.meta, { count: 1 });
	});
});
