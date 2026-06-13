// =============================================
// db/init.js - 数据库初始化
// 使用 sql.js（纯 JS SQLite 实现，无需编译原生模块）
// =============================================

const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

const DB_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DB_DIR, 'ticketflow.db');

let db = null;

async function getDb() {
    if (db) return db;

    // 确保 data 目录存在
    if (!fs.existsSync(DB_DIR)) {
        fs.mkdirSync(DB_DIR, { recursive: true });
    }

    // 加载 sql.js
    const SQL = await initSqlJs();

    // 如果数据库文件已存在，读取它；否则创建空数据库
    if (fs.existsSync(DB_FILE)) {
        const fileBuffer = fs.readFileSync(DB_FILE);
        db = new SQL.Database(fileBuffer);
    } else {
        db = new SQL.Database();
    }

    // 创建表
    createTables();

    return db;
}

function createTables() {
    db.run(`
        CREATE TABLE IF NOT EXISTS users (
            id        INTEGER PRIMARY KEY AUTOINCREMENT,
            username  TEXT    NOT NULL UNIQUE,
            password  TEXT    NOT NULL,
            role      TEXT    NOT NULL CHECK(role IN ('submitter', 'dispatcher', 'completer')),
            display   TEXT    NOT NULL
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS tickets (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            title         TEXT    NOT NULL,
            description   TEXT    DEFAULT '',
            priority      TEXT    NOT NULL DEFAULT 'medium' CHECK(priority IN ('low', 'medium', 'high')),
            status        TEXT    NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted', 'assigned', 'doing', 'done')),
            submitter_id  INTEGER NOT NULL REFERENCES users(id),
            assignee_id   INTEGER REFERENCES users(id),
            due_date      TEXT    DEFAULT NULL,
            dispatch_note TEXT    DEFAULT '',
            created_at    INTEGER NOT NULL,
            updated_at    INTEGER NOT NULL,
            completed_at  INTEGER DEFAULT NULL
        )
    `);

    saveDb();
}

function saveDb() {
    if (!db) return;
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(DB_FILE, buffer);
}

/**
 * 查询多行，返回对象数组
 * sql.js 中参数绑定用 db.run(sql, [param1, param2])
 */
function queryAll(sql, params = []) {
    const results = db.exec(sql, params);
    if (!results.length) return [];

    const columns = results[0].columns;
    return results[0].values.map(row => {
        const obj = {};
        columns.forEach((col, i) => { obj[col] = row[i]; });
        return obj;
    });
}

/**
 * 查询单行
 */
function queryOne(sql, params = []) {
    const rows = queryAll(sql, params);
    return rows.length ? rows[0] : null;
}

module.exports = { getDb, saveDb, queryAll, queryOne };
