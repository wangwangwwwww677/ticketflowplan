// =============================================
// TicketFlow - 轻量 Ticket 流转系统
// =============================================

// --- State ---
let currentRole = null;
let tickets = [];
let ticketIdCounter = 0;

// --- Role Labels ---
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

// --- Init ---
function init() {
    loadFromStorage();
    // 如果没有数据，添加示例数据
    if (tickets.length === 0) {
        createSampleData();
    }
    renderAll();
}

function createSampleData() {
    const now = Date.now();
    tickets = [
        {
            id: ++ticketIdCounter,
            title: '会议室投影仪坏了',
            description: '3楼大会议室的投影仪无法正常开机，指示灯闪烁红灯。',
            priority: 'high',
            status: 'submitted',
            submitter: '提交者',
            assignee: '',
            dueDate: getTodayStr(),
            dispatchNote: '',
            createdAt: now - 86400000,
            updatedAt: now - 86400000,
            completedAt: null
        },
        {
            id: ++ticketIdCounter,
            title: 'VPN 连接不稳定',
            description: '近期远程办公时 VPN 频繁断连，影响正常工作。',
            priority: 'medium',
            status: 'assigned',
            submitter: '提交者',
            assignee: '完成者 A',
            dueDate: getFutureDateStr(2),
            dispatchNote: '优先处理，影响多人远程办公',
            createdAt: now - 172800000,
            updatedAt: now - 86400000,
            completedAt: null
        },
        {
            id: ++ticketIdCounter,
            title: '办公区空调温度异常',
            description: '5楼办公区空调制冷效果差，室温偏高。',
            priority: 'low',
            status: 'doing',
            submitter: '提交者',
            assignee: '完成者 B',
            dueDate: getFutureDateStr(5),
            dispatchNote: '',
            createdAt: now - 259200000,
            updatedAt: now - 43200000,
            completedAt: null
        }
    ];
    saveToStorage();
}

// --- Storage ---
function saveToStorage() {
    localStorage.setItem('ticketflow_tickets', JSON.stringify(tickets));
    localStorage.setItem('ticketflow_counter', ticketIdCounter.toString());
}

function loadFromStorage() {
    try {
        const saved = localStorage.getItem('ticketflow_tickets');
        if (saved) tickets = JSON.parse(saved);
        const counter = localStorage.getItem('ticketflow_counter');
        if (counter) ticketIdCounter = parseInt(counter);
    } catch (e) {
        tickets = [];
        ticketIdCounter = 0;
    }
}

// --- Utility ---
function getTodayStr() {
    return new Date().toISOString().split('T')[0];
}

function getFutureDateStr(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().split('T')[0];
}

function formatDate(ts) {
    const d = new Date(ts);
    const month = (d.getMonth() + 1).toString().padStart(2, '0');
    const day = d.getDate().toString().padStart(2, '0');
    const hour = d.getHours().toString().padStart(2, '0');
    const min = d.getMinutes().toString().padStart(2, '0');
    return `${month}-${day} ${hour}:${min}`;
}

function isOverdue(ticket) {
    if (!ticket.dueDate || ticket.status === 'done') return false;
    return new Date(ticket.dueDate) < new Date(getTodayStr());
}

function isDueToday(ticket) {
    if (!ticket.dueDate || ticket.status === 'done') return false;
    return ticket.dueDate === getTodayStr();
}

// --- Login ---
function loginAs(role) {
    currentRole = role;
    document.getElementById('login-page').classList.remove('active');
    document.getElementById('app-page').classList.add('active');
    updateRoleBadge();
    switchRole(role);
}

function logout() {
    currentRole = null;
    document.getElementById('app-page').classList.remove('active');
    document.getElementById('login-page').classList.add('active');
}

function updateRoleBadge() {
    const badge = document.getElementById('current-role-badge');
    badge.textContent = ROLE_LABELS[currentRole];
    badge.className = `role-badge role-${currentRole}`;
}

// --- Role Switch ---
function switchRole(role) {
    currentRole = role;
    updateRoleBadge();

    // 更新 tab 高亮
    document.querySelectorAll('.tab').forEach(tab => {
        tab.classList.toggle('active', tab.dataset.role === role);
    });

    // 切换工作台
    document.querySelectorAll('.workbench').forEach(wb => {
        wb.classList.remove('active');
    });
    document.getElementById(`workbench-${role}`).classList.add('active');

    renderAll();
}

// --- Render All ---
function renderAll() {
    renderSubmitterWorkbench();
    renderDispatcherWorkbench();
    renderCompleterWorkbench();
}

// === 提交者工作台 ===
function renderSubmitterWorkbench() {
    renderMyTicketsList();
}

