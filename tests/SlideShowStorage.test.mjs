import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { readSlideshowState, saveLastPicture, savePictureFit, saveShuffle } from "../src/SlideShowStorage.ts";

class Storage {
    values = new Map();
    getItem(key) { return this.values.get(key) ?? null; }
    setItem(key, value) { this.values.set(key, String(value)); }
}

beforeEach(() => {
    globalThis.localStorage = new Storage();
});

test("defaults to cropped, chronological view and restores saved settings and the last picture", () => {
    assert.deepEqual(readSlideshowState(), { showFullPicture: false, lastPicture: null, shuffle: false });
    savePictureFit(true);
    saveLastPicture("/images/first.jpg");
    saveShuffle(true);
    assert.deepEqual(readSlideshowState(), { showFullPicture: true, lastPicture: "/images/first.jpg", shuffle: true });
    savePictureFit(false);
    saveLastPicture("/images/second.jpg");
    saveShuffle(false);
    assert.deepEqual(readSlideshowState(), { showFullPicture: false, lastPicture: "/images/second.jpg", shuffle: false });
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
        assert.deepEqual(readSlideshowState(), { showFullPicture: false, lastPicture: null, shuffle: false });
        savePictureFit(true);
        saveLastPicture("/images/first.jpg");
        saveShuffle(false);
        assert.equal(errors.length, 6);
    } finally {
        console.error = originalError;
    }
});
