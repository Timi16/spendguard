import { describe, expect, it } from "vitest";

import { countdown, dateTimeUtc, dayUtc, delayText, looksLikeAddress, short, shortHash, timeUtc } from "./format";

describe("format", () => {
  it("shortens addresses and hashes", () => {
    expect(short("GAEV3CFBXMVNYTBQQ3HHX2LZ42WMDXF67SUOUXRAJXGSRFO4V6XSEI25")).toBe("GAEV…EI25");
    expect(shortHash("a71b5ddb08e2ca8a42d169d749cc709e43f62d6382237e14bd5eb793dcf47683")).toBe("a71b5d…7683");
  });

  it("shows times in UTC", () => {
    const t = Date.UTC(2026, 10, 28, 14, 5, 2) / 1000;
    expect(timeUtc(t)).toBe("14:05:02");
    expect(dateTimeUtc(t)).toBe("Sat 28 Nov, 14:05 UTC");
    expect(dayUtc(Math.floor(t / 86_400))).toBe("Sat 28 Nov 2026");
  });

  it("counts down without going negative", () => {
    expect(countdown(6 * 3600 + 12 * 60 + 5)).toBe("6h 12m");
    expect(countdown(200)).toBe("3m 20s");
    expect(countdown(45)).toBe("45s");
    expect(countdown(-10)).toBe("0s");
    expect(countdown(3 * 86_400 + 3600)).toBe("3d 1h");
  });

  it("writes delays in words", () => {
    expect(delayText(60)).toBe("1 minute");
    expect(delayText(3600)).toBe("1 hour");
    expect(delayText(86_400)).toBe("24 hours");
    expect(delayText(604_800)).toBe("7 days");
    expect(delayText(90)).toBe("90 seconds");
  });

  it("recognises Stellar addresses by shape", () => {
    expect(looksLikeAddress("GAEV3CFBXMVNYTBQQ3HHX2LZ42WMDXF67SUOUXRAJXGSRFO4V6XSEI25")).toBe(true);
    expect(looksLikeAddress("CCUMOQAKZN6ZKS2CRWEYORKANNK2FYJEPXGUMXTH35Y2N3G4WNZPWDNA")).toBe(true);
    expect(looksLikeAddress("SAEV3CFBXMVNYTBQQ3HHX2LZ42WMDXF67SUOUXRAJXGSRFO4V6XSEI25")).toBe(false);
    expect(looksLikeAddress("GAEV")).toBe(false);
  });
});
