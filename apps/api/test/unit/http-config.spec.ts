import {
  corsOrigins,
  defaultGatewayFromRoutes,
  directSetupContradicted,
  isLocalNetworkAddress,
  DEFAULT_LOGIN_LIMIT,
  listenHost,
  loginThrottleLimit,
  loginTracker,
  proxyMisconfigured,
  proxySetupDeclared,
  proxyTrustIsSafe,
  signedInTracker,
  swaggerEnabled,
  trustProxySetting,
  trustsDockerGateway,
  trustThroughGateway,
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
  it("reads a hop count", () => {
    expect(trustProxySetting({ TRUST_PROXY: "1" })).toBe(1);
    expect(trustProxySetting({ TRUST_PROXY: " 2 " })).toBe(2);
  });

  it("trusts no proxy by default or for other values, true included", () => {
    for (const v of [undefined, "", "0", "11", "true", "false", "yes", "loopback"]) {
      expect(trustProxySetting({ TRUST_PROXY: v })).toBeUndefined();
    }
  });
});

describe("loginTracker", () => {
  it("keys by address and the account tried, ignoring case and spaces", () => {
    expect(loginTracker("1.2.3.4", { email: " Admin@Halaqat.test " })).toBe("1.2.3.4|admin@halaqat.test");
    expect(loginTracker("1.2.3.4", { username: "Ali7" })).toBe("1.2.3.4|Ali7");
  });

  it("gives students on one network separate counts", () => {
    expect(loginTracker("10.0.0.1", { username: "a" })).not.toBe(loginTracker("10.0.0.1", { username: "b" }));
  });

  it("copes with a missing or odd body and caps the length", () => {
    expect(loginTracker(undefined, undefined)).toBe("|");
    expect(loginTracker("1.2.3.4", { email: 42 })).toBe("1.2.3.4|");
    expect(loginTracker("1.2.3.4", { email: "x".repeat(500) })).toHaveLength("1.2.3.4|".length + 200);
  });
});

describe("signedInTracker", () => {
  it("keys by the signed-in account", () => {
    expect(signedInTracker({ id: "u1" })).toBe("user:u1");
    expect(signedInTracker(undefined)).toBe("user:");
  });
});

describe("proxyTrustIsSafe", () => {
  it("trusts the proxy in production only when the API can't be reached directly", () => {
    expect(proxyTrustIsSafe({ NODE_ENV: "production", LISTEN_HOST: "127.0.0.1" })).toBe(true);
    expect(proxyTrustIsSafe({ NODE_ENV: "production", DOCKER_PUBLISHED_HOST: "127.0.0.1" })).toBe(true);
    expect(proxyTrustIsSafe({ NODE_ENV: "production", DOCKER_PUBLISHED_HOST: "0.0.0.0" })).toBe(false);
    expect(proxyTrustIsSafe({ NODE_ENV: "production", API_BIND: "127.0.0.1" })).toBe(false);
    expect(proxyTrustIsSafe({ NODE_ENV: "production" })).toBe(false);
    expect(proxyTrustIsSafe({ NODE_ENV: "development" })).toBe(true);
  });
});

describe("listenHost", () => {
  it("listens on LISTEN_HOST when set, otherwise everywhere", () => {
    expect(listenHost({ LISTEN_HOST: " 127.0.0.1 " })).toBe("127.0.0.1");
    expect(listenHost({})).toBeUndefined();
  });
});

describe("isLocalNetworkAddress", () => {
  it("counts loopback and private networks as a local proxy", () => {
    for (const ip of [
      "127.0.0.1", "::1", "::ffff:172.18.0.1", "10.0.0.5", "192.168.1.2", "172.31.255.1",
      "fd12:3456::1", "100.101.2.3", "169.254.1.1", "fe80::1",
    ]) {
      expect(isLocalNetworkAddress(ip)).toBe(true);
    }
  });
  it("counts public addresses as a user reaching the API directly", () => {
    for (const ip of ["8.8.8.8", "172.32.0.1", "::ffff:5.6.7.8", "2001:db8::1", "100.128.0.1", undefined]) {
      expect(isLocalNetworkAddress(ip)).toBe(false);
    }
  });
});

