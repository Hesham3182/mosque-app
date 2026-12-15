/* نسخة 2: التطبيق يفتح من الكاش على طول، والتحديث بيتم في الخلفية */
const CACHE = 'masjeds-app-v2';
const SHELL = './index.html';
const REFRESH_TIMEOUT = 5000;

self.addEventListener('install', (e) => {
    e.waitUntil((async () => {
        try {
            const c = await caches.open(CACHE);
            const r = await fetch(SHELL, { cache: 'reload' });
            if (r && r.ok) await c.put(SHELL, r.clone());
        } catch (err) { }
        try { await self.skipWaiting(); } catch (err) { }
    })());
});

self.addEventListener('activate', (e) => {
    e.waitUntil((async () => {
        try {
            const keys = await caches.keys();
            await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
        } catch (err) { }
        try { await self.clients.claim(); } catch (err) { }
    })());
});

function timed(p, ms) {
    return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

async function readShell(cache) {
    try {
        const hit = await cache.match(SHELL);
        if (!hit) return null;
        const t = await hit.clone().text();
        if (!t || t.length < 1000000 || t.trimEnd().slice(-7) !== '</html>') return null; /* نسخة ناقصة: ما نستخدمهاش */
        return new Response(t, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    } catch (err) { return null; }
}

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET') return;
    let url;
    try { url = new URL(req.url); } catch (err) { return; }
    if (url.origin !== self.location.origin) return;          /* Firebase والأصوات: من الشبكة مباشرة */
    if (url.searchParams.get('nosw') === '1') return;         /* مخرج طوارئ: تحميل من الشبكة مباشرة */
    const isNav = req.mode === 'navigate';
    const isShell = url.pathname === '/mosque-app/' || url.pathname === '/mosque-app/index.html';
    if (!isNav && !isShell) return;

    e.respondWith((async () => {
        const cache = await caches.open(CACHE);
        const shell = await readShell(cache);
        if (shell) {
            /* بنعرض المحفوظ فورًا، وبنجيب آخر نسخة في الخلفية للمرة الجاية */
            e.waitUntil((async () => {
                try {
                    const fresh = await timed(fetch(SHELL, { cache: 'no-store' }), REFRESH_TIMEOUT);
                    if (fresh && fresh.ok) await cache.put(SHELL, fresh.clone());
                } catch (err) { }
            })());
            return shell;
        }
        /* أول زيارة: مفيش كاش، فمن الشبكة، وبمهلة عشان ما نعلّقش الشاشة */
        try {
            const fresh = await timed(fetch(req), 20000);
            if (fresh && fresh.ok) { try { await cache.put(SHELL, fresh.clone()); } catch (err) { } }
            return fresh;
        } catch (err) {
            return new Response('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>مفيش اتصال</title><body style="font-family:system-ui,sans-serif;background:#0f2a3d;color:#fff;text-align:center;padding:48px 24px"><div style="font-size:40px">📡</div><h2 style="margin:14px 0 8px">مفيش اتصال بالإنترنت</h2><p style="opacity:.8;line-height:1.9;font-size:14px">افتح التطبيق مرة واحدة وانت متصل، وبعد كده هيشتغل من غير نت.</p><button onclick="location.reload()" style="margin-top:18px;padding:12px 22px;border:0;border-radius:14px;background:#047857;color:#fff;font-weight:800;font-size:14px">إعادة المحاولة</button></body></html>', { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        }
    })());
});
