import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import Fastify from 'fastify';
import { AppPlugins } from '../../../src/app/plugins';
import { SystemRoutes } from '../../../src/app/system.routes';

describe('System module integration', () => {
	const app = Fastify();

	before(async () => {
		await app.register(AppPlugins);
		await app.register(SystemRoutes);
		await app.ready();
	});

	after(async () => {
		await app.close();
	});

	it('returns server epoch time from GET /time', async () => {
		const res = await app.inject({ method: 'GET', url: '/time' });
		assert.equal(res.statusCode, 200);

		const body = res.json();
		assert.equal(typeof body.data.time, 'number');
	});

	it('returns health status from GET /health', async () => {
		const res = await app.inject({ method: 'GET', url: '/health' });
		assert.equal(res.statusCode, 200);
	});
});
