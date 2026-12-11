import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("所有原有模块保持可访问", async ({ request }) => {
	for (const route of [
		"/",
		"/friends/",
		"/moments/",
		"/anime/",
		"/compass/",
		"/albums/",
		"/skills/",
		"/timeline/",
		"/devices/",
		"/games/",
		"/series/",
		"/projects/",
	]) {
		const response = await request.get(route);
		expect(response.status(), route).toBe(200);
		expect(await response.text(), route).not.toMatch(/http-equiv="refresh"/i);
	}
});

test("手机搜索显示各自的页面标题，打开文章后收起面板", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/");
	await page.getByRole("button", { name: "搜索", exact: true }).click();
	const input = page.getByRole("searchbox", { name: "搜索" });
	const panel = page.locator("#search-panel");
	const postTitle = "我是 AlexShen，在蛋壳宇宙记录技术与日常";
	for (const [query, path, title] of [
		["项目推荐", "/friends/", "友链与相遇"],
		[
			"Markdown Syntax Guide",
			"/series/markdown-syntax-guide/",
			"Markdown Syntax Guide",
		],
		["蛋壳", "/about/", "关于 AlexShen"],
	]) {
		await input.fill(query);
		await expect(
			panel.locator(`a[href="${path}"] .m3-blog-searchpanel__title`),
		).toHaveText(title);
	}
	await expect(
		panel.locator(
			'a[href="/posts/hello-universe/"] .m3-blog-searchpanel__title',
		),
	).toHaveText(postTitle);
	await expect(panel).not.toContainText(/PAGEFIND_WEIGHT/);
	await panel.getByRole("link", { name: new RegExp(postTitle) }).click();
	await expect(page).toHaveURL(/\/posts\/hello-universe\//);
	await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
	await expect(page.getByRole("heading", { level: 1 })).toHaveText(postTitle);
	await expect(panel).toHaveClass(/float-panel-closed/);
	await expect(page.locator("#article-tools-switch")).toBeVisible();
	await expect(page.locator("#floating-controls")).toBeHidden();
	await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
		"href",
		"https://blog.codingshen.top/posts/hello-universe/",
	);
	await page.getByRole("link", { name: "文章归档", exact: true }).click();
	await expect(page).toHaveURL(/\/archive\//);
	await expect(page.locator("#content-wrapper")).toContainText(
		"我是 AlexShen，在蛋壳宇宙记录技术与日常",
	);
});

test("手机文章快捷操作默认收起，滚动阅读时仍可直达评论或首页", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/posts/hello-universe/");
	const tools = page.locator("#article-tools-switch");
	const controls = page.locator("#floating-controls");
	await expect(tools).toBeVisible();
	await expect(controls).toBeHidden();

	await page.evaluate(() => window.scrollTo(0, 300));
	await expect(controls).toBeHidden();
	await tools.click();
	await expect(
		controls.getByRole("button", { name: "文章目录" }),
	).toBeVisible();
	await controls.getByRole("button", { name: "直达评论" }).click();
	await expect(controls).toBeHidden();
	await expect(page.locator("#comments")).toBeInViewport();

	await tools.click();
	await controls.getByRole("button", { name: "返回首页" }).click();
	await expect(page.locator("#swup-container")).toHaveAttribute(
		"data-current-page",
		"home",
	);
	await expect(tools).toBeHidden();
});

for (const width of [390, 768, 1440]) {
	test(`首页在 ${width} 像素宽度下完整显示品牌与原有导航`, async ({ page }) => {
		await page.setViewportSize({ width, height: 900 });
		await page.emulateMedia({ reducedMotion: "reduce" });
		await page.goto("/");
		await expect(page.getByRole("heading", { level: 1 })).toHaveText(
			"蛋壳宇宙",
		);
		await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
		expect(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= window.innerWidth,
			),
		).toBe(true);
		if (width < 1024) await page.locator("#nav-drawer-switch").click();
		await expect(
			page
				.getByRole("link", { name: "相册", exact: true })
				.filter({ visible: true })
				.first(),
		).toBeVisible();
	});
}

for (const theme of ["light", "dark"]) {
	test(`${theme === "light" ? "浅色" : "深色"}模式的首页与文章无障碍检查`, async ({
		page,
	}) => {
		await page.addInitScript(
			(value) => localStorage.setItem("theme", value),
			theme,
		);
		await page.emulateMedia({ reducedMotion: "reduce" });
		for (const route of [
			"/",
			"/posts/hello-universe/",
			"/about/",
			"/projects/",
		]) {
			await page.goto(route);
			await page.waitForFunction(() =>
				[...document.querySelectorAll(".onload-animation")].every(
					(node) =>
						(node as HTMLElement).offsetParent === null ||
						getComputedStyle(node).opacity === "1",
				),
			);
			const result = await new AxeBuilder({ page })
				.withTags(["wcag2a", "wcag2aa", "wcag21aa"])
				.analyze();
			expect(
				result.violations.map(({ id, nodes }) => ({
					id,
					targets: nodes.map((node) => node.target),
				})),
				route,
			).toEqual([]);
		}
	});
}
