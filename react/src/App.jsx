import { Routes, Route, Navigate } from 'react-router-dom';
import Nav from './components/Nav.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Login from './pages/Login.jsx';
import UserManagement from './pages/UserManagement.jsx';
import Profile from './pages/Profile.jsx';
import Artifacts from './pages/Artifacts.jsx';
import Upload from './pages/Upload.jsx';
import Documentation from './pages/Documentation.jsx';

export default function App() {
    return (
        <>
            <Nav />
            <Routes>
                <Route path="/login" element={<main className="page-container"><Login /></main>} />
                <Route path="/users" element={
                    <main className="page-container"><ProtectedRoute roles={['Admin', 'Developer']}><UserManagement /></ProtectedRoute></main>
                } />
                <Route path="/profile" element={
                    <main className="page-container"><ProtectedRoute><Profile /></ProtectedRoute></main>
                } />
                <Route path="/artifacts" element={
                    <main className="page-full"><ProtectedRoute><Artifacts /></ProtectedRoute></main>
                } />
                <Route path="/upload" element={
                    <main className="page-container"><ProtectedRoute><Upload /></ProtectedRoute></main>
                } />
                <Route path="/documentation" element={
                    <ProtectedRoute><Documentation /></ProtectedRoute>
                } />
                <Route path="/" element={<Navigate to="/login" replace />} />
                <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
        </>
    );
}
