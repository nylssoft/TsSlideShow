import assert from "node:assert/strict";
import { test } from "node:test";
import { groupPicturesByMonth } from "../src/PictureTimeline.ts";

test("groups pictures by month, newest first, retaining their slideshow indices", () => {
    const pictures = [
        { date: "2025-02-20T12:00:00" },
        { date: "2026-03-15T12:00:00" },
        { date: "2025-02-01T12:00:00" },
        { date: "2026-01-01T12:00:00" },
    ];
    assert.deepEqual(groupPicturesByMonth(pictures), [
        { year: 2026, month: 2, indices: [1] },
        { year: 2026, month: 0, indices: [3] },
        { year: 2025, month: 1, indices: [0, 2] },
    ]);
});

test("places missing and invalid dates together at the bottom and handles an empty slideshow", () => {
    assert.deepEqual(groupPicturesByMonth([
        {}, { date: null }, { date: "" }, { date: "invalid" }, { date: "2026-03-15T12:00:00" },
    ]), [
        { year: 2026, month: 2, indices: [4] },
        { year: null, month: null, indices: [0, 1, 2, 3] },
    ]);
    assert.deepEqual(groupPicturesByMonth([]), []);
});
