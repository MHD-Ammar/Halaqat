import {
  corsOrigins,
  DEFAULT_LOGIN_LIMIT,
  loginThrottleLimit,
  swaggerEnabled,
  trustProxySetting,
} from "../../src/common/utils/http-config";

describe("corsOrigins", () => {
  it("never allows localhost in production unless FRONTEND_URL names it", () => {
    expect(corsOrigins({ NODE_ENV: "production", FRONTEND_URL: "https://halaqat.app" })).toEqual(["https://halaqat.app"]);
    expect(corsOrigins({ NODE_ENV: "production" })).toEqual([]);
  });

  it("adds the local web app outside production, once", () => {
    expect(corsOrigins({ NODE_ENV: "development", FRONTEND_URL: "http://localhost:3000" })).toEqual(["http://localhost:3000"]);
    expect(corsOrigins({})).toEqual(["http://localhost:3000"]);
  });

  it("splits a comma list, trims it and drops trailing slashes and empty entries", () => {
    expect(corsOrigins({ NODE_ENV: "production", FRONTEND_URL: " https://a.app/ ,,https://b.app" })).toEqual([
      "https://a.app",
      "https://b.app",
    ]);
  });
});

describe("swaggerEnabled", () => {
  it("is on outside production", () => {
    expect(swaggerEnabled({ NODE_ENV: "development" })).toBe(true);
    expect(swaggerEnabled({ NODE_ENV: "test" })).toBe(true);
  });

  it("is off in production unless SWAGGER_ENABLED is exactly true", () => {
    expect(swaggerEnabled({ NODE_ENV: "production" })).toBe(false);
    expect(swaggerEnabled({ NODE_ENV: "production", SWAGGER_ENABLED: "1" })).toBe(false);
    expect(swaggerEnabled({ NODE_ENV: "production", SWAGGER_ENABLED: "true" })).toBe(true);
  });
});

describe("loginThrottleLimit", () => {
  it("uses a whole number of 1 or more", () => {
    expect(loginThrottleLimit({ LOGIN_THROTTLE_LIMIT: "30" })).toBe(30);
  });

  it("falls back to the default for anything else", () => {
    for (const v of [undefined, "", "0", "-5", "2.5", "abc", "99999999999999999999"]) {
      expect(loginThrottleLimit({ LOGIN_THROTTLE_LIMIT: v })).toBe(DEFAULT_LOGIN_LIMIT);
    }
  });
});

describe("trustProxySetting", () => {
  it("reads a hop count or true", () => {
    expect(trustProxySetting({ TRUST_PROXY: "1" })).toBe(1);
    expect(trustProxySetting({ TRUST_PROXY: "true" })).toBe(true);
  });

  it("trusts no proxy by default or for other values", () => {
    for (const v of [undefined, "", "0", "false", "yes", "loopback"]) {
      expect(trustProxySetting({ TRUST_PROXY: v })).toBeUndefined();
    }
  });
});
