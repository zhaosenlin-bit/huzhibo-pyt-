/**
 * 「无尽远征」端到端验收脚本。
 *
 * 真机跑一遍：首页入口 → 远征主页 → 剧情简报 → 关卡场景，
 * 每一步都断言页面内容、场景状态和控制台报错。
 *
 * 用法（前后端都要在跑）：
 *   npm run qa:expedition
 *
 * 环境变量：
 *   QA_BASE_URL   前端地址，默认 http://localhost:3000
 *   QA_API_URL    后端地址，默认 http://127.0.0.1:8000/api/v1
 *   QA_USER       测试账号，默认 senlin8dog
 *   QA_PASSWORD   测试密码，默认 123456
 *
 * ⚠ 这台机器内存只有 ~600MB，Phaser 场景模块（11243 行）在 dev 模式下要编译
 * 十几秒 —— 脚本会等场景真正激活再断言，别把等待时间调短。
 */

import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.QA_BASE_URL ?? 'http://localhost:3000';
const USER = process.env.QA_USER ?? 'senlin8dog';
const PASS = process.env.QA_PASSWORD ?? '123456';
const ROOT = path.resolve(import.meta.dirname, '..');

const consoleErrors = [];
const pageErrors = [];
const steps = [];
let failed = 0;

function check(name, ok, detail = '') {
    steps.push({ name, ok, detail });
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ->  ' + detail : ''}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
    const browser = await chromium.launch({
        channel: 'chrome',
        headless: true,
        args: [
            '--enable-unsafe-swiftshader',
            '--use-gl=angle',
            '--use-angle=swiftshader',
            '--disable-dev-shm-usage',
        ],
    });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();

    page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(String(err?.message ?? err)));

    try {
        // ---------- 登录 ----------
        await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 90000 });
        await page
            .locator('input[placeholder="输入用户名"]')
            .waitFor({ state: 'visible', timeout: 30000 });
        await page.locator('input[placeholder="输入用户名"]').fill(USER);
        await page.locator('input[placeholder="输入密码"]').fill(PASS);
        await page
            .locator('form button[type="submit"], form button:has-text("登录")')
            .first()
            .click();
        await page.waitForFunction(() => !!localStorage.getItem('auth-storage'), null, {
            timeout: 30000,
        });
        // 等登录弹窗消失，首页才是渲染好的状态
        await page
            .locator('input[placeholder="输入用户名"]')
            .waitFor({ state: 'hidden', timeout: 30000 })
            .catch(() => {});
        await sleep(2500);
        check('登录成功', true);

        // ---------- 首页入口 ----------
        const entry = page.getByRole('button', { name: /无尽远征/ });
        check('首页有「无尽远征」入口', (await entry.count()) > 0);

        // ---------- 远征主页 ----------
        await page.goto(`${BASE}/expedition`, {
            waitUntil: 'domcontentloaded',
            timeout: 120000,
        });
        await sleep(3000);
        const overview = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
        check('远征主页有当前层数', /当前层数\s*第\s*\d+\s*层/.test(overview));
        check('远征主页有幕信息', /第\s*1\s*幕/.test(overview));
        const previewRows = await page.locator('ol li').count();
        check('显示了前方路线预览', previewRows >= 5, `预览行数=${previewRows}`);

        // ---------- 剧情简报 ----------
        await page.getByRole('button', { name: /开始远征|继续深入/ }).first().click();
        await sleep(2500);
        const briefing = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
        check('简报里有幕与旁白', /第\s*1\s*幕/.test(briefing) && /第\s*1\s*层/.test(briefing));
        check('简报里有「进入这一层」', (await page.getByRole('button', { name: '进入这一层' }).count()) > 0);

        // ---------- 关卡 ----------
        await page.getByRole('button', { name: '进入这一层' }).click();
        const activated = await page
            .waitForFunction(
                () => {
                    const game = window.__platformPhaserGame;
                    const scene = game?.scene?.getScene?.('PlatformGameScene');
                    return (
                        !!scene &&
                        scene.sys.isActive() &&
                        (scene.children?.list?.length ?? 0) > 10
                    );
                },
                null,
                { timeout: 180000, polling: 500 }
            )
            .then(() => true)
            .catch(() => false);
        check('Phaser 关卡场景已激活', activated);
        check('画布已挂载', (await page.locator('canvas').count()) > 0);

        // 远征模式不该往战役地图里塞进度
        const polluted = await page.evaluate(() => {
            const raw = localStorage.getItem('game-storage');
            if (!raw) return false;
            const state = JSON.parse(raw)?.state ?? {};
            const ids = [
                ...(state.completedLevels ?? []),
                ...(state.completedCampaignLevels ?? []),
                ...(state.completedCampaigns ?? []),
            ];
            return ids.some((id) => String(id).startsWith('expedition_'));
        });
        check('远征进度没有污染战役进度', !polluted);

        await page.screenshot({
            path: path.join(ROOT, 'qa-expedition-level.png'),
            timeout: 120000,
        });
    } catch (err) {
        check('脚本执行', false, String(err?.message ?? err).split('\n')[0]);
        try {
            await page.screenshot({
                path: path.join(ROOT, 'qa-expedition-failure.png'),
                timeout: 120000,
            });
        } catch {}
    } finally {
        const realErrors = consoleErrors.filter((e) => !/favicon/i.test(e));
        const realPageErrors = pageErrors;

        console.log('\n================ 结果 ================');
        console.log(`检查项：${steps.length}  通过：${steps.length - failed}  失败：${failed}`);
        console.log(`控制台错误 ${realErrors.length} 条，页面异常 ${realPageErrors.length} 条`);
        realErrors.slice(0, 10).forEach((e) => console.log('  [console] ' + e.slice(0, 220)));
        realPageErrors.slice(0, 10).forEach((e) => console.log('  [pageerror] ' + e.slice(0, 220)));

        await browser.close();
        process.exit(failed > 0 || realErrors.length > 0 || realPageErrors.length > 0 ? 1 : 0);
    }
}

main();
