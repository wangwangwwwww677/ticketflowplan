// =============================================
// routes/tickets.js - Ticket 接口
// =============================================

const { Router } = require('express');
const { getDb, saveDb } = require('../db/init');
const { requireLogin, requireRole } = require('../middleware/auth');

const router = Router();

// 辅助：查询结果转对象数组（sql.js 使用 db.exec）
function queryAll(db, sql, params = []) {
    const results = db.exec(sql, params);
    if (!results.length) return [];

    const columns = results[0].columns;
    return results[0].values.map(row => {
        const obj = {};
        columns.forEach((col, i) => { obj[col] = row[i]; });
        return obj;
    });
}

// 辅助：查询单条
function queryOne(db, sql, params = []) {
    const rows = queryAll(db, sql, params);
    return rows.length ? rows[0] : null;
}

/**
 * GET /api/tickets
 * 查询参数：status, assignee_id, submitter_id
 */
router.get('/tickets', requireLogin, async (req, res) => {
    const db = await getDb();
    let sql = `
        SELECT t.*,
               s.display AS submitter_name,
               a.display AS assignee_name
        FROM tickets t
        LEFT JOIN users s ON t.submitter_id = s.id
        LEFT JOIN users a ON t.assignee_id = a.id
        WHERE 1=1
    `;
    const params = [];

    // 按状态筛选（支持逗号分隔多个状态）
    if (req.query.status) {
        const statuses = req.query.status.split(',');
        const placeholders = statuses.map(() => '?').join(',');
        sql += ` AND t.status IN (${placeholders})`;
        params.push(...statuses);
    }

    // 按完成者筛选
    if (req.query.assignee_id) {
        sql += ' AND t.assignee_id = ?';
        params.push(parseInt(req.query.assignee_id));
    }

    // 按提交者筛选
    if (req.query.submitter_id) {
        sql += ' AND t.submitter_id = ?';
        params.push(parseInt(req.query.submitter_id));
    }

    sql += ' ORDER BY t.updated_at DESC';

    const tickets = queryAll(db, sql, params);
    res.json(tickets);
});

/**
 * GET /api/tickets/:id
 */
router.get('/tickets/:id', requireLogin, async (req, res) => {
    const db = await getDb();
    const ticket = queryOne(db, `
        SELECT t.*,
               s.display AS submitter_name,
               a.display AS assignee_name
        FROM tickets t
        LEFT JOIN users s ON t.submitter_id = s.id
        LEFT JOIN users a ON t.assignee_id = a.id
        WHERE t.id = ?
    `, [parseInt(req.params.id)]);

    if (!ticket) {
        return res.status(404).json({ error: 'Ticket 不存在' });
    }

    res.json(ticket);
});

/**
 * POST /api/tickets
 * 权限：仅提交者
 */
router.post('/tickets', requireRole('submitter'), async (req, res) => {
    const { title, description, priority, dueDate } = req.body;

    if (!title || !title.trim()) {
        return res.status(400).json({ error: '请填写 Ticket 标题' });
    }

    const validPriority = ['low', 'medium', 'high'];
    const p = validPriority.includes(priority) ? priority : 'medium';
    const now = Date.now();

    const db = await getDb();
    db.run(
        `INSERT INTO tickets (title, description, priority, status, submitter_id, due_date, created_at, updated_at)
         VALUES (?, ?, ?, 'submitted', ?, ?, ?, ?)`,
        [title.trim(), description || '', p, req.session.userId, dueDate || null, now, now]
    );
    saveDb();

    // 返回新创建的 ticket
    const newTicket = queryOne(db, 'SELECT * FROM tickets WHERE id = ?', [db.exec('SELECT last_insert_rowid()')[0].values[0][0]]);
    res.status(201).json(newTicket);
});

/**
 * PATCH /api/tickets/:id/dispatch
 * 调度：submitted → assigned
 * 权限：仅调度者
 */
router.patch('/tickets/:id/dispatch', requireRole('dispatcher'), async (req, res) => {
    const { priority, assigneeId, dueDate, dispatchNote } = req.body;
    const ticketId = parseInt(req.params.id);

    const db = await getDb();
    const ticket = queryOne(db, 'SELECT * FROM tickets WHERE id = ?', [ticketId]);

    if (!ticket) {
        return res.status(404).json({ error: 'Ticket 不存在' });
    }

    // 规则校验：只有 submitted 状态可以调度
    if (ticket.status !== 'submitted') {
        const statusLabel = { assigned: '已指派', doing: '处理中', done: '已完成' };
        return res.status(403).json({
            error: `调度失败：该 Ticket 当前状态为"${statusLabel[ticket.status]}"，无法调度。只有"待调度"状态的 Ticket 才能进行调度。`
        });
    }

    // 校验完成者是否存在
    if (!assigneeId) {
        return res.status(400).json({ error: '请选择完成者' });
    }
    const assignee = queryOne(db, 'SELECT id, display, role FROM users WHERE id = ?', [parseInt(assigneeId)]);
    if (!assignee) {
        return res.status(400).json({ error: '所选完成者不存在' });
    }
    if (assignee.role !== 'completer') {
        return res.status(400).json({ error: `${assignee.display} 不是完成者，无法指派` });
    }

    const validPriority = ['low', 'medium', 'high'];
    const p = validPriority.includes(priority) ? priority : ticket.priority;
    const now = Date.now();

    db.run(
        `UPDATE tickets SET priority = ?, assignee_id = ?, due_date = ?, dispatch_note = ?, status = 'assigned', updated_at = ? WHERE id = ?`,
        [p, parseInt(assigneeId), dueDate || null, dispatchNote || '', now, ticketId]
    );
    saveDb();

    const updated = queryOne(db, `
        SELECT t.*, s.display AS submitter_name, a.display AS assignee_name
        FROM tickets t
        LEFT JOIN users s ON t.submitter_id = s.id
        LEFT JOIN users a ON t.assignee_id = a.id
        WHERE t.id = ?
    `, [ticketId]);

    res.json(updated);
});

