import { test, expect } from "@playwright/test";
import { capture, signIn } from "./helpers";

test("application launcher", async ({ page }, info) => {
  await signIn(page);
  const logos = page.locator("img.oauth2-img");
  await expect(logos).toHaveCount(8);
  // Wait for the real Kanidm images before capturing the launcher.
  const paths = await logos.evaluateAll(images => Promise.all(images.map(async node => {
    const image = node as HTMLImageElement;
    await image.decode();
    return new URL(image.currentSrc).pathname;
  })));
  expect(new Set(paths).size).toBe(8);
  for (const path of paths) expect(path).toMatch(/^\/ui\/images\/oauth2\//);
  // The login click may leave the pointer over an app after navigation.
  await page.mouse.move(0, 0);
  const cards = page.locator(".card:has(.oauth2-img)");
  await expect.poll(() => cards.evaluateAll(nodes =>
    nodes.every(node => getComputedStyle(node).backgroundColor === "rgba(0, 0, 0, 0)"),
  )).toBe(true);
  await capture(page, info, "applications");
});

test("user profile", async ({ page }, info) => {
  await signIn(page);
  await page.goto("/ui/profile");
  await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
  await capture(page, info, "profile");
});

test("credential management", async ({ page }, info) => {
  await signIn(page);
  await page.goto("/ui/update_credentials");
  await expect(page.getByRole("heading", { name: "Credentials" })).toBeVisible();
  await capture(page, info, "credentials");
});

test("device enrolment", async ({ page }, info) => {
  await signIn(page);
  await page.goto("/ui/enrol");
  await expect(page.getByRole("heading", { name: "Enrol Another Device" })).toBeVisible();
  await capture(page, info, "enrol-device");
});

test("RADIUS settings", async ({ page }, info) => {
  await signIn(page);
  await page.goto("/ui/radius");
  await expect(page.getByRole("heading", { name: "RADIUS" })).toBeVisible();
  await capture(page, info, "radius");
});
