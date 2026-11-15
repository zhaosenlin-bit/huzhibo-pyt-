/**
 * 3D探索 端到端验收脚本。
 *
 * 真实跑一遍三章任务链：登录 → 进入森林 → 捡练习本 → 护林员答题 → 带回营地，
 * 每一步都检查 HUD 文案、进度落库和控制台报错。
 *
 * 用法（前后端都要在跑）：
 *   node scripts/qa-explore-e2e.mjs
 *
 * 环境变量：
 *   QA_BASE_URL   前端地址，默认 http://localhost:3000
 *   QA_API_URL    后端地址，默认 http://127.0.0.1:8000/api/v1
 *   QA_USER       测试账号，默认 senlin8dog
 *   QA_PASSWORD   测试密码，默认 123456
 *
 * 截图输出到仓库根目录的 qa-explore-*.png（已在 .gitignore 里）。
 *
 * 注意：脚本开头会把这个账号的探索进度重置成第一章，跑完云端就变成三章通关状态。
 */

import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.QA_BASE_URL ?? 'http://localhost:3000';
const API = process.env.QA_API_URL ?? 'http://127.0.0.1:8000/api/v1';
const USER = process.env.QA_USER ?? 'senlin8dog';
const PASS = process.env.QA_PASSWORD ?? '123456';
const ROOT = path.resolve(import.meta.dirname, '..');
const SHOT_DIR = ROOT;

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

/** 场景探针：玩家位置 / 碎片 / 动物 */
async function probe(page) {
    return page.evaluate(() => {
        const w = window;
        return {
            player: w.__adventurePlayer ? { ...w.__adventurePlayer } : null,
            fragments: w.__adventureFragments
                ? Object.entries(w.__adventureFragments).map(([id, v]) => ({ id, ...v }))
                : [],
            animals: w.__adventureAnimals
                ? Object.entries(w.__adventureAnimals).map(([id, v]) => ({ id, ...v }))
                : [],
            canvasCount: document.querySelectorAll('canvas').length,
        };
    });
}

/** HUD 上显示的当前章节 / 目标 / 练习本数量 */
async function hud(page) {
    const textOf = async (loc) => {
        const n = await loc.count();
        return n ? (await loc.first().innerText()).replace(/\s+/g, ' ').trim() : '';
    };
    return {
        title: await textOf(page.getByText(/第[一二三]章 · /)),
        objective: await textOf(page.getByText(/^目标：/)),
        notes: await textOf(page.getByText(/练习本 \d+\/6/)),
        nav: await textOf(page.getByText(/在那边 · 还有 \d+ 米/)),
        talk: await textOf(page.getByText(/按 E 与护林员交谈/)),
    };
}

/**
 * 轮询等 HUD 标题变成期望值。
 * 章节推进要等金币接口回来（grantRewards 里 await 了），不能用固定 sleep。
 */
async function waitForHud(page, re, timeout = 20000) {
    const deadline = Date.now() + timeout;
    let last = { title: '', objective: '' };
    while (Date.now() < deadline) {
        last = await hud(page);
        if (re.test(last.title)) return last;
        await sleep(400);
    }
    return last;
}

/** 把玩家瞬移到某个坐标（window.__adventurePlayer 与内部 state 是同一个对象） */
async function teleport(page, x, z) {
    await page.evaluate(([px, pz]) => {
        const p = window.__adventurePlayer;
        if (!p) throw new Error('player not ready');
        p.x = px;
        p.z = pz;
    }, [x, z]);
}

