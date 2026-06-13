// =============================================
// middleware/auth.js - 权限中间件
// =============================================

/**
 * 要求用户已登录
 */
function requireLogin(req, res, next) {
    if (!req.session.userId) {
        return res.status(401).json({ error: '请先登录' });
    }
    next();
}

/**
 * 要求用户具有指定角色之一
 * 用法: requireRole('dispatcher')
 *       requireRole('dispatcher', 'completer')
 */
function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.session.userId) {
            return res.status(401).json({ error: '请先登录' });
        }
        if (!roles.includes(req.session.userRole)) {
            return res.status(403).json({ error: `无权限：此操作仅限 ${roles.map(r => roleLabel(r)).join('、')} 执行` });
        }
        next();
    };
}

function roleLabel(role) {
    const map = { submitter: '提交者', dispatcher: '调度者', completer: '完成者' };
    return map[role] || role;
}

module.exports = { requireLogin, requireRole };
