// =============================================
// server.js - TicketFlow 服务入口
// =============================================

const express = require('express');
const session = require('express-session');
const path = require('path');
const fs = require('fs');

const authRoutes = require('./routes/auth');
const ticketRoutes = require('./routes/tickets');
const { getDb, saveDb } = require('./db/init');

const app = express();
// Railway / Render 等云平台会设置 PORT 环境变量，本地开发默认 3000
const PORT = process.env.PORT || 3000;

// 中间件
app.use(express.json());
app.use(session({
    secret: 'ticketflow-mvp-secret-key',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 24 * 60 * 60 * 1000 } // 24小时
}));

// 静态文件（前端）
app.use(express.static(path.join(__dirname, 'public')));

// API 路由
app.use('/api', authRoutes);
app.use('/api', ticketRoutes);

// SPA fallback: 所有非 API 请求返回 index.html
app.get('*', (req, res) => {
    if (!req.path.startsWith('/api')) {
        res.sendFile(path.join(__dirname, 'public', 'index.html'));
    }
});

// 启动
async function start() {
    console.log('正在初始化数据库...');
    await getDb(); // 确保数据库已创建

    // 自动检查是否需要种子数据
    const db = await getDb();
    const userCount = db.exec('SELECT COUNT(*) FROM users');
    const count = userCount.length ? userCount[0].values[0][0] : 0;
    if (count === 0) {
        console.log('检测到空数据库，正在初始化种子数据...');
        require('./db/seed');
    }

    app.listen(PORT, () => {
        console.log('');
        console.log('  TicketFlow 运行在 http://localhost:' + PORT);
        console.log('  按 Ctrl+C 停止服务器');
        console.log('');
    });
}

start().catch(err => {
    console.error('启动失败:', err);
    process.exit(1);
});
