import { DataSource } from "typeorm";

import { assertUtcConnection, UtcConnectionError, UtcDataSource } from "../../src/common/utils/utc-connection";
import { typeOrmConfig } from "../../src/config/database.config";

const answering = (rows: unknown[]) => ({ query: jest.fn().mockResolvedValue(rows) });

describe("assertUtcConnection", () => {
  it("lets a connection at UTC's time all year through", async () => {
    await expect(assertUtcConnection(answering([{ zone: "Etc/Universal", utc: true }]))).resolves.toBeUndefined();
  });

  it("refuses another zone, naming it", async () => {
    await expect(assertUtcConnection(answering([{ zone: "Asia/Damascus", utc: false }]))).rejects.toThrow(
      new UtcConnectionError(
        'The database connection runs in "Asia/Damascus", not UTC: pass UTC_CONNECTION through, or set the database\'s zone to UTC',
      ),
    );
  });

  it("fails as a lost connection (to be retried) when Postgres answers nothing", async () => {
    await expect(assertUtcConnection(answering([]))).rejects.toThrow(
      new Error("Couldn't read the database connection's time zone (the check got no answer)"),
    );
  });
});

describe("UtcDataSource", () => {
  afterEach(() => jest.restoreAllMocks());

  const source = () => new UtcDataSource({ type: "postgres" });

  it("connects when the zone is UTC", async () => {
    jest.spyOn(DataSource.prototype, "initialize").mockImplementation(function (this: DataSource) {
      return Promise.resolve(this);
    });
    const ds = source();
    jest.spyOn(ds, "query").mockResolvedValue([{ zone: "UTC", utc: true }]);
    const destroy = jest.spyOn(ds, "destroy").mockResolvedValue();
    await expect(ds.initialize()).resolves.toBe(ds);
    expect(destroy).not.toHaveBeenCalled();
  });

  it("closes and gives the refusal as the reason, even when closing fails", async () => {
    jest.spyOn(DataSource.prototype, "initialize").mockImplementation(function (this: DataSource) {
      return Promise.resolve(this);
    });
    const ds = source();
    jest.spyOn(ds, "query").mockResolvedValue([{ zone: "Asia/Damascus", utc: false }]);
    const destroy = jest.spyOn(ds, "destroy").mockRejectedValue(new Error("socket closed"));
    await expect(ds.initialize()).rejects.toBeInstanceOf(UtcConnectionError);
    expect(destroy).toHaveBeenCalled();
  });
});

describe("the app's database settings", () => {
  it("retry a lost connection, never a connection in the wrong zone", () => {
    const config = { get: () => undefined, getOrThrow: () => "x" };
    const options = (typeOrmConfig.useFactory as (c: unknown) => { toRetry: (e: Error) => boolean })(config);
    expect(options.toRetry(new UtcConnectionError("zone"))).toBe(false);
    expect(options.toRetry(new Error("connection refused"))).toBe(true);
  });
});