/**
 * PATCH /api/tickets/:id/start
 * 开始处理：assigned → doing
 * 权限：仅完成者
 */
router.patch('/tickets/:id/start', requireRole('completer'), async (req, res) => {
    const ticketId = parseInt(req.params.id);

    const db = await getDb();
    const ticket = queryOne(db, 'SELECT * FROM tickets WHERE id = ?', [ticketId]);

    if (!ticket) {
        return res.status(404).json({ error: 'Ticket 不存在' });
    }

    // 规则校验：只有 assigned 状态可以开始处理
    if (ticket.status !== 'assigned') {
        const statusLabel = { submitted: '待调度', doing: '处理中', done: '已完成' };
        return res.status(403).json({
            error: `操作失败：该 Ticket 当前状态为"${statusLabel[ticket.status]}"，无法开始处理。只有"已指派"状态的 Ticket 才能开始处理。`
        });
    }

    const now = Date.now();
    db.run("UPDATE tickets SET status = 'doing', updated_at = ? WHERE id = ?", [now, ticketId]);
    saveDb();

    const updated = queryOne(db, `
        SELECT t.*, s.display AS submitter_name, a.display AS assignee_name
        FROM tickets t
        LEFT JOIN users s ON t.submitter_id = s.id
        LEFT JOIN users a ON t.assignee_id = a.id
        WHERE t.id = ?
    `, [ticketId]);

    res.json(updated);
});

/**
 * PATCH /api/tickets/:id/complete
 * 标记完成：doing → done
 * 权限：仅完成者
 */
router.patch('/tickets/:id/complete', requireRole('completer'), async (req, res) => {
    const ticketId = parseInt(req.params.id);

    const db = await getDb();
    const ticket = queryOne(db, 'SELECT * FROM tickets WHERE id = ?', [ticketId]);

    if (!ticket) {
        return res.status(404).json({ error: 'Ticket 不存在' });
    }

    // 规则校验：只有 doing 状态可以完成
    if (ticket.status !== 'doing') {
        const statusLabel = { submitted: '待调度', assigned: '已指派', done: '已完成' };
        return res.status(403).json({
            error: `操作失败：该 Ticket 当前状态为"${statusLabel[ticket.status]}"，无法标记完成。只有"处理中"状态的 Ticket 才能标记完成。`
        });
    }

    const now = Date.now();
    db.run("UPDATE tickets SET status = 'done', completed_at = ?, updated_at = ? WHERE id = ?", [now, now, ticketId]);
    saveDb();

    const updated = queryOne(db, `
        SELECT t.*, s.display AS submitter_name, a.display AS assignee_name
        FROM tickets t
        LEFT JOIN users s ON t.submitter_id = s.id
        LEFT JOIN users a ON t.assignee_id = a.id
        WHERE t.id = ?
    `, [ticketId]);

    res.json(updated);
});

/**
 * GET /api/stats
 * 统计数据
 */
router.get('/stats', requireLogin, async (req, res) => {
    const db = await getDb();
    const today = new Date().toISOString().split('T')[0];

    // 待调度统计
    const pendingResult = db.exec("SELECT COUNT(*) as cnt FROM tickets WHERE status = 'submitted'");
    const totalPending = pendingResult.length ? pendingResult[0].values[0][0] : 0;

    const highPendingResult = db.exec("SELECT COUNT(*) as cnt FROM tickets WHERE status = 'submitted' AND priority = 'high'");
    const highPending = highPendingResult.length ? highPendingResult[0].values[0][0] : 0;

    const dueTodayResult = db.exec("SELECT COUNT(*) as cnt FROM tickets WHERE due_date = ? AND status != 'done' AND status != 'submitted'", [today]);
    const dueToday = dueTodayResult.length ? dueTodayResult[0].values[0][0] : 0;

    // 完成者统计
    const myHighResult = db.exec("SELECT COUNT(*) as cnt FROM tickets WHERE (status = 'assigned' OR status = 'doing') AND priority = 'high'");
    const myHigh = myHighResult.length ? myHighResult[0].values[0][0] : 0;

    const myOverdueResult = db.exec("SELECT COUNT(*) as cnt FROM tickets WHERE (status = 'assigned' OR status = 'doing') AND due_date < ?", [today]);
    const myOverdue = myOverdueResult.length ? myOverdueResult[0].values[0][0] : 0;

    const myDoneResult = db.exec("SELECT COUNT(*) as cnt FROM tickets WHERE status = 'done'");
    const myDone = myDoneResult.length ? myDoneResult[0].values[0][0] : 0;

    res.json({
        totalPending, highPending, dueToday,
        myHigh, myOverdue, myDone
    });
});

/**
 * GET /api/users/completers
 * 获取所有完成者列表（供调度时选择）
 */
router.get('/users/completers', requireLogin, async (req, res) => {
    const db = await getDb();
    const completers = queryAll(db, 'SELECT id, username, display FROM users WHERE role = ?', ['completer']);
    res.json(completers);
});

module.exports = router;
