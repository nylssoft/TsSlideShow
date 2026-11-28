import assert from "node:assert/strict";
import { test } from "node:test";
import { pictureUrl } from "../src/PictureFormat.ts";

test("chooses the format that best matches the viewport", () => {
    assert.equal(pictureUrl("wide", "standard", 1024, 768), "standard");
    assert.equal(pictureUrl("wide", "standard", 1080, 1920), "standard");
    assert.equal(pictureUrl("wide", "standard", 1920, 1080), "wide");
    assert.equal(pictureUrl("wide", "standard", 1600, 1000), "wide");
    assert.equal(pictureUrl("wide", "standard", 1500, 1000), "standard");
});

test("uses the default picture when the 4:3 format is unavailable", () => {
    for (const url43 of [undefined, null, ""]) {
        assert.equal(pictureUrl("wide", url43, 1024, 768), "wide");
    }
});
