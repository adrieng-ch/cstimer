// Serves the built csTimer and proxies /api and /stats to cube-db.
const ROOT = process.env.STATIC_DIR || 'dist/local';
const UPSTREAM = process.env.API_UPSTREAM || 'http://cube-db:8080';
const TIMEOUT = 90; // seconds. cube-db holds some requests for 25 s
const COMPRESSIBLE = /^(text\/(html|css|javascript|csv)|application\/(javascript|json|manifest\+json))\b/;
const HOP_BY_HOP = ['connection', 'keep-alive', 'proxy-connection', 'te', 'trailer', 'transfer-encoding', 'upgrade'];

const files = new Map();
for await (const name of new Bun.Glob('**/*').scan(ROOT)) {
	const file = Bun.file(`${ROOT}/${name}`);
	const body = await file.bytes();
	files.set('/' + name, {
		body,
		gzip: COMPRESSIBLE.test(file.type) && Bun.gzipSync(body),
		type: file.type,
		etag: `W/"${Bun.hash(body).toString(36)}"`,
	});
}
if (!files.has('/index.html')) {
	throw new Error(`no index.html in ${ROOT}, run the build first`);
}
files.set('/', files.get('/index.html'));

const acceptsGzip = req => /\bgzip\b/.test(req.headers.get('accept-encoding') || '');

function serveFile(req, file) {
	if (req.method != 'GET' && req.method != 'HEAD') {
		return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
	}
	// File names carry no version, so always revalidate
	const headers = { 'Cache-Control': 'no-cache', ETag: file.etag, Vary: 'Accept-Encoding' };
	if ((req.headers.get('if-none-match') || '').includes(file.etag)) {
		return new Response(null, { status: 304, headers });
	}
	headers['Content-Type'] = file.type;
	if (file.gzip && acceptsGzip(req)) {
		headers['Content-Encoding'] = 'gzip';
		return new Response(file.gzip, { headers });
	}
	return new Response(file.body, { headers });
}

async function proxy(req, url) {
	const reqHeaders = new Headers(req.headers);
	HOP_BY_HOP.forEach(name => reqHeaders.delete(name));
	reqHeaders.set('Accept-Encoding', 'identity'); // compressed below
	let res;
	try {
		res = await fetch(UPSTREAM + url.pathname + url.search, {
			method: req.method,
			headers: reqHeaders,
			body: req.body,
			redirect: 'manual',
			signal: AbortSignal.any([req.signal, AbortSignal.timeout(TIMEOUT * 1000)]),
		});
	} catch (err) {
		if (!req.signal.aborted) {
			console.error('cube-db request failed:', req.method, url.pathname, err.message);
		}
		return new Response('Bad Gateway', { status: 502 });
	}
	const headers = new Headers(res.headers);
	HOP_BY_HOP.forEach(name => headers.delete(name));
	let body = res.body;
	if (body && res.status == 200 && COMPRESSIBLE.test(headers.get('content-type') || '')) {
		headers.append('Vary', 'Accept-Encoding');
		if (acceptsGzip(req) && req.method == 'GET' && !headers.has('content-encoding')) {
			headers.delete('content-length');
			headers.set('Content-Encoding', 'gzip');
			const etag = headers.get('etag');
			etag && !etag.startsWith('W/') && headers.set('ETag', 'W/' + etag);
			body = body.pipeThrough(new CompressionStream('gzip'));
		}
	}
	return new Response(body, { status: res.status, headers });
}

const server = Bun.serve({
	port: process.env.PORT || 8080,
	idleTimeout: TIMEOUT,
	maxRequestBodySize: 64 << 20,
	fetch(req) {
		const url = new URL(req.url);
		if (/^\/(api|stats)(\/|$)/.test(url.pathname)) {
			return proxy(req, url);
		}
		// csTimer reports usage and errors to these two; nothing collects them
		if (/^\/(healthz|stat\.php|bug\.php)$/.test(url.pathname)) {
			return new Response(null, { status: 204 });
		}
		const file = files.get(url.pathname);
		return file ? serveFile(req, file) : new Response('Not Found', { status: 404 });
	},
});
console.log(`Serving ${ROOT} on port ${server.port}, cube-db at ${UPSTREAM}`);

// As PID 1 in a container, Bun would otherwise ignore these
for (const signal of ['SIGTERM', 'SIGINT']) {
	process.on(signal, () => process.exit(0));
}
