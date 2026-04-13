import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

export default function Register() {
    const [form, setForm] = useState({
        firstName: '',
        lastName: '',
        username: '',
        email: '',
        password: '',
        confirmPassword: '',
        dob: '',
    });
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const [loading, setLoading] = useState(false);

    const update = (field) => (e) => {
        setForm((prev) => ({ ...prev, [field]: e.target.value }));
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
            const res = await fetch('/api/user/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    firstName: form.firstName,
                    lastName: form.lastName,
                    username: form.username || form.email,
                    email: form.email,
                    password: form.password,
                    dob: form.dob || null,
                }),
            });

            const data = await res.json();

            if (!res.ok || data.error) {
                setError(data.msg || data.message || 'Registration failed');
                return;
            }

            setSuccess(`User "${form.firstName} ${form.lastName}" created successfully`);
            setForm({
                firstName: '',
                lastName: '',
                username: '',
                email: '',
                password: '',
                confirmPassword: '',
                dob: '',
            });
        } catch (err) {
            setError('Network error — is the server running?');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="page">
            <h1>Register</h1>
            <div className="card">
                <div className="form-row">
                    <div className="form-group">
                        <label htmlFor="firstName">First Name</label>
                        <input
                            id="firstName"
                            type="text"
                            value={form.firstName}
                            onChange={update('firstName')}
                            placeholder="John"
                            autoComplete="given-name"
                        />
                    </div>
                    <div className="form-group">
                        <label htmlFor="lastName">Last Name</label>
                        <input
                            id="lastName"
                            type="text"
                            value={form.lastName}
                            onChange={update('lastName')}
                            placeholder="Doe"
                            autoComplete="family-name"
                        />
                    </div>
                </div>
                <div className="form-group">
                    <label htmlFor="username">Username</label>
                    <input
                        id="username"
                        type="text"
                        value={form.username}
                        onChange={update('username')}
                        placeholder="johndoe"
                        autoComplete="username"
                    />
                </div>
                <div className="form-group">
                    <label htmlFor="regEmail">Email</label>
                    <input
                        id="regEmail"
                        type="email"
                        value={form.email}
                        onChange={update('email')}
                        placeholder="you@example.com"
                        autoComplete="email"
                    />
                </div>
                {/*<div className="form-group">*/}
                {/*    <label htmlFor="dob">Date of Birth</label>*/}
                {/*    <input*/}
                {/*        id="dob"*/}
                {/*        type="date"*/}
                {/*        value={form.dob}*/}
                {/*        onChange={update('dob')}*/}
                {/*        autoComplete="bday"*/}
                {/*    />*/}
                {/*</div>*/}
                <div className="form-row">
                    <div className="form-group">
                        <label htmlFor="regPassword">Password</label>
                        <input
                            id="regPassword"
                            type="password"
                            value={form.password}
                            onChange={update('password')}
                            placeholder="••••••••"
                            autoComplete="new-password"
                        />
                    </div>
                    <div className="form-group">
                        <label htmlFor="confirmPassword">Confirm Password</label>
                        <input
                            id="confirmPassword"
                            type="password"
                            value={form.confirmPassword}
                            onChange={update('confirmPassword')}
                            placeholder="••••••••"
                            autoComplete="new-password"
                            onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                        />
                    </div>
                </div>
                {error && <p className="error-text">{error}</p>}
                {success && <p className="success-text">{success}</p>}
                <button
                    onClick={handleSubmit}
                    disabled={loading}
                    className="btn-primary"
                >
                    {loading ? 'Creating account…' : 'Create Account'}
                </button>
            </div>
        </div>
    );
}
