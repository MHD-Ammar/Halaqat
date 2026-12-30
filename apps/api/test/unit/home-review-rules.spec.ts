import { HOME_REVIEW } from "@halaqat/types";

import { homeReviewPagesProblem } from "../../src/commitment/home-review-rules";

describe("homeReviewPagesProblem", () => {
  it("takes one to twenty different pages of the mushaf", () => {
    expect(homeReviewPagesProblem([585, 588])).toBeNull();
    expect(homeReviewPagesProblem(Array.from({ length: HOME_REVIEW.maxPages }, (_, i) => i + 1))).toBeNull();
  });

  it("refuses no pages, too many, a page outside the mushaf and the same page twice", () => {
    expect(homeReviewPagesProblem([])).toMatch(/at least one/);
    expect(homeReviewPagesProblem(Array.from({ length: HOME_REVIEW.maxPages + 1 }, (_, i) => i + 1))).toMatch(
      /too many/,
    );
    expect(homeReviewPagesProblem([0])).toMatch(/1 to 604/);
    expect(homeReviewPagesProblem([605])).toMatch(/1 to 604/);
    expect(homeReviewPagesProblem([2.5])).toMatch(/1 to 604/);
    expect(homeReviewPagesProblem([7, 7])).toMatch(/once/);
  });
});
