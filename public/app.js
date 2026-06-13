// =============================================
// TicketFlow MVP - 前端（调用后端 API）
// =============================================

// --- State ---
let currentUser = null;  // { id, username, role, display }
let myTicketsFilter = 'all';
let dispatchedFilter = 'all';
let completersList = []; // 完成者列表缓存

// --- Labels ---
const ROLE_LABELS = {
    submitter: '提交者',
    dispatcher: '调度者',
    completer: '完成者'
};

const STATUS_LABELS = {
    submitted: '待调度',
    assigned: '已指派',
    doing: '处理中',
    done: '已完成'
};

const PRIORITY_LABELS = {
    low: '低',
    medium: '中',
    high: '高'
};

// --- API Helper ---
async function apiFetch(url, options = {}) {
    const res = await fetch(url, options);
    const data = await res.json();
    if (!res.ok) {
        throw new Error(data.error || '请求失败');
    }
    return data;
}

// --- Utility ---
function getTodayStr() {
    return new Date().toISOString().split('T')[0];
}

function formatDate(ts) {
    if (!ts) return '-';
    const d = new Date(Number(ts));
    const month = (d.getMonth() + 1).toString().padStart(2, '0');
    const day = d.getDate().toString().padStart(2, '0');
    const hour = d.getHours().toString().padStart(2, '0');
    const min = d.getMinutes().toString().padStart(2, '0');
    return `${month}-${day} ${hour}:${min}`;
}

function isOverdue(ticket) {
    if (!ticket.due_date || ticket.status === 'done') return false;
    return new Date(ticket.due_date) < new Date(getTodayStr());
}

function escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// --- Init ---
async function init() {
    try {
        const data = await apiFetch('/api/me');
        if (data.user) {
            currentUser = data.user;
            showAppPage();
            await renderAll();
        }
    } catch (e) {
        // 未登录，显示登录页面
    }
}

// --- Login ---
async function handleLogin(event) {
    event.preventDefault();

    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    const errorEl = document.getElementById('login-error');

    errorEl.style.display = 'none';

    try {
        const data = await apiFetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });

        currentUser = data.user;
        showAppPage();
        await renderAll();
        showToast(`欢迎回来，${currentUser.display}！`, 'success');
    } catch (e) {
        errorEl.textContent = e.message;
        errorEl.style.display = 'block';
    }
}

// --- Logout ---
async function handleLogout() {
    try {
        await apiFetch('/api/logout', { method: 'POST' });
    } catch (e) {
        // ignore
    }
    currentUser = null;
    document.getElementById('app-page').classList.remove('active');
    document.getElementById('login-page').classList.add('active');
    document.getElementById('login-form').reset();
}

// --- Show App Page ---
function showAppPage() {
    document.getElementById('login-page').classList.remove('active');
    document.getElementById('app-page').classList.add('active');

    // 更新头部信息
    const roleTitles = {
        submitter: '📋 提交者工作台',
        dispatcher: '🔀 调度者工作台',
        completer: '✅ 完成者工作台'
    };

    document.getElementById('workbench-title').textContent = roleTitles[currentUser.role] || '工作台';

    const badgeClass = `role-${currentUser.role}`;
    document.getElementById('current-user-info').innerHTML =
        `<span class="role-badge ${badgeClass}">${escapeHtml(currentUser.display)}</span>`;

    // 显示对应工作台，隐藏其他
    document.querySelectorAll('.workbench').forEach(wb => wb.classList.remove('active'));
    document.getElementById(`workbench-${currentUser.role}`).classList.add('active');
}

// --- Render All ---
async function renderAll() {
    if (!currentUser) return;

    try {
        if (currentUser.role === 'submitter') {
            await renderSubmitterWorkbench();
        } else if (currentUser.role === 'dispatcher') {
            await renderDispatcherWorkbench();
        } else if (currentUser.role === 'completer') {
            await renderCompleterWorkbench();
        }
    } catch (e) {
        showToast('加载失败: ' + e.message, 'error');
    }
}

// === 提交者工作台 ===
async function renderSubmitterWorkbench() {
    const params = new URLSearchParams({ submitter_id: currentUser.id });
    const tickets = await apiFetch(`/api/tickets?${params}`);
    renderMyTicketsList(tickets);
}

function filterMyTickets(filter) {
    myTicketsFilter = filter;
    document.querySelectorAll('#workbench-submitter .filter-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === filter);
    });
    renderMyTicketsList(currentAllMyTickets || []);
}