let myTicketsFilter = 'all';

function filterMyTickets(filter) {
    myTicketsFilter = filter;
    document.querySelectorAll('#workbench-submitter .filter-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === filter);
    });
    renderMyTicketsList();
}

function renderMyTicketsList() {
    const container = document.getElementById('my-tickets-list');
    let list = tickets.slice().reverse(); // 最新的在前面

    if (myTicketsFilter !== 'all') {
        list = list.filter(t => t.status === myTicketsFilter);
    }

    if (list.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">📭</div>
                <p>${myTicketsFilter === 'all' ? '暂无 Ticket，提交一个试试' : '暂无' + STATUS_LABELS[myTicketsFilter] + '的 Ticket'}</p>
            </div>
        `;
        return;
    }

    container.innerHTML = list.map(t => renderTicketItem(t, 'submitter')).join('');
}

// === 调度者工作台 ===
function renderDispatcherWorkbench() {
    renderPendingDispatchList();
    renderDispatchedList();
    updateDispatcherStats();
}

let dispatchedFilter = 'all';

function filterDispatchedTickets(filter) {
    dispatchedFilter = filter;
    document.querySelectorAll('#workbench-dispatcher .filter-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === filter);
    });
    renderDispatchedList();
}

function renderPendingDispatchList() {
    const container = document.getElementById('pending-dispatch-list');
    const pending = tickets.filter(t => t.status === 'submitted').reverse();

    if (pending.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">📭</div>
                <p>暂无待调度的 Ticket</p>
            </div>
        `;
        return;
    }

    container.innerHTML = pending.map(t => renderTicketItem(t, 'dispatcher-pending')).join('');
}

function renderDispatchedList() {
    const container = document.getElementById('dispatched-list');
    let list = tickets.filter(t => ['assigned', 'doing', 'done'].includes(t.status)).reverse();

    if (dispatchedFilter !== 'all') {
        list = list.filter(t => t.status === dispatchedFilter);
    }

    if (list.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">📭</div>
                <p>暂无已调度的 Ticket</p>
            </div>
        `;
        return;
    }

    container.innerHTML = list.map(t => renderTicketItem(t, 'dispatcher')).join('');
}

function updateDispatcherStats() {
    const pending = tickets.filter(t => t.status === 'submitted');
    const highPending = pending.filter(t => t.priority === 'high').length;
    const dueToday = tickets.filter(t => isDueToday(t) && t.status !== 'done' && t.status !== 'submitted').length;

    document.getElementById('stat-high-pending').textContent = highPending;
    document.getElementById('stat-due-today').textContent = dueToday;
    document.getElementById('stat-total-pending').textContent = pending.length;
}

// === 完成者工作台 ===
function renderCompleterWorkbench() {
    renderMyTodoList();
    renderMyDoneList();
    updateCompleterStats();
}

function renderMyTodoList() {
    const container = document.getElementById('my-todo-list');
    // 完成者看到指派给自己且未完成的
    const myTodos = tickets.filter(t =>
        (t.status === 'assigned' || t.status === 'doing') &&
        t.assignee
    ).reverse();

    if (myTodos.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">📭</div>
                <p>暂无待处理的 Ticket</p>
            </div>
        `;
        return;
    }

    container.innerHTML = myTodos.map(t => renderTicketItem(t, 'completer-todo')).join('');
}

