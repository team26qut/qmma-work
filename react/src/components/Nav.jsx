import { useState, useRef, useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Nav() {
    const { isAuthenticated, user, logout, role } = useAuth();
    const isAdminOrDev = role === 'Admin' || role === 'Developer';
    const navigate = useNavigate();
    const [menuOpen, setMenuOpen] = useState(false);
    const [docsOpen, setDocsOpen] = useState(false);
    const docsRef = useRef(null);

    // Close docs dropdown on outside click (desktop)
    useEffect(() => {
        function handleClickOutside(e) {
            if (docsRef.current && !docsRef.current.contains(e.target)) {
                setDocsOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleLogout = async () => {
        try {
            await fetch('/api/user/logout', {
                method: 'POST',
                credentials: 'include',
            });
        } catch {}
        logout();
        navigate('/login', { replace: true });
        setMenuOpen(false);
        setDocsOpen(false);
    };

    const closeAll = () => {
        setMenuOpen(false);
        setDocsOpen(false);
    };

    return (
        <nav className="nav-bar">
            <div className="nav-brand">QMMA Artifacts Database</div>

            <button
                className={`nav-hamburger${menuOpen ? ' open' : ''}`}
                onClick={() => setMenuOpen(o => !o)}
                aria-label="Toggle navigation"
                aria-expanded={menuOpen}
            >
                <span />
                <span />
                <span />
            </button>

            <div className={`nav-links${menuOpen ? ' open' : ''}`}>
                {!isAuthenticated && (
                    <NavLink
                        to="/login"
                        className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}
                        onClick={closeAll}
                    >
                        Login
                    </NavLink>
                )}

                {isAuthenticated && (
                    <>
                        <NavLink
                            to="/artifacts"
                            className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}
                            onClick={closeAll}
                        >
                            Artifacts
                        </NavLink>

                        <NavLink
                            to="/upload"
                            className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}
                            onClick={closeAll}
                        >
                            Upload
                        </NavLink>

                        {isAdminOrDev && (
                            <NavLink
                                to="/users"
                                className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}
                                onClick={closeAll}
                            >
                                Users
                            </NavLink>
                        )}

                        {/* Documentation dropdown — admin/developer only */}
                        {isAdminOrDev && <div className="nav-dropdown" ref={docsRef}>
                            <button
                                className={`nav-link nav-dropdown-trigger${docsOpen ? ' active' : ''}`}
                                onClick={() => setDocsOpen(o => !o)}
                                aria-expanded={docsOpen}
                            >
                                Documentation
                                <svg
                                    className={`nav-chevron${docsOpen ? ' open' : ''}`}
                                    width="10" height="10" viewBox="0 0 10 10"
                                    fill="none" aria-hidden="true"
                                >
                                    <path d="M2 3.5L5 6.5L8 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                </svg>
                            </button>

                            {/* Desktop dropdown panel */}
                            {docsOpen && (
                                <div className="nav-dropdown-menu">
                                    <a
                                        href="/docs"
                                        target="_blank"
                                        rel="noreferrer"
                                        className="nav-dropdown-item"
                                        onClick={closeAll}
                                    >
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                                        API Endpoints
                                    </a>
                                    <NavLink
                                        to="/documentation"
                                        className="nav-dropdown-item"
                                        onClick={closeAll}
                                    >
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>
                                        RamanSQL ORM
                                    </NavLink>
                                </div>
                            )}

                            {/* Mobile sub-items (shown inline when hamburger is open) */}
                            {docsOpen && (
                                <div className="nav-dropdown-mobile">
                                    <a
                                        href="/docs"
                                        target="_blank"
                                        rel="noreferrer"
                                        className="nav-link nav-sub-link"
                                        onClick={closeAll}
                                    >
                                        API Endpoints
                                    </a>
                                    <NavLink
                                        to="/documentation"
                                        className={({ isActive }) => `nav-link nav-sub-link${isActive ? ' active' : ''}`}
                                        onClick={closeAll}
                                    >
                                        RamanSQL ORM
                                    </NavLink>
                                </div>
                            )}
                        </div>}

                        <NavLink
                            to="/profile"
                            className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}
                            onClick={closeAll}
                        >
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
