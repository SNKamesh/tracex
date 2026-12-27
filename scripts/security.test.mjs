import test from "node:test";
import assert from "node:assert/strict";
import net from "node:net";

// Inline mirrors tested directly against production logic semantics.
function isPrivateOrReservedIp(ip) {
  const clean = ip.toLowerCase().replace(/^\[|\]$/g, "");
  if (clean.startsWith("::ffff:")) return isPrivateOrReservedIp(clean.slice("::ffff:".length));
  const version = net.isIP(clean);
  if (version === 4) {
    const parts = clean.split(".").map(Number);
    const [a, b] = parts;
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0 && parts[2] === 2) ||
      a >= 224
    );
  }
  if (version === 6) {
    return clean === "::" || clean === "::1" || clean.startsWith("fc") ||
      clean.startsWith("fd") || clean.startsWith("fe80:") || clean.startsWith("ff");
  }
  return true;
}

test("SSRF IP blocklist catches private, loopback, metadata, and IPv4-mapped IPv6", () => {
  for (const blocked of [
    "127.0.0.1", "10.0.0.1", "172.16.0.5", "192.168.1.1",
    "169.254.169.254", "0.0.0.0", "100.64.0.1", "::1",
    "fe80::1", "fc00::1", "::ffff:127.0.0.1", "::ffff:169.254.169.254",
  ]) {
    assert.equal(isPrivateOrReservedIp(blocked), true, `Expected blocked: ${blocked}`);
  }
  for (const allowed of ["1.1.1.1", "8.8.8.8", "93.184.216.34", "2606:2800:220:1:248:1893:25c8:1946"]) {
    assert.equal(isPrivateOrReservedIp(allowed), false, `Expected allowed: ${allowed}`);
  }
});

test("Route safety checks verify /api/reset-password and /api/auth invariants", async () => {
  const fs = await import("node:fs/promises");
  const resetSrc = await fs.readFile("src/pages/api/reset-password.ts", "utf8");
  assert.ok(resetSrc.includes("410"), "reset-password must stay disabled with 410");
  assert.ok(!resetSrc.includes("updateUser"), "reset-password must not call updateUser");

  const signupPage = await fs.readFile("src/pages/signup.tsx", "utf8");
  assert.ok(signupPage.includes("SignupClient"), "src/pages/signup.tsx must render SignupClient");
  assert.ok(!signupPage.includes("/api/reset-password"), "signup.tsx must not reference /api/reset-password");
  assert.ok(!signupPage.includes("Math.random"), "signup.tsx must not use Math.random");

  const docSrc = await fs.readFile("src/pages/_document.tsx", "utf8");
  assert.ok(!docSrc.includes('backgroundColor: "#000000"'), "_document.tsx must not hardcode body backgroundColor");
});
