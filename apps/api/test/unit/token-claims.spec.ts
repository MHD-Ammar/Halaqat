import { tokenClaims } from "../../../web/src/lib/token-claims";

const token = (claims: unknown) => `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;

describe("tokenClaims", () => {
  it("reads who and which role a sign-in token is for", () => {
    expect(tokenClaims(token({ sub: "u1", role: "TEACHER", exp: 1 }))).toEqual({ sub: "u1", role: "TEACHER" });
  });

  it("gives nothing for a token it can't read", () => {
    expect(tokenClaims(undefined)).toBeNull();
    expect(tokenClaims("not-a-token")).toBeNull();
    expect(tokenClaims(token(null))).toBeNull();
    expect(tokenClaims("h.%%%.s")).toBeNull();
  });
});
