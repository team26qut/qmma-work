import { useState, useEffect } from 'react';

const EMPTY_FORM = {
    firstName: '',
    lastName: '',
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
    dob: '',
};

const ROLES = ['Guest', 'User', 'Admin', 'Developer'];

// ───── API helpers ─────

async function api(path, body = {}) {
    const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
    });
    return res.json();
}

// ───── Modal ─────

function Modal({ open, onClose, title, children }) {
    if (!open) return null;
    return (
        <div className="modal-backdrop" onClick={onClose}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h2>{title}</h2>
                    <button className="modal-close" onClick={onClose}>✕</button>
                </div>
                {children}
            </div>
        </div>
    );
}

// ───── Confirm Dialog ─────

function ConfirmDialog({ open, message, onConfirm, onCancel }) {
    if (!open) return null;
    return (
        <div className="modal-backdrop" onClick={onCancel}>
            <div className="modal-content modal-sm" onClick={(e) => e.stopPropagation()}>
                <p style={{ marginBottom: '1.25rem' }}>{message}</p>
                <div className="modal-actions">
                    <button className="btn-secondary" onClick={onCancel}>Cancel</button>
                    <button className="btn-danger" onClick={onConfirm}>Confirm</button>
                </div>
            </div>
        </div>
    );
}

// ───── Add User Form (inside modal) ─────

