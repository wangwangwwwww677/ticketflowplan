// =============================================
// routes/auth.js - 认证接口
// =============================================

const { Router } = require('express');
const { getDb, saveDb } = require('../db/init');

const router = Router();

/**
 * POST /api/login
 * body: { username, password }
 */
router.post('/login', async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ error: '请输入用户名和密码' });
    }

    const db = await getDb();
    const result = db.exec('SELECT id, username, role, display FROM users WHERE username = ? AND password = ?', [username, password]);

    if (!result.length || !result[0].values.length) {
        return res.status(401).json({ error: '用户名或密码错误' });
    }

    const [id, uname, role, display] = result[0].values[0];

    // 写入 session
    req.session.userId = id;
    req.session.username = uname;
    req.session.userRole = role;
    req.session.userDisplay = display;

    res.json({
        user: { id, username: uname, role, display }
    });
});

/**
 * POST /api/logout
 */
router.post('/logout', (req, res) => {
    req.session.destroy();
    res.json({ ok: true });
});

/**
 * GET /api/me
 * 返回当前登录用户信息
 */
router.get('/me', (req, res) => {
    if (req.session.userId) {
        res.json({
            user: {
                id: req.session.userId,
                username: req.session.username,
                role: req.session.userRole,
                display: req.session.userDisplay
            }
        });
    } else {
        res.json({ user: null });
    }
});

module.exports = router;
