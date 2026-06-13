// =============================================
// db/seed.js - 种子数据
// 运行: node db/seed.js
// =============================================

const { getDb, saveDb } = require('./init');

async function seed() {
    const db = await getDb();

    // 清空已有数据
    db.run('DELETE FROM tickets');
    db.run('DELETE FROM users');

    // 插入用户（密码统一 123456，MVP 用明文）
    // sql.js 的 run() 不支持 prepare，直接用参数绑定
    const users = [
        ['submitter1',  '123456', 'submitter',  '提交者 A'],
        ['submitter2',  '123456', 'submitter',  '提交者 B'],
        ['dispatcher1', '123456', 'dispatcher', '调度者'],
        ['completer1',  '123456', 'completer',  '完成者 A'],
        ['completer2',  '123456', 'completer',  '完成者 B'],
    ];

    for (const [username, password, role, display] of users) {
        db.run('INSERT INTO users (username, password, role, display) VALUES (?, ?, ?, ?)', [username, password, role, display]);
    }

    // 查询用户 ID
    const submitter  = db.exec("SELECT id FROM users WHERE username = 'submitter1'")[0].values[0][0];
    const completerA = db.exec("SELECT id FROM users WHERE username = 'completer1'")[0].values[0][0];
    const completerB = db.exec("SELECT id FROM users WHERE username = 'completer2'")[0].values[0][0];

    // 插入示例 Ticket
    const now = Date.now();
    const day = 86400000;

    db.run(
        `INSERT INTO tickets (title, description, priority, status, submitter_id, assignee_id, due_date, dispatch_note, created_at, updated_at, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ['会议室投影仪坏了', '3楼大会议室的投影仪无法正常开机，指示灯闪烁红灯。', 'high', 'submitted', submitter, null, new Date().toISOString().split('T')[0], '', now - day, now - day, null]
    );

    db.run(
        `INSERT INTO tickets (title, description, priority, status, submitter_id, assignee_id, due_date, dispatch_note, created_at, updated_at, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ['VPN 连接不稳定', '近期远程办公时 VPN 频繁断连，影响正常工作。', 'medium', 'assigned', submitter, completerA, new Date(Date.now() + 2 * day).toISOString().split('T')[0], '优先处理，影响多人远程办公', now - 2 * day, now - day, null]
    );

    db.run(
        `INSERT INTO tickets (title, description, priority, status, submitter_id, assignee_id, due_date, dispatch_note, created_at, updated_at, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ['办公区空调温度异常', '5楼办公区空调制冷效果差，室温偏高。', 'low', 'doing', submitter, completerB, new Date(Date.now() + 5 * day).toISOString().split('T')[0], '', now - 3 * day, now - day / 2, null]
    );

    saveDb();

    console.log('✅ 种子数据已初始化：');
    console.log('   5 个用户（密码均为 123456）');
    console.log('   3 条示例 Ticket');
    console.log('');
    console.log('   演示账号：');
    console.log('     提交者 A: submitter1 / 123456');
    console.log('     提交者 B: submitter2 / 123456');
    console.log('     调度者:   dispatcher1 / 123456');
    console.log('     完成者 A: completer1 / 123456');
    console.log('     完成者 B: completer2 / 123456');

    // 退出进程（sql.js 在 Node 中不会自动退出）
    process.exit(0);
}

seed().catch(err => {
    console.error('种子数据初始化失败:', err);
    process.exit(1);
});
