import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { getAuthenticationToken } from "../src/Security.ts";

class Storage {
    values = new Map();
    getItem(key) { return this.values.get(key) ?? null; }
    setItem(key, value) { this.values.set(key, String(value)); }
}

beforeEach(() => {
    globalThis.sessionStorage = new Storage();
    globalThis.localStorage = new Storage();
    globalThis.fetch = () => { throw new Error("Unexpected authentication request"); };
});

test("uses a fully authenticated session without requesting a new token", async () => {
    sessionStorage.setItem("pwdman-state", JSON.stringify({ token: "session", requiresPass2: false }));
    assert.equal(await getAuthenticationToken(), "session");
});

test("does not use a pending PIN or second-factor session", async () => {
    localStorage.setItem("pwdman-lltoken", "long-lived");
    for (const state of [{ token: "partial", requiresPass2: true }, { token: "partial", requiresPin: true }]) {
        sessionStorage.setItem("pwdman-state", JSON.stringify(state));
        assert.equal(await getAuthenticationToken(), undefined);
    }
    sessionStorage.setItem("pwdman-state", JSON.stringify({ token: "partial" }));
    sessionStorage.setItem("pin-required", "true");
    assert.equal(await getAuthenticationToken(), undefined);
});

test("treats a long-lived token requiring PIN or second factor as anonymous without saving partial tokens", async () => {
    localStorage.setItem("pwdman-lltoken", "original");
    for (const requirement of ["requiresPin", "requiresPass2"]) {
        globalThis.fetch = async () => Response.json({
            [requirement]: true, token: "partial", longLivedToken: "replacement",
        });
        assert.equal(await getAuthenticationToken(), undefined);
        assert.equal(sessionStorage.getItem("pwdman-state"), null);
        assert.equal(localStorage.getItem("pwdman-lltoken"), "original");
    }
});

test("saves a fully authenticated long-lived token response", async () => {
    localStorage.setItem("pwdman-lltoken", "original");
    localStorage.setItem("clientinfo", JSON.stringify({ uuid: "client" }));
    globalThis.fetch = async (url, options) => {
        assert.equal(url, "/api/pwdman/auth/lltoken");
        assert.deepEqual(options.headers, { token: "original", uuid: "client" });
        return Response.json({ token: "session", longLivedToken: "replacement", requiresPin: false, requiresPass2: false });
    };
    assert.equal(await getAuthenticationToken(), "session");
    assert.deepEqual(JSON.parse(sessionStorage.getItem("pwdman-state")), { token: "session", requiresPass2: false });
    assert.equal(localStorage.getItem("pwdman-lltoken"), "replacement");
});

test("reports failed token renewal without deleting the existing token", async () => {
    localStorage.setItem("pwdman-lltoken", "original");
    globalThis.fetch = async () => new Response(null, { status: 503 });
    await assert.rejects(getAuthenticationToken(), /HTTP 503/);
    assert.equal(localStorage.getItem("pwdman-lltoken"), "original");
});
