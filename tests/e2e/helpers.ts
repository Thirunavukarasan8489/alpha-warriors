import { Page, expect, Cookie } from "@playwright/test";
import fs from "fs";
import path from "path";

const sessionCache = new Map<string, Cookie[]>();
let ipSeq = 50;

export async function loginAs(page: Page, phone: string, password: string = "Test@1234") {
  await page.context().clearCookies();

  if (!sessionCache.has(phone)) {
    const fakeIp = `10.0.1.${ipSeq++}`;
    const res = await page.request.post("/api/auth/login", {
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": fakeIp,
      },
      data: { phoneOrEmail: phone, password },
    });
    expect(res.ok(), `Login failed for ${phone}: status ${res.status()}`).toBe(true);
    const cookies = await page.context().cookies();
    // Playwright webkit over HTTP may reject Secure cookies in storage unless localhost/https; store what browser received
    if (cookies.length > 0) {
      sessionCache.set(phone, cookies);
    }
  } else {
    const cached = sessionCache.get(phone)!;
    await page.context().addCookies(cached);
  }

  await page.goto("/");
  await page.waitForLoadState("networkidle");
}

export async function expectNoHorizontalOverflow(page: Page) {
  const hasOverflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
  });
  expect(hasOverflow, `Horizontal overflow detected on ${page.url()}`).toBe(false);
}

export async function saveArtifact(page: Page, testInfoTitle: string, projectName: string) {
  const dir = path.resolve(process.cwd(), "test-artifacts");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const safeName = testInfoTitle.replace(/[^a-z0-9-_]/gi, "_").toLowerCase();
  const safeProject = projectName.replace(/[^a-z0-9-_]/gi, "_").toLowerCase();
  await page.screenshot({
    path: path.join(dir, `${safeProject}-${safeName}.png`),
    fullPage: false,
  });
}
