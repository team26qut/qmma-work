import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(false);
    const { login } = useAuth();
    const navigate = useNavigate();

    const handleSubmit = async () => {
        setError(null);
        setLoading(true);

        try {
            const res = await fetch('/api/user/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ username: email, password }),
            });

            const data = await res.json();

            if (!res.ok || data.error) {
                setError(data.msg || data.message || 'Login failed');
                return;
            }

            login(data.data);
            navigate('/artifacts', { replace: true });
        } catch (err) {
            setError('Network error — is the server running?');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="page">
            <h1>Login</h1>
            <div className="card">
                <div className="form-group">
                    <label htmlFor="email">Email</label>
                    <input
                        id="email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        autoComplete="email"
                    />
                </div>
                <div className="form-group">
                    <label htmlFor="password">Password</label>
                    <input
                        id="password"
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        autoComplete="current-password"
                        onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
                    />
                </div>
                {error && <p className="error-text">{error}</p>}
                <button
                    onClick={handleSubmit}
                    disabled={loading}
                    className="btn-primary"
                >
                    {loading ? 'Signing in…' : 'Sign In'}
                </button>
                <p className="form-footer">
                    Don't have an account? <Link to="/register">Register</Link>
                </p>
            </div>
        </div>
    );
}