/** 直接调后端（不绕浏览器）：登录 + 读写探索进度 */
async function apiLogin() {
    const res = await fetch(`${API}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: USER, password: PASS }),
    });
    if (!res.ok) throw new Error(`login ${res.status}`);
    const data = await res.json();
    return data.access_token;
}

async function apiExploreProgress(token) {
    const res = await fetch(`${API}/progress/load`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(`load ${res.status}`);
    const data = await res.json();
    return data.explore_progress ?? {};
}

async function apiResetExplore(token) {
    const res = await fetch(`${API}/progress/explore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ current: 'q1', done: [], notebooks: [] }),
    });
    if (!res.ok) throw new Error(`reset ${res.status}`);
    return true;
}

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
        // ---------- 0. 重置云端进度（保证脚本可重复跑） ----------
        const apiToken = await apiLogin();
        await apiResetExplore(apiToken);
        check('重置云端探索进度', true);

        // ---------- 1. 登录 ----------
        await page.goto(BASE, { waitUntil: 'domcontentloaded' });
        const userInput = page.locator('input[placeholder="输入用户名"]');
        await userInput.waitFor({ state: 'visible', timeout: 20000 });
        await userInput.fill(USER);
        await page.locator('input[placeholder="输入密码"]').fill(PASS);
        await page.locator('form button[type="submit"], form button:has-text("登录")').first().click();
        await page.waitForFunction(() => !!localStorage.getItem('auth-storage'), null, { timeout: 20000 });
        check('登录成功', true);

        // ---------- 2. 进入 3D 场景 ----------
        await page.goto(`${BASE}/explore`, { waitUntil: 'domcontentloaded' });
        await page.getByRole('button', { name: /进入森林/ }).click();

        // 模型加载要一会儿（首次进入要下 38 个模型）
        await page.waitForFunction(() => !!window.__adventurePlayer, null, { timeout: 120000 });
        await page.waitForFunction(
            () => document.querySelectorAll('canvas').length > 0 && !!window.__adventureFragments,
            null,
            { timeout: 120000 }
        );
        await sleep(2500);

        let st = await probe(page);
        let ui = await hud(page);
        check('3D 画布已挂载', st.canvasCount > 0, `canvas=${st.canvasCount}`);
        check('场景探针就绪', st.fragments.length > 0, `碎片=${st.fragments.length} 动物=${st.animals.length}`);
        check(
            '动物在游荡',
            st.animals.length > 0,
            st.animals[0] ? `首个 ${st.animals[0].id} @ (${st.animals[0].x}, ${st.animals[0].z})` : ''
        );
        check('HUD 显示第一章', /第一章/.test(ui.title), ui.title);

        await page.screenshot({ path: path.join(SHOT_DIR, 'qa-explore-01-scene.png') });

        // ---------- 3. 键盘移动 ----------
        const before = (await probe(page)).player;
        await page.keyboard.down('d');
        await sleep(900);
        await page.keyboard.up('d');
        await sleep(400);
        const after = (await probe(page)).player;
        check('方向键可以移动', Math.abs(after.x - before.x) > 1, `x ${before.x} -> ${after.x}`);

        // ---------- 4. 关闭开场剧情 ----------
        const closeBtn = page.getByRole('button', { name: '关闭' });
        if (await closeBtn.count()) {
            await closeBtn.first().click();
            await sleep(300);
            check('开场剧情可关闭', true);
        } else {
            check('开场剧情可关闭', false, '没找到关闭按钮');
        }

        // ---------- 5. 第一章：捡 3 本练习本 ----------
        for (const frag of st.fragments.slice(0, 3)) {
            await teleport(page, frag.x, frag.z + 1.2);
            await sleep(700);
        }
        await sleep(600);
        ui = await hud(page);
        const nbMatch = ui.notes.match(/练习本 (\d+)\/6/);
        const nbCount = nbMatch ? Number(nbMatch[1]) : -1;
        check('第一章：捡到 3 本练习本', nbCount >= 3, ui.notes);

        ui = await waitForHud(page, /第二章/);
        check('第一章完成并推进到第二章', /第二章/.test(ui.title), `${ui.title} / ${ui.objective}`);

        const rewardText = page.getByText('任务完成');
        await rewardText.first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
        const rewardVisible = await rewardText.count();
        check('第一章奖励弹窗出现', rewardVisible > 0);
        if (rewardVisible) {
            await page.screenshot({ path: path.join(SHOT_DIR, 'qa-explore-02-reward.png') });
            await page.getByRole('button', { name: '继续探索' }).click();
            await sleep(400);
        }

        // ---------- 6. 第二章：走到护林员答题 ----------
        await teleport(page, 21, 19.5);
        await sleep(1000);
        ui = await hud(page);
        check('靠近护林员时 HUD 提示按 E', ui.talk.length > 0, ui.talk);

        await page.keyboard.press('e');
        const answerInput = page.locator('textarea[placeholder="请输入代码..."]');
        const hasQuestion = await answerInput
            .first()
            .waitFor({ state: 'visible', timeout: 10000 })
            .then(() => true)
            .catch(() => false);
        check('第二章：护林员出题', hasQuestion);
        await page.screenshot({ path: path.join(SHOT_DIR, 'qa-explore-03-question.png') });

        if (hasQuestion) {
            // 按 E 打开弹窗时，那个 e 不该被自动聚焦的答题框吃掉
            const leaked = await answerInput.first().inputValue();
            check('按 E 不会把 e 打进答题框', leaked === '', `答题框内容="${leaked}"`);

            await answerInput.first().fill('6');
            await page.getByRole('button', { name: '提交答案' }).click();
            await sleep(1200);
            ui = await waitForHud(page, /第三章/);
            check('第二章：答对后推进到第三章', /第三章/.test(ui.title), `${ui.title} / ${ui.objective}`);
            const reward2 = await page.getByText('任务完成').count();
            if (reward2) {
                await page.getByRole('button', { name: '继续探索' }).click();
                await sleep(500);
            }
        }

        // ---------- 7. 第三章：带回营地 ----------
        ui = await hud(page);
        check('第三章：HUD 显示方向与距离', ui.nav.length > 0, ui.nav);
        await page.screenshot({ path: path.join(SHOT_DIR, 'qa-explore-04-beacon.png') });

        await teleport(page, 3, 7);
        const finishedText = page.getByText('探险完成');
        await finishedText.first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => {});
        ui = await hud(page);
        const finished = await finishedText.count();
        check('第三章：回到营地后弹出完成提示', finished > 0, ui.objective);
        await page.screenshot({ path: path.join(SHOT_DIR, 'qa-explore-05-finished.png') });

        // ---------- 8. 云端进度确实落库了（直接问后端） ----------
        const saved = await apiExploreProgress(apiToken);
        check(
            '云端已保存三章进度',
            (saved.done ?? []).length >= 3,
            `done=${JSON.stringify(saved.done)} notebooks=${(saved.notebooks ?? []).length}`
        );
    } catch (err) {
        check('脚本执行', false, String(err?.message ?? err).split('\n')[0]);
        try {
            await page.screenshot({ path: path.join(SHOT_DIR, 'qa-explore-99-failure.png') });
        } catch {}
    } finally {
        // Three.js 的 toNonIndexed 警告是模型文件自带的，无害
        const realErrors = consoleErrors.filter(
            (e) => !/toNonIndexed|already non-indexed|favicon/i.test(e)
        );
        const realPageErrors = pageErrors.filter((e) => !/toNonIndexed/i.test(e));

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
