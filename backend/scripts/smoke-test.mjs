// Quick end to end check of the API. Run with: node scripts/smoke-test.mjs
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = "http://localhost:3000";

async function login(email, password) {
  const res = await fetch(`${BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`Login failed for ${email}: ${res.status}`);
  return (await res.json()).accessToken;
}

function get(path, token) {
  return fetch(`${BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

const admin = await login("admin@example.com", "Admin@12345");
const staff = await login("staff@example.com", "Staff@12345");

const overdue = await get("/reports/overdue", admin);
console.log("overdue", overdue.status, await overdue.text());

const verify = await get("/audit/verify", admin);
console.log("verify", verify.status, await verify.text());

const csv = await get("/reports/proof?format=csv", admin);
console.log("csv", csv.status, await csv.text());

const pdf = await get("/reports/proof?format=pdf", admin);
const pdfPath = join(tmpdir(), "proof-test.pdf");
await writeFile(pdfPath, Buffer.from(await pdf.arrayBuffer()));
console.log("pdf", pdf.status, pdfPath);

const forbidden = await get("/reports/overdue", staff);
console.log("staff on admin route", forbidden.status, "(expected 403)");

const sync = await fetch(`${BASE}/scans/sync`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${staff}`,
  },
  body: JSON.stringify({
    scans: [
      {
        scanId: "11111111-1111-4111-8111-111111111111",
        qrToken: "0f657754c646a3e7d9ad4d5814375198",
        scannedAt: "2026-12-16T19:45:00Z",
      },
      {
        scanId: "22222222-2222-4222-8222-222222222222",
        qrToken: "wrong-token",
        scannedAt: "2026-12-16T19:50:00Z",
      },
    ],
  }),
});
console.log("sync", sync.status, await sync.text());
