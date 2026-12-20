import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { readSlideshowState, savePictureFit, saveShuffle } from "../src/SlideShowStorage.ts";
import { getLanguage } from "../src/LanguagePreference.ts";

class Storage {
    values = new Map();
    getItem(key) { return this.values.get(key) ?? null; }
    setItem(key, value) { this.values.set(key, String(value)); }
}

beforeEach(() => {
    globalThis.localStorage = new Storage();
});

test("defaults to full-picture, chronological view and restores saved settings", () => {
    assert.deepEqual(readSlideshowState(), { showFullPicture: true, shuffle: false });
    savePictureFit(true);
    saveShuffle(true);
    assert.deepEqual(readSlideshowState(), { showFullPicture: true, shuffle: true });
    savePictureFit(false);
    saveShuffle(false);
    assert.deepEqual(readSlideshowState(), { showFullPicture: false, shuffle: false });
});

test("restores the full-picture default after clearing local storage", () => {
    savePictureFit(false);
    saveShuffle(true);
    globalThis.localStorage.values.clear();
    assert.deepEqual(readSlideshowState(), { showFullPicture: true, shuffle: false });
});

test("reports inaccessible storage without preventing the slideshow from starting", () => {
    globalThis.localStorage = {
        getItem() { throw new Error("storage unavailable"); },
        setItem() { throw new Error("storage unavailable"); },
    };
    const errors = [];
    const originalError = console.error;
    console.error = (...args) => errors.push(args);
    try {
        assert.deepEqual(readSlideshowState(), { showFullPicture: true, shuffle: false });
        savePictureFit(true);
        saveShuffle(false);
        assert.equal(errors.length, 4);
    } finally {
        console.error = originalError;
    }
});

test("prefers the portal language and falls back to saved or browser language", () => {
    const localStorage = new Storage();
    const sessionStorage = new Storage();
    globalThis.window = { localStorage, sessionStorage };
    localStorage.setItem("locale", "de-DE");
    sessionStorage.setItem("portal-display-locale", "en");
    assert.equal(getLanguage(), "en");
    localStorage.setItem("locale", "en");
    sessionStorage.setItem("portal-display-locale", "de");
    assert.equal(getLanguage(), "de");
    sessionStorage.values.clear();
    assert.equal(getLanguage(), "en");
    localStorage.values.clear();
    assert.equal(getLanguage(), navigator.language.toLowerCase().startsWith("de") ? "de" : "en");
    delete globalThis.window;
});

test("uses saved language when portal session storage is inaccessible", t => {
    const localStorage = new Storage();
    localStorage.setItem("locale", "de");
    globalThis.window = { localStorage, sessionStorage: { getItem() { throw new Error("storage unavailable"); } } };
    const error = t.mock.method(console, "error", () => {});
    assert.equal(getLanguage(), "de");
    assert.equal(error.mock.callCount(), 1);
    delete globalThis.window;
});