describe("proxyTrustIsSafe with names", () => {
  it("needs a loopback IP, not the name localhost", () => {
    expect(proxyTrustIsSafe({ NODE_ENV: "production", LISTEN_HOST: "localhost" })).toBe(false);
    expect(proxyTrustIsSafe({ NODE_ENV: "production", LISTEN_HOST: "::1" })).toBe(true);
    expect(proxyTrustIsSafe({ NODE_ENV: "production", DOCKER_PUBLISHED_HOST: "::1" })).toBe(true);
    expect(proxyTrustIsSafe({ NODE_ENV: "production", DOCKER_PUBLISHED_HOST: "[::1]" })).toBe(true);
  });
});

describe("proxyMisconfigured", () => {
  it("the proxy must send X-Forwarded-For", () => {
    expect(proxyMisconfigured({ "x-forwarded-for": "1.2.3.4", "x-real-ip": "1.2.3.4" })).toBe(false);
    expect(proxyMisconfigured({ "x-real-ip": "1.2.3.4" })).toBe(true);
    expect(proxyMisconfigured({ forwarded: "for=1.2.3.4" })).toBe(true);
    expect(proxyMisconfigured({ origin: "https://app.example" })).toBe(true);
    expect(proxyMisconfigured({ origin: "https://app.example", "x-forwarded-for": "1.2.3.4" })).toBe(false);
    expect(proxyMisconfigured({})).toBe(false);
  });
});

describe("loginTracker for students", () => {
  it("keeps the username's letter case, as student login does", () => {
    expect(loginTracker("1.1.1.1", { username: " Ali " })).toBe("1.1.1.1|Ali");
    expect(loginTracker("1.1.1.1", { username: "Ali" })).not.toBe(loginTracker("1.1.1.1", { username: "ali" }));
  });
});

describe("proxySetupDeclared", () => {
  it("needs TRUST_PROXY as hops or 0", () => {
    expect(proxySetupDeclared({ TRUST_PROXY: "1" })).toBe(true);
    expect(proxySetupDeclared({ TRUST_PROXY: "0" })).toBe(true);
    expect(proxySetupDeclared({ TRUST_PROXY: "true" })).toBe(false);
    expect(proxySetupDeclared({})).toBe(false);
  });
});

describe("defaultGatewayFromRoutes", () => {
  it("reads the default gateway from /proc/net/route", () => {
    const table = "Iface\tDestination\tGateway\neth0\t000200C0\t00000000\neth0\t00000000\t010012AC\n";
    expect(defaultGatewayFromRoutes(table)).toBe("172.18.0.1");
    expect(defaultGatewayFromRoutes("")).toBeUndefined();
  });
});

describe("trustThroughGateway", () => {
  it("trusts the nearest hop only when it is the gateway", () => {
    const trust = trustThroughGateway(1, "172.18.0.1");
    expect(trust("172.18.0.1", 0)).toBe(true);
    expect(trust("::ffff:172.18.0.1", 0)).toBe(true);
    expect(trust("172.18.0.5", 0)).toBe(false);
    expect(trust("10.0.0.1", 1)).toBe(false);
    expect(trustThroughGateway(2, "172.18.0.1")("10.0.0.1", 1)).toBe(true);
  });
});

describe("trustsDockerGateway", () => {
  it("checks the gateway in production unless the API listens on loopback itself", () => {
    expect(trustsDockerGateway({ NODE_ENV: "production", DOCKER_PUBLISHED_HOST: "127.0.0.1" })).toBe(true);
    expect(trustsDockerGateway({ NODE_ENV: "production", LISTEN_HOST: "127.0.0.1" })).toBe(false);
    expect(trustsDockerGateway({ NODE_ENV: "development" })).toBe(false);
  });
});

describe("directSetupContradicted", () => {
  it("TRUST_PROXY=0 can't go with a port only a local proxy reaches", () => {
    expect(directSetupContradicted({ TRUST_PROXY: "0", DOCKER_PUBLISHED_HOST: "127.0.0.1" })).toBe(true);
    expect(directSetupContradicted({ TRUST_PROXY: "0", LISTEN_HOST: "::1" })).toBe(true);
    expect(directSetupContradicted({ TRUST_PROXY: "0", DOCKER_PUBLISHED_HOST: "0.0.0.0" })).toBe(false);
    expect(directSetupContradicted({ TRUST_PROXY: "1", DOCKER_PUBLISHED_HOST: "127.0.0.1" })).toBe(false);
  });
});
