import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Guards } from '../../src/guards';

describe('Guards', () => {
	it('distinguishes defined, undefined, and null values', () => {
		assert.equal(Guards.isDefined(0), true);
		assert.equal(Guards.isDefined(undefined), false);
		assert.equal(Guards.isUndefined(undefined), true);
		assert.equal(Guards.isNull(null), true);
		assert.equal(Guards.isUndefinedOrNull(undefined), true);
		assert.equal(Guards.isUndefinedOrNull(null), true);
		assert.equal(Guards.isUndefinedOrNull(''), false);
		assert.equal(Guards.isDefinedAndNotNull(false), true);
		assert.equal(Guards.isDefinedAndNotNull(null), false);
	});

	it('validates primitive types and excludes NaN from numbers', () => {
		assert.equal(Guards.isString('dakiya'), true);
		assert.equal(Guards.isNumber(42), true);
		assert.equal(Guards.isNumber(Number.NaN), false);
		assert.equal(Guards.isBoolean(true), true);
		assert.equal(Guards.isFunction(() => {}), true);
		assert.equal(Guards.isDate(new Date()), true);
	});

	it('validates arrays and HTTP status codes', () => {
		assert.equal(Guards.isArray([1, 2]), true);
		assert.equal(Guards.isNotEmptyArray([1]), true);
		assert.equal(Guards.isNotEmptyArray([]), false);
		assert.equal(Guards.isArrayOf('string', ['a', 'b']), true);
		assert.equal(Guards.isArrayOf('string', ['a', 1]), false);
		assert.equal(Guards.isHttpCode(200), true);
		assert.equal(Guards.isHttpCode(599), true);
		assert.equal(Guards.isHttpCode(99), false);
		assert.equal(Guards.isHttpCode(600), false);
	});
});
