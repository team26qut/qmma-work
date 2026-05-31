import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';

export default function Profile() {
    const { user, login } = useAuth();
    const { darkMode, toggleDarkMode } = useTheme();

    const [form, setForm] = useState({
        firstName: '',
        lastName: '',
        username: '',
        email: '',
        dob: '',
        phone: '',
    });
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (user) {
            setForm({
                firstName: user.firstName || '',
                lastName: user.lastName || '',
                username: user.username || '',
                email: user.email || '',
                dob: user.dob || '',
                phone: user.phone || user.mobile || '',
            });
        }
    }, [user]);

    const update = (field) => (e) => {
        setForm((prev) => ({ ...prev, [field]: e.target.value }));
        setSuccess(null);
    };

    const handleSave = async () => {
        setError(null);
        setSuccess(null);
        setLoading(true);

        try {
            const res = await fetch('/api/user/update', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    userId: user.userId,
                    firstName: form.firstName,
                    lastName: form.lastName,
                    username: form.username,
                    email: form.email,
                    dob: form.dob || null,
                    phone: form.phone || null,
                }),
            });

            const data = await res.json();

            if (!res.ok || data.error) {
                setError(data.msg || data.message || 'Update failed');
                return;
            }

            // Update the auth context with new values
            login({ ...user, ...form });
            setSuccess('Profile updated successfully');
        } catch (err) {
            setError('Network error — is the server running?');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="page">
            <div className="page-header">
                <h1>Edit Profile</h1>

                <div className="toggle-switch">
                    <span>Light</span>

                    <label className="switch">
                        <input
                            id="themeToggle"
                            type="checkbox"
                            checked={darkMode}
                            onChange={toggleDarkMode}
                        />
                        <span className="slider"></span>
                    </label>

                    <span>Dark</span>
                </div>
            </div>
            <div className="card">
                <div className="form-row">
                    <div className="form-group">
                        <label htmlFor="profFirstName">First Name</label>
                        <input
                            id="profFirstName"
                            type="text"
                            value={form.firstName}
                            onChange={update('firstName')}
                            autoComplete="given-name"
                        />
                    </div>
                    <div className="form-group">
                        <label htmlFor="profLastName">Last Name</label>
                        <input
                            id="profLastName"
                            type="text"
                            value={form.lastName}
                            onChange={update('lastName')}
                            autoComplete="family-name"
                        />
                    </div>
                </div>
                <div className="form-group">
                    <label htmlFor="profUsername">Username</label>
                    <input
                        id="profUsername"
                        type="text"
                        value={form.username}
                        onChange={update('username')}
                        autoComplete="username"
                    />
                </div>
                <div className="form-group">
                    <label htmlFor="profEmail">Email</label>
                    <input
                        id="profEmail"
                        type="email"
                        value={form.email}
                        onChange={update('email')}
                        autoComplete="email"
                    />
                </div>
                <div className="form-row">
                    <div className="form-group">
                        <label htmlFor="profDob">Date of Birth</label>
                        <input
                            id="profDob"
                            type="date"
                            value={form.dob}
                            onChange={update('dob')}
                            autoComplete="bday"
                        />
                    </div>
                    <div className="form-group">
                        <label htmlFor="profPhone">Phone</label>
                        <input
                            id="profPhone"
                            type="tel"
                            value={form.phone}
                            onChange={update('phone')}
                            placeholder="0400 000 000"
                            autoComplete="tel"
                        />
                    </div>
                </div>
                {error && <p className="error-text">{error}</p>}
                {success && <p className="success-text">{success}</p>}
                <button
                    onClick={handleSave}
                    disabled={loading}
                    className="btn-primary"
                >
                    {loading ? 'Saving…' : 'Save Changes'}
                </button>
            </div>
        </div>
    );
}
