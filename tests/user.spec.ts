import { test, expect } from "@playwright/test";
import { capture, signIn } from "./helpers";

test("application launcher", async ({ page }, info) => {
  await signIn(page);
  const logos = page.locator("img.oauth2-img");
  await expect(logos).toHaveCount(20);
  // Wait for the real Kanidm images before capturing the launcher.
  const paths = await logos.evaluateAll(images => Promise.all(images.map(async node => {
    const image = node as HTMLImageElement;
    await image.decode();
    return new URL(image.currentSrc).pathname;
  })));
  const custom = paths.filter(path => path.startsWith("/ui/images/oauth2/"));
  expect(new Set(custom).size).toBe(18);
  const fallback = page.locator('a:has(> img.oauth2-img[src*="/pkg/img/icon-oauth2.svg"])');
  await expect(fallback).toHaveCount(2);
  for (const link of await fallback.all()) {
    await expect(link.locator("img")).toHaveCSS("opacity", "0");
    expect(await link.evaluate(el => getComputedStyle(el, "::before").maskImage)).toContain("data:image/svg+xml");
  }
  // The login click may leave the pointer over an app after navigation.
  await page.mouse.move(0, 0);
  const cards = page.locator(".card:has(.oauth2-img)");
  await expect.poll(() => cards.evaluateAll(nodes =>
    nodes.every(node => getComputedStyle(node).backgroundColor === "rgba(0, 0, 0, 0)"),
  )).toBe(true);
  const preview = cards.filter({ hasText: "Glow · Preview" });
  const image = preview.locator("img");
  const label = preview.locator("label");
  await expect(image).toHaveCSS("filter", "grayscale(1)");
  await expect(label).toHaveCSS("text-decoration-line", "none");
  await capture(page, info, "applications");

  if (await page.evaluate(() => matchMedia("(hover: hover)").matches)) {
    await preview.hover();
    await expect(image).toHaveCSS("filter", "none");
    await expect(label).toHaveCSS("text-decoration-line", "underline");
    await expect(label).toHaveCSS("color", info.project.name.includes("dark")
      ? "rgb(137, 183, 206)" : "rgb(40, 91, 120)");
    await expect(preview).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await capture(page, info, "applications-hover");
    await page.mouse.move(0, 0);
    await expect(image).toHaveCSS("filter", "grayscale(1)");
  }

  // Tab from the preceding link in Kanidm's own order.
  const link = preview.locator("a");
  await link.locator("xpath=preceding::a[1]").focus();
  await page.keyboard.press("Tab");
  await expect(link).toBeFocused();
  await expect(link).toHaveCSS("outline-style", "solid");
  await expect(image).toHaveCSS("filter", "none");
  await expect(label).toHaveCSS("text-decoration-line", "underline");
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