function AddUserForm({ onSuccess }) {
    const [form, setForm] = useState({ ...EMPTY_FORM });
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const [loading, setLoading] = useState(false);

    const update = (field) => (e) => {
        setForm((p) => ({ ...p, [field]: e.target.value }));
        setSuccess(null);
    };

    const handleSubmit = async () => {
        setError(null);
        setSuccess(null);

        if (!form.firstName || !form.lastName || !form.email || !form.password) {
            setError('First name, last name, email, and password are required');
            return;
        }
        if (form.password !== form.confirmPassword) {
            setError('Passwords do not match');
            return;
        }

        setLoading(true);
        try {
            const data = await api('/api/user/register', {
                firstName: form.firstName,
                lastName: form.lastName,
                username: form.username || form.email,
                email: form.email,
                password: form.password,
                dob: form.dob || null,
            });

            if (data.error || data.resCode >= 400) {
                setError(data.msg || data.message || 'Registration failed');
                return;
            }

            setSuccess(`User "${form.firstName} ${form.lastName}" created`);
            setForm({ ...EMPTY_FORM });
            onSuccess?.();
        } catch {
            setError('Network error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div>
            <div className="form-row">
                <div className="form-group">
                    <label>First Name</label>
                    <input value={form.firstName} onChange={update('firstName')} placeholder="John" />
                </div>
                <div className="form-group">
                    <label>Last Name</label>
                    <input value={form.lastName} onChange={update('lastName')} placeholder="Doe" />
                </div>
            </div>
            <div className="form-group">
                <label>Username</label>
                <input value={form.username} onChange={update('username')} placeholder="johndoe" />
            </div>
            <div className="form-group">
                <label>Email</label>
                <input type="email" value={form.email} onChange={update('email')} placeholder="you@example.com" />
            </div>
            {/*<div className="form-group">*/}
            {/*    <label>Date of Birth</label>*/}
            {/*    <input type="date" value={form.dob} onChange={update('dob')} />*/}
            {/*</div>*/}
            <div className="form-row">
                <div className="form-group">
                    <label>Password</label>
                    <input type="password" value={form.password} onChange={update('password')} placeholder="••••••••" />
                </div>
                <div className="form-group">
                    <label>Confirm Password</label>
                    <input type="password" value={form.confirmPassword} onChange={update('confirmPassword')} placeholder="••••••••" />
                </div>
            </div>
            {error && <p className="error-text">{error}</p>}
            {success && <p className="success-text">{success}</p>}
            <button onClick={handleSubmit} disabled={loading} className="btn-primary">
                {loading ? 'Creating…' : 'Create User'}
            </button>
        </div>
    );
}

// ───── User Row (expanded) ─────

function UserDetail({ u, onRefresh }) {
    const userId = u.uuid || u.userId || u.id;
    const currentRole = (() => {
        let r = u.roles;
        if (typeof r === 'string') {
            try { r = JSON.parse(r); } catch { r = [r]; }
        }
        if (Array.isArray(r)) return r[0] || 'User';
        return 'User';
    })();

    const isBanned = u.accessLevel === -1;

    const [form, setForm] = useState({
        firstName: u.firstName || '',
        lastName: u.lastName || '',
        username: u.username || '',
        email: u.email || '',
        dob: u.dob || '',
        phone: u.phone || u.mobile || '',
        role: currentRole,
    });
    const [newPassword, setNewPassword] = useState('');
    const [feedback, setFeedback] = useState(null);
    const [loading, setLoading] = useState(false);
    const [confirm, setConfirm] = useState(null); // { action, message }

    const update = (field) => (e) => {
        setForm((p) => ({ ...p, [field]: e.target.value }));
        setFeedback(null);
    };

    const handleSave = async () => {
        setFeedback(null);
        setLoading(true);
        try {
            const payload = {
                userId,
                firstName: form.firstName,
                lastName: form.lastName,
                username: form.username,
                email: form.email,
                dob: form.dob || null,
                phone: form.phone || null,
                roles: JSON.stringify([form.role]),
            };
            const data = await api('/api/user/update', payload);
            if (data.error) {
                setFeedback({ type: 'error', msg: data.msg || 'Update failed' });
            } else {
                setFeedback({ type: 'success', msg: 'User updated' });
                onRefresh?.();
            }
        } catch {
            setFeedback({ type: 'error', msg: 'Network error' });
        } finally {
            setLoading(false);
        }
    };

    const handleResetPassword = async () => {
        if (!newPassword) {
            setFeedback({ type: 'error', msg: 'Enter a new password' });
            return;
        }
        setLoading(true);
        try {
            const data = await api('/api/user/resetPassword', { userId, newPassword });
            if (data.error) {
                setFeedback({ type: 'error', msg: data.msg || 'Reset failed' });
            } else {
                setFeedback({ type: 'success', msg: 'Password reset' });
                setNewPassword('');
            }
        } catch {
            setFeedback({ type: 'error', msg: 'Network error' });
        } finally {
            setLoading(false);
        }
    };

    const handleBanToggle = async () => {
        setLoading(true);
        try {
            const endpoint = isBanned ? '/api/user/unban' : '/api/user/ban';
            const data = await api(endpoint, { userId });
            if (data.error) {
                setFeedback({ type: 'error', msg: data.msg || 'Action failed' });
            } else {
                setFeedback({ type: 'success', msg: isBanned ? 'User unbanned' : 'User banned' });
                onRefresh?.();
            }
        } catch {
            setFeedback({ type: 'error', msg: 'Network error' });
        } finally {
            setLoading(false);
            setConfirm(null);
        }
    };

    const handleDelete = async () => {
        setLoading(true);
        try {
            const data = await api('/api/user/delete', { userId });
            if (data.error) {
                setFeedback({ type: 'error', msg: data.msg || 'Delete failed' });
            } else {
                onRefresh?.();
            }
        } catch {
            setFeedback({ type: 'error', msg: 'Network error' });
        } finally {
            setLoading(false);
            setConfirm(null);
        }
    };

    return (
        <div className="user-detail">
            <div className="form-row">
                <div className="form-group">
                    <label>First Name</label>
                    <input value={form.firstName} onChange={update('firstName')} />
                </div>
                <div className="form-group">
                    <label>Last Name</label>
                    <input value={form.lastName} onChange={update('lastName')} />
                </div>
            </div>
            <div className="form-row">
                <div className="form-group">
                    <label>Username</label>
                    <input value={form.username} onChange={update('username')} />
                </div>
                <div className="form-group">
                    <label>Email</label>
                    <input type="email" value={form.email} onChange={update('email')} />
                </div>
            </div>
            <div className="form-row">
                <div className="form-group">
                    <label>Date of Birth</label>
                    <input type="date" value={form.dob} onChange={update('dob')} />
                </div>
                <div className="form-group">
                    <label>Phone</label>
                    <input type="tel" value={form.phone} onChange={update('phone')} />
                </div>
            </div>
            <div className="form-group">
                <label>Role</label>
                <select value={form.role} onChange={update('role')} className="form-select">
                    {ROLES.map((r) => (
                        <option key={r} value={r}>{r}</option>
                    ))}
                </select>
            </div>

            <button onClick={handleSave} disabled={loading} className="btn-primary" style={{ marginBottom: '1rem' }}>
                {loading ? 'Saving…' : 'Save Changes'}
            </button>

            {/* Password reset */}
            <div className="detail-section">
                <label className="detail-section-label">Reset Password</label>
                <div className="inline-action">
                    <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => { setNewPassword(e.target.value); setFeedback(null); }}
                        placeholder="New password"
                    />
                    <button onClick={handleResetPassword} disabled={loading} className="btn-small">
                        Reset
                    </button>
                </div>
            </div>

            {/* Danger zone */}
            <div className="detail-section danger-zone">
                <label className="detail-section-label">Danger Zone</label>
                <div className="danger-actions">
                    <button
                        className={isBanned ? 'btn-small btn-warn' : 'btn-small btn-danger'}
                        onClick={() => setConfirm({
                            action: 'ban',
                            message: isBanned
                                ? `Unban ${form.firstName} ${form.lastName}?`
                                : `Ban ${form.firstName} ${form.lastName}? They will lose access.`,
                        })}
                        disabled={loading}
                    >
                        {isBanned ? 'Unban User' : 'Ban User'}
                    </button>
                    <button
                        className="btn-small btn-danger"
                        onClick={() => setConfirm({
                            action: 'delete',
                            message: `Permanently delete ${form.firstName} ${form.lastName}? This cannot be undone.`,
                        })}
                        disabled={loading}
                    >
                        Delete User
                    </button>
                </div>
            </div>

            {feedback && (
                <p className={feedback.type === 'error' ? 'error-text' : 'success-text'}>
                    {feedback.msg}
                </p>
            )}

            <ConfirmDialog
                open={!!confirm}
                message={confirm?.message}
                onCancel={() => setConfirm(null)}
                onConfirm={() => {
                    if (confirm?.action === 'ban') handleBanToggle();
                    if (confirm?.action === 'delete') handleDelete();
                }}
            />
        </div>
    );
}

// ───── Main Page ─────

export default function UserManagement() {
    const [users, setUsers] = useState([]);
    const [search, setSearch] = useState('');
    const [loadingList, setLoadingList] = useState(true);
    const [expandedId, setExpandedId] = useState(null);
    const [showAddModal, setShowAddModal] = useState(false);

    const fetchUsers = async (query = '') => {
        setLoadingList(true);
        try {
            const data = await api('/api/user/search', { criteria: { search: query } });
            const raw = data?.data || {};
            const users = Array.isArray(raw.users)
                ? raw.users
                : Object.entries(raw).filter(([k]) => !isNaN(Number(k))).map(([, v]) => v);
            setUsers(users);
        } catch {
            setUsers([]);
        } finally {
            setLoadingList(false);
        }
    };

    useEffect(() => { fetchUsers(); }, []);

    const handleSearch = () => fetchUsers(search);

    const toggleExpand = (id) => {
        setExpandedId((prev) => (prev === id ? null : id));
    };

    const getRoleBadge = (roles) => {
        let r = roles;
        if (typeof r === 'string') {
            try { r = JSON.parse(r); } catch { r = [r]; }
        }
        const role = Array.isArray(r) ? r[0] : 'User';
        const cls = role === 'Admin' ? 'badge-admin'
            : role === 'Developer' ? 'badge-developer'
            : role === 'Guest'     ? 'badge-guest'
            : 'badge-user';
        return <span className={`badge ${cls}`}>{role}</span>;
    };

    return (
        <div className="page page-wide">
            <div className="page-header">
                <h1>User Management</h1>
                <button className="btn-primary btn-compact" onClick={() => setShowAddModal(true)}>
                    + Add User
                </button>
            </div>

            {/* Search */}
            <div className="search-bar">
                <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                    placeholder="Search by name, email, username…"
                />
                <button className="btn-small" onClick={handleSearch}>Search</button>
            </div>

            {/* User list */}
            <div className="user-list">
                {loadingList && <p className="text-muted">Loading users…</p>}
                {!loadingList && users.length === 0 && <p className="text-muted">No users found</p>}
                {users.map((u) => {
                    const id = u.uuid || u.userId || u.id;
                    const isBanned = u.accessLevel === -1;
                    const isExpanded = expandedId === id;

                    return (
                        <div key={id} className={`user-card ${isBanned ? 'user-banned' : ''}`}>
                            <div className="user-row" onClick={() => toggleExpand(id)}>
                                <div className="user-info">
                                    <span className="user-name">
                                        {u.firstName} {u.lastName}
                                        {isBanned && <span className="banned-tag">BANNED</span>}
                                    </span>
                                    <span className="user-email">{u.email}</span>
                                </div>
                                <div className="user-meta">
                                    {getRoleBadge(u.roles)}
                                    <span className="expand-icon">{isExpanded ? '▲' : '▼'}</span>
                                </div>
                            </div>
                            {isExpanded && (
                                <UserDetail u={u} onRefresh={() => fetchUsers(search)} />
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Add user modal */}
            <Modal open={showAddModal} onClose={() => setShowAddModal(false)} title="Add New User">
                <AddUserForm onSuccess={() => fetchUsers(search)} />
            </Modal>
        </div>
    );
}
