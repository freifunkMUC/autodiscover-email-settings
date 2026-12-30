"use strict";

const { once } = require("node:events");
const http = require("node:http");
const test = require("node:test");
const assert = require("node:assert/strict");
const createApp = require("../index.js");
const loadSettings = require("../settings.js");
const { request } = require("./helpers.js");

const ACTIVESYNC = {
	MOBILESYNC_URL: "https://sync.example.org/Microsoft-Server-ActiveSync",
	MOBILESYNC_AUTODISCOVER_JSON: "true"
};

async function autodiscoverJson(env, query) {
	const res = await request(env, `/autodiscover/autodiscover.json/v1.0/alice@example.org?${query}`);
	return { status: res.status, body: JSON.parse(res.body) };
}

test("autodiscover.json points AutodiscoverV1 at the XML endpoint on this host", async () => {
	const res = await autodiscoverJson({}, "Protocol=AutodiscoverV1");

	assert.equal(res.status, 200);
	assert.equal(res.body.Protocol, "AutodiscoverV1");
	assert.match(res.body.Url, /^https:\/\/[^/]+\/autodiscover\/autodiscover\.xml$/);
});

test("autodiscover.json withholds ActiveSync unless MOBILESYNC_AUTODISCOVER_JSON is set", async () => {
	const res = await autodiscoverJson({ MOBILESYNC_URL: ACTIVESYNC.MOBILESYNC_URL }, "Protocol=ActiveSync");

	assert.equal(res.status, 400);
	assert.equal(res.body.ErrorCode, "InvalidProtocol");
});

test("autodiscover.json returns the ActiveSync URL once enabled", async () => {
	const res = await autodiscoverJson(ACTIVESYNC, "Protocol=ActiveSync");

	assert.equal(res.status, 200);
	assert.deepEqual(res.body, { Protocol: "ActiveSync", Url: ACTIVESYNC.MOBILESYNC_URL });
});

// fetch() does not let a caller set the Host header, http.request() does.
async function protocolUrlStatus(host) {
	const server = createApp(loadSettings({})).listen(0, "127.0.0.1");
	await once(server, "listening");
	try {
		const req = http.get({
			host: "127.0.0.1",
			port: server.address().port,
			path: "/autodiscover/autodiscover.json?Protocol=AutodiscoverV1",
			headers: { Host: host }
		});
		const [res] = await once(req, "response");
		res.resume();
		return res.statusCode;
	} finally {
		server.close();
	}
}

test("the Host header only becomes part of the URL if it is a plain host", async () => {
	for (const host of ["autodiscover.example.com", "autodiscover.example.com:8443", "[::1]:8000"]) {
		assert.equal(await protocolUrlStatus(host), 200, host);
	}
	for (const host of ["evil.test/x.example.com", "evil.test\\.example.com", "evil.test?a.example.com", "evil.test#a.example.com"]) {
		assert.equal(await protocolUrlStatus(host), 400, host);
	}
});
