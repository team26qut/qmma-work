import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Nav() {
    const { isAuthenticated, user, logout } = useAuth();
    const navigate = useNavigate();

    const handleLogout = async () => {
        try {
            await fetch('/api/user/logout', {
                method: 'POST',
                credentials: 'include',
            });
        } catch {}
        logout();
        navigate('/login', { replace: true });
    };

    return (
        <nav className="nav-bar">
            <div className="nav-brand">QMMA</div>
            <div className="nav-links">
                {!isAuthenticated && (
                    <NavLink to="/login" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>
                        Login
                    </NavLink>
                )}
                {isAuthenticated && (
                    <>
                        <NavLink to="/artifacts" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>
                            Artifacts
                        </NavLink>
                        <NavLink to="/upload" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>
                            Upload
                        </NavLink>
                        <NavLink to="/users" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>
                            Users
                        </NavLink>
                        <NavLink to="/profile" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>
                            {user?.firstName || 'Profile'}
                        </NavLink>
                        <button onClick={handleLogout} className="nav-link nav-logout">
                            Logout
                        </button>
                    </>
                )}
            </div>
        </nav>
    );
}