let currentAllMyTickets = [];

function renderMyTicketsList(allTickets) {
    currentAllMyTickets = allTickets;
    const container = document.getElementById('my-tickets-list');
    let list = [...allTickets];

    if (myTicketsFilter !== 'all') {
        list = list.filter(t => t.status === myTicketsFilter);
    }

    if (list.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">📭</div>
                <p>${myTicketsFilter === 'all' ? '暂无 Ticket，提交一个试试' : '暂无' + STATUS_LABELS[myTicketsFilter] + '的 Ticket'}</p>
            </div>`;
        return;
    }

    container.innerHTML = list.map(t => renderTicketItem(t, 'submitter')).join('');
}

// === 调度者工作台 ===
async function renderDispatcherWorkbench() {
    const [pending, dispatched, stats] = await Promise.all([
        apiFetch('/api/tickets?status=submitted'),
        apiFetch('/api/tickets?status=assigned,doing,done'),
        apiFetch('/api/stats')
    ]);

    // 统计
    document.getElementById('stat-high-pending').textContent = stats.highPending;
    document.getElementById('stat-due-today').textContent = stats.dueToday;
    document.getElementById('stat-total-pending').textContent = stats.totalPending;

    // 列表
    renderPendingDispatchList(pending);
    renderDispatchedList(dispatched);
}

function renderPendingDispatchList(pending) {
    const container = document.getElementById('pending-dispatch-list');
    if (!pending.length) {
        container.innerHTML = `<div class="empty-state"><div class="empty-icon">📭</div><p>暂无待调度的 Ticket</p></div>`;
        return;
    }
    container.innerHTML = pending.map(t => renderTicketItem(t, 'dispatcher-pending')).join('');
}

let currentAllDispatched = [];

function filterDispatchedTickets(filter) {
    dispatchedFilter = filter;
    document.querySelectorAll('#workbench-dispatcher .filter-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === filter);
    });
    renderDispatchedList(currentAllDispatched);
}

function renderDispatchedList(dispatched) {
    currentAllDispatched = dispatched;
    const container = document.getElementById('dispatched-list');
    let list = [...dispatched];

    if (dispatchedFilter !== 'all') {
        list = list.filter(t => t.status === dispatchedFilter);
    }

    if (!list.length) {
        container.innerHTML = `<div class="empty-state"><div class="empty-icon">📭</div><p>暂无已调度的 Ticket</p></div>`;
        return;
    }
    container.innerHTML = list.map(t => renderTicketItem(t, 'dispatcher')).join('');
}

// === 完成者工作台 ===
async function renderCompleterWorkbench() {
    const [todos, done, stats] = await Promise.all([
        apiFetch(`/api/tickets?assignee_id=${currentUser.id}&status=assigned,doing`),
        apiFetch(`/api/tickets?assignee_id=${currentUser.id}&status=done`),
        apiFetch('/api/stats')
    ]);

    // 统计
    document.getElementById('stat-my-high').textContent = stats.myHigh;
    document.getElementById('stat-my-overdue').textContent = stats.myOverdue;
    document.getElementById('stat-my-done').textContent = stats.myDone;

    // 列表
    renderMyTodoList(todos);
    renderMyDoneList(done);
}

function renderMyTodoList(todos) {
    const container = document.getElementById('my-todo-list');
    if (!todos.length) {
        container.innerHTML = `<div class="empty-state"><div class="empty-icon">📭</div><p>暂无待处理的 Ticket</p></div>`;
        return;
    }
    container.innerHTML = todos.map(t => renderTicketItem(t, 'completer-todo')).join('');
}

function renderMyDoneList(done) {
    const container = document.getElementById('my-done-list');
    if (!done.length) {
        container.innerHTML = `<div class="empty-state"><div class="empty-icon">📭</div><p>暂无已完成的 Ticket</p></div>`;
        return;
    }
    container.innerHTML = done.map(t => renderTicketItem(t, 'completer-done')).join('');
}

// === 渲染 Ticket Item ===
function renderTicketItem(ticket, context) {
    const priorityClass = ticket.priority || 'medium';
    const overdue = isOverdue(ticket);

    let actionsHtml = '';
    if (context === 'dispatcher-pending') {
        actionsHtml = `
            <div class="ticket-actions">
                <button class="btn btn-primary btn-sm" onclick="event.stopPropagation(); openDispatchModal(${ticket.id})">调度</button>
            </div>`;
    } else if (context === 'completer-todo') {
        if (ticket.status === 'assigned') {
            actionsHtml = `
                <div class="ticket-actions">
                    <button class="btn btn-primary btn-sm" onclick="event.stopPropagation(); startWorking(${ticket.id})">开始处理</button>
                </div>`;
        } else if (ticket.status === 'doing') {
            actionsHtml = `
                <div class="ticket-actions">
                    <button class="btn btn-success btn-sm" onclick="event.stopPropagation(); completeTicket(${ticket.id})">标记完成</button>
                </div>`;
        }
    }

    const overdueBadge = overdue ? '<span style="color: var(--danger); font-weight: 600;">逾期!</span>' : '';
    const assigneeName = ticket.assignee_name ? escapeHtml(ticket.assignee_name) : '';

    return `
        <div class="ticket-item" onclick="openTicketDetail(${ticket.id})">
            <div class="ticket-priority ${priorityClass}"></div>
            <div class="ticket-info">
                <div class="ticket-title">${escapeHtml(ticket.title)} ${overdueBadge}</div>
                <div class="ticket-meta">
                    <span>🎯 ${PRIORITY_LABELS[ticket.priority]}</span>
                    ${assigneeName ? `<span>👤 ${assigneeName}</span>` : ''}
                    ${ticket.due_date ? `<span>📅 ${ticket.due_date}</span>` : ''}
                    <span>🕐 ${formatDate(ticket.created_at)}</span>
                </div>
            </div>
            <span class="ticket-status ${ticket.status}">${STATUS_LABELS[ticket.status]}</span>
            ${actionsHtml}
        </div>`;
}

// === 提交者: 创建 Ticket ===
async function createTicket(event) {
    event.preventDefault();

    const title = document.getElementById('ticket-title').value.trim();
    const desc = document.getElementById('ticket-desc').value.trim();
    const priority = document.getElementById('ticket-priority').value;
    const dueDate = document.getElementById('ticket-due').value;

    if (!title) {
        showToast('请填写 Ticket 标题', 'error');
        return;
    }

    try {
        await apiFetch('/api/tickets', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, description: desc, priority, dueDate })
        });

        document.getElementById('create-ticket-form').reset();
        document.getElementById('ticket-priority').value = 'medium';
        await renderAll();
        showToast('Ticket 提交成功！', 'success');
    } catch (e) {
        showToast(e.message, 'error');
    }
}

// === 调度者: 打开调度弹窗 ===
async function openDispatchModal(ticketId) {
    try {
        // 加载完成者列表
        completersList = await apiFetch('/api/users/completers');
        const assigneeSelect = document.getElementById('dispatch-assignee');
        assigneeSelect.innerHTML = '<option value="">请选择完成者</option>' +
            completersList.map(c => `<option value="${c.id}">${escapeHtml(c.display)}</option>`).join('');

        // 加载 ticket 信息
        const ticket = await apiFetch(`/api/tickets/${ticketId}`);
        document.getElementById('dispatch-ticket-id').value = ticket.id;
        document.getElementById('dispatch-priority').value = ticket.priority;
        document.getElementById('dispatch-due').value = ticket.due_date || '';
        document.getElementById('dispatch-note').value = '';
        assigneeSelect.value = ticket.assignee_id || '';

        document.getElementById('dispatch-ticket-info').innerHTML = `
            <h4>${escapeHtml(ticket.title)}</h4>
            <p>${ticket.description ? escapeHtml(ticket.description) : '无描述'}</p>
        `;

        document.getElementById('dispatch-modal').classList.add('active');
    } catch (e) {
        showToast('加载失败: ' + e.message, 'error');
    }
}

function closeDispatchModal() {
    document.getElementById('dispatch-modal').classList.remove('active');
}

// === 调度者: 提交调度 ===
async function submitDispatch(event) {
    event.preventDefault();

    const ticketId = document.getElementById('dispatch-ticket-id').value;
    const priority = document.getElementById('dispatch-priority').value;
    const assigneeId = document.getElementById('dispatch-assignee').value;
    const dueDate = document.getElementById('dispatch-due').value;
    const note = document.getElementById('dispatch-note').value.trim();

    if (!assigneeId) {
        showToast('请选择完成者', 'error');
        return;
    }

    try {
        await apiFetch(`/api/tickets/${ticketId}/dispatch`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ priority, assigneeId, dueDate, dispatchNote: note })
        });

        closeDispatchModal();
        await renderAll();
        showToast('Ticket 调度成功！', 'success');
    } catch (e) {
        showToast(e.message, 'warning');
        closeDispatchModal();
    }
}

// === 完成者: 开始处理 ===
async function startWorking(ticketId) {
    try {
        await apiFetch(`/api/tickets/${ticketId}/start`, { method: 'PATCH' });
        await renderAll();
        showToast('已开始处理', 'info');
    } catch (e) {
        showToast(e.message, 'warning');
    }
}

// === 完成者: 完成 Ticket ===
async function completeTicket(ticketId) {
    try {
        await apiFetch(`/api/tickets/${ticketId}/complete`, { method: 'PATCH' });
        await renderAll();
        showToast('Ticket 已完成！', 'success');
    } catch (e) {
        showToast(e.message, 'warning');
    }
}

// === Ticket 详情弹窗 ===
async function openTicketDetail(ticketId) {
    try {
        const ticket = await apiFetch(`/api/tickets/${ticketId}`);

        const flowSteps = ['submitted', 'assigned', 'doing', 'done'];
        const currentIdx = flowSteps.indexOf(ticket.status);
        const flowHtml = flowSteps.map((step, i) => {
            let cls = 'pending';
            if (i < currentIdx) cls = 'completed';
            else if (i === currentIdx) cls = 'current';
            const arrow = i < flowSteps.length - 1 ? '<span class="flow-arrow">→</span>' : '';
            return `<span class="flow-step ${cls}">${STATUS_LABELS[step]}</span>${arrow}`;
        }).join('');

        const body = document.getElementById('modal-body');
        body.innerHTML = `
            <div class="detail-field">
                <div class="detail-label">标题</div>
                <div class="detail-value">${escapeHtml(ticket.title)}</div>
            </div>
            ${ticket.description ? `<div class="detail-field"><div class="detail-label">描述</div><div class="detail-value">${escapeHtml(ticket.description)}</div></div>` : ''}
            <div class="detail-field">
                <div class="detail-label">状态流转</div>
                <div class="detail-flow">${flowHtml}</div>
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
                <div class="detail-field">
                    <div class="detail-label">优先级</div>
                    <div class="detail-value">🎯 ${PRIORITY_LABELS[ticket.priority]}</div>
                </div>
                <div class="detail-field">
                    <div class="detail-label">当前状态</div>
                    <div class="detail-value"><span class="ticket-status ${ticket.status}">${STATUS_LABELS[ticket.status]}</span></div>
                </div>
                <div class="detail-field">
                    <div class="detail-label">提交者</div>
                    <div class="detail-value">👤 ${escapeHtml(ticket.submitter_name)}</div>
                </div>
                <div class="detail-field">
                    <div class="detail-label">完成者</div>
                    <div class="detail-value">👤 ${ticket.assignee_name ? escapeHtml(ticket.assignee_name) : '未指派'}</div>
                </div>
                <div class="detail-field">
                    <div class="detail-label">截止日期</div>
                    <div class="detail-value">${ticket.due_date ? '📅 ' + ticket.due_date + (isOverdue(ticket) ? ' <span style="color:var(--danger);font-weight:600;">（已逾期）</span>' : '') : '未设置'}</div>
                </div>
                <div class="detail-field">
                    <div class="detail-label">创建时间</div>
                    <div class="detail-value">🕐 ${formatDate(ticket.created_at)}</div>
                </div>
            </div>
            ${ticket.dispatch_note ? `<div class="detail-field"><div class="detail-label">调度备注</div><div class="detail-value">${escapeHtml(ticket.dispatch_note)}</div></div>` : ''}
            ${ticket.completed_at ? `<div class="detail-field"><div class="detail-label">完成时间</div><div class="detail-value">🕐 ${formatDate(ticket.completed_at)}</div></div>` : ''}
        `;

        document.getElementById('modal-title').textContent = `Ticket #${ticket.id}`;
        document.getElementById('ticket-modal').classList.add('active');
    } catch (e) {
        showToast('加载详情失败: ' + e.message, 'error');
    }
}

function closeModal() {
    document.getElementById('ticket-modal').classList.remove('active');
}

function closeModalOutside(event) {
    if (event.target.classList.contains('modal')) {
        event.target.classList.remove('active');
    }
}

// === Toast 通知 ===
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 3000);
}

// --- Start ---
document.addEventListener('DOMContentLoaded', init);
