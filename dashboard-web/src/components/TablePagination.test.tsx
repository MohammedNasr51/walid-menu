import { describe, expect, it } from "vitest";
import { buildPaginationTokens } from "./TablePagination";

describe("buildPaginationTokens", () => {
  it("shows every page number when totalPages is 7 or fewer", () => {
    expect(buildPaginationTokens(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(buildPaginationTokens(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("adds trailing ellipsis near the start for 8+ pages", () => {
    expect(buildPaginationTokens(1, 8)).toEqual([1, 2, 3, 4, "ellipsis-end", 8]);
    expect(buildPaginationTokens(2, 8)).toEqual([1, 2, 3, 4, "ellipsis-end", 8]);
  });

  it("adds both ellipses in the middle", () => {
    expect(buildPaginationTokens(5, 10)).toEqual([1, "ellipsis-start", 4, 5, 6, "ellipsis-end", 10]);
  });

  it("adds leading ellipsis near the end", () => {
    expect(buildPaginationTokens(8, 8)).toEqual([1, "ellipsis-start", 5, 6, 7, 8]);
    expect(buildPaginationTokens(7, 8)).toEqual([1, "ellipsis-start", 5, 6, 7, 8]);
  });
});
