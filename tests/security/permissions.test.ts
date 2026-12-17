import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canReviewSupport } from "../../src/lib/permissions";

describe("support reviewer permissions", () => {
  it("allows reviewer, moderator, and admin roles", () => {
    assert.equal(canReviewSupport("reviewer"), true);
    assert.equal(canReviewSupport("moderator"), true);
    assert.equal(canReviewSupport("admin"), true);
    assert.equal(canReviewSupport("Reviewer"), true);
  });

  it("denies students, faculty, leads, and empty roles", () => {
    assert.equal(canReviewSupport("student"), false);
    assert.equal(canReviewSupport("faculty"), false);
    assert.equal(canReviewSupport("lead"), false);
    assert.equal(canReviewSupport("project_owner"), false);
    assert.equal(canReviewSupport("maintainer"), false);
    assert.equal(canReviewSupport(""), false);
  });
});