function renderMyDoneList() {
    const container = document.getElementById('my-done-list');
    const myDone = tickets.filter(t =>
        t.status === 'done' && t.assignee
    ).reverse();

    if (myDone.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">📭</div>
                <p>暂无已完成的 Ticket</p>
            </div>
        `;
        return;
    }

    container.innerHTML = myDone.map(t => renderTicketItem(t, 'completer-done')).join('');
}

function updateCompleterStats() {
    const myTodos = tickets.filter(t =>
        (t.status === 'assigned' || t.status === 'doing') && t.assignee
    );
    const highTodos = myTodos.filter(t => t.priority === 'high').length;
    const overdueTodos = myTodos.filter(t => isOverdue(t)).length;
    const myDone = tickets.filter(t => t.status === 'done' && t.assignee).length;

    document.getElementById('stat-my-high').textContent = highTodos;
    document.getElementById('stat-my-overdue').textContent = overdueTodos;
    document.getElementById('stat-my-done').textContent = myDone;
}

// === 渲染单个 Ticket Item ===
function renderTicketItem(ticket, context) {
    const priorityClass = ticket.priority;
    const overdue = isOverdue(ticket);

    let actionsHtml = '';
    if (context === 'dispatcher-pending') {
        actionsHtml = `
            <div class="ticket-actions">
                <button class="btn btn-primary btn-sm" onclick="event.stopPropagation(); openDispatchModal(${ticket.id})">调度</button>
            </div>
        `;
    } else if (context === 'completer-todo') {
        if (ticket.status === 'assigned') {
            actionsHtml = `
                <div class="ticket-actions">
                    <button class="btn btn-primary btn-sm" onclick="event.stopPropagation(); startWorking(${ticket.id})">开始处理</button>
                </div>
            `;
        } else if (ticket.status === 'doing') {
            actionsHtml = `
                <div class="ticket-actions">
                    <button class="btn btn-success btn-sm" onclick="event.stopPropagation(); completeTicket(${ticket.id})">标记完成</button>
                </div>
            `;
        }
    }

    const overdueBadge = overdue ? '<span style="color: var(--danger); font-weight: 600;">逾期!</span>' : '';

    return `
        <div class="ticket-item" onclick="openTicketDetail(${ticket.id})">
            <div class="ticket-priority ${priorityClass}"></div>
            <div class="ticket-info">
                <div class="ticket-title">${escapeHtml(ticket.title)} ${overdueBadge}</div>
                <div class="ticket-meta">
                    <span>🎯 ${PRIORITY_LABELS[ticket.priority]}</span>
                    ${ticket.assignee ? `<span>👤 ${escapeHtml(ticket.assignee)}</span>` : ''}
                    ${ticket.dueDate ? `<span>📅 ${ticket.dueDate}</span>` : ''}
                    <span>🕐 ${formatDate(ticket.createdAt)}</span>
                </div>
            </div>
            <span class="ticket-status ${ticket.status}">${STATUS_LABELS[ticket.status]}</span>
            ${actionsHtml}
        </div>
    `;
}

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// === 提交者: 创建 Ticket ===
function createTicket(event) {
    event.preventDefault();

    if (currentRole !== 'submitter') {
        showToast('只有提交者可以创建 Ticket', 'error');
        return;
    }

    const title = document.getElementById('ticket-title').value.trim();
    const desc = document.getElementById('ticket-desc').value.trim();
    const priority = document.getElementById('ticket-priority').value;
    const dueDate = document.getElementById('ticket-due').value;

    if (!title) {
        showToast('请填写 Ticket 标题', 'error');
        return;
    }

    const ticket = {
        id: ++ticketIdCounter,
        title,
        description: desc,
        priority,
        status: 'submitted',
        submitter: ROLE_LABELS.submitter,
        assignee: '',
        dueDate,
        dispatchNote: '',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        completedAt: null
    };

    tickets.push(ticket);
    saveToStorage();

    // 重置表单
    document.getElementById('create-ticket-form').reset();
    document.getElementById('ticket-priority').value = 'medium';

    renderAll();
    showToast('Ticket 提交成功！', 'success');
}

// === 调度者: 打开调度弹窗 ===
function openDispatchModal(ticketId) {
    if (currentRole !== 'dispatcher') {
        showToast('只有调度者可以调度 Ticket', 'error');
        return;
    }

    const ticket = tickets.find(t => t.id === ticketId);
    if (!ticket) return;

    document.getElementById('dispatch-ticket-id').value = ticket.id;
    document.getElementById('dispatch-priority').value = ticket.priority;
    document.getElementById('dispatch-due').value = ticket.dueDate || '';
    document.getElementById('dispatch-note').value = '';
    document.getElementById('dispatch-assignee').value = ticket.assignee || '';

    document.getElementById('dispatch-ticket-info').innerHTML = `
        <h4>${escapeHtml(ticket.title)}</h4>
        <p>${ticket.description ? escapeHtml(ticket.description) : '无描述'}</p>
    `;

    document.getElementById('dispatch-modal').classList.add('active');
}

function closeDispatchModal() {
    document.getElementById('dispatch-modal').classList.remove('active');
}

// === 调度者: 提交调度 ===
function submitDispatch(event) {
    event.preventDefault();

    if (currentRole !== 'dispatcher') {
        showToast('只有调度者可以调度 Ticket', 'error');
        return;
    }

    const ticketId = parseInt(document.getElementById('dispatch-ticket-id').value);
    const priority = document.getElementById('dispatch-priority').value;
    const assignee = document.getElementById('dispatch-assignee').value;
    const dueDate = document.getElementById('dispatch-due').value;
    const note = document.getElementById('dispatch-note').value.trim();

    if (!assignee) {
        showToast('请选择完成者', 'error');
        return;
    }

    const ticket = tickets.find(t => t.id === ticketId);
    if (!ticket) return;

    // MVP 规则：只有 submitted 状态可以调度
    if (ticket.status !== 'submitted') {
        showToast(`该 Ticket 当前状态为"${STATUS_LABELS[ticket.status]}"，无法调度。只有"待调度"状态的 Ticket 才能进行调度。`, 'warning');
        closeDispatchModal();
        return;
    }

    ticket.priority = priority;
    ticket.assignee = assignee;
    ticket.dueDate = dueDate;
    ticket.dispatchNote = note;
    ticket.status = 'assigned';
    ticket.updatedAt = Date.now();

    saveToStorage();
    closeDispatchModal();
    renderAll();
    showToast(`Ticket #${ticket.id} 已成功调度给 ${assignee}`, 'success');
}

// === 完成者: 开始处理 ===
function startWorking(ticketId) {
    if (currentRole !== 'completer') {
        showToast('只有完成者可以处理 Ticket', 'error');
        return;
    }

    const ticket = tickets.find(t => t.id === ticketId);
    if (!ticket) return;

    // MVP 规则：只有 assigned 状态可以开始处理
    if (ticket.status !== 'assigned') {
        showToast(`该 Ticket 当前状态为"${STATUS_LABELS[ticket.status]}"，无法开始处理。只有"已指派"状态的 Ticket 才能开始处理。`, 'warning');
        return;
    }

    ticket.status = 'doing';
    ticket.updatedAt = Date.now();
    saveToStorage();
    renderAll();
    showToast(`Ticket #${ticket.id} 开始处理`, 'info');
}

// === 完成者: 完成 Ticket ===
function completeTicket(ticketId) {
    if (currentRole !== 'completer') {
        showToast('只有完成者可以完成 Ticket', 'error');
        return;
    }

    const ticket = tickets.find(t => t.id === ticketId);
    if (!ticket) return;

    // MVP 规则：只有 doing 状态可以完成
    if (ticket.status !== 'doing') {
        showToast(`该 Ticket 当前状态为"${STATUS_LABELS[ticket.status]}"，无法标记完成。只有"处理中"状态的 Ticket 才能标记完成。`, 'warning');
        return;
    }

    ticket.status = 'done';
    ticket.completedAt = Date.now();
    ticket.updatedAt = Date.now();
    saveToStorage();
    renderAll();
    showToast(`Ticket #${ticket.id} 已完成！`, 'success');
}

// === Ticket 详情弹窗 ===
function openTicketDetail(ticketId) {
    const ticket = tickets.find(t => t.id === ticketId);
    if (!ticket) return;

    // 状态流转可视化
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
        ${ticket.description ? `
        <div class="detail-field">
            <div class="detail-label">描述</div>
            <div class="detail-value">${escapeHtml(ticket.description)}</div>
        </div>` : ''}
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
                <div class="detail-value">👤 ${escapeHtml(ticket.submitter)}</div>
            </div>
            <div class="detail-field">
                <div class="detail-label">完成者</div>
                <div class="detail-value">👤 ${ticket.assignee ? escapeHtml(ticket.assignee) : '未指派'}</div>
            </div>
            <div class="detail-field">
                <div class="detail-label">截止日期</div>
                <div class="detail-value">${ticket.dueDate ? '📅 ' + ticket.dueDate + (isOverdue(ticket) ? ' <span style="color: var(--danger); font-weight: 600;">（已逾期）</span>' : '') : '未设置'}</div>
            </div>
            <div class="detail-field">
                <div class="detail-label">创建时间</div>
                <div class="detail-value">🕐 ${formatDate(ticket.createdAt)}</div>
            </div>
        </div>
        ${ticket.dispatchNote ? `
        <div class="detail-field">
            <div class="detail-label">调度备注</div>
            <div class="detail-value">${escapeHtml(ticket.dispatchNote)}</div>
        </div>` : ''}
        ${ticket.completedAt ? `
        <div class="detail-field">
            <div class="detail-label">完成时间</div>
            <div class="detail-value">🕐 ${formatDate(ticket.completedAt)}</div>
        </div>` : ''}
    `;

    document.getElementById('modal-title').textContent = `Ticket #${ticket.id}`;
    document.getElementById('ticket-modal').classList.add('active');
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
        if (toast.parentNode) {
            toast.parentNode.removeChild(toast);
        }
    }, 3000);
}

// === MVP 规则验证辅助 ===
// 所有状态变更都在对应操作函数中进行了规则检查：
// - 调度：仅 submitted → assigned
// - 开始处理：仅 assigned → doing
// - 完成：仅 doing → done
// 非法操作会弹出明确的错误提示

// --- Start ---
document.addEventListener('DOMContentLoaded', init);
