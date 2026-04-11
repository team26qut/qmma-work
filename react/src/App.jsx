import { Routes, Route, Navigate } from 'react-router-dom';
import Nav from './components/Nav.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Login from './pages/Login.jsx';
import UserManagement from './pages/UserManagement.jsx';
import Profile from './pages/Profile.jsx';
import Artifacts from './pages/Artifacts.jsx';
import Upload from './pages/Upload.jsx';

export default function App() {
    return (
        <>
            <Nav />
            <main className="page-container">
                <Routes>
                    <Route path="/login" element={<Login />} />
                    <Route path="/users" element={
                        <ProtectedRoute><UserManagement /></ProtectedRoute>
                    } />
                    <Route path="/profile" element={
                        <ProtectedRoute><Profile /></ProtectedRoute>
                    } />
                    <Route path="/artifacts" element={
                        <ProtectedRoute><Artifacts /></ProtectedRoute>
                    } />
                    <Route path="/upload" element={
                        <ProtectedRoute><Upload /></ProtectedRoute>
                    } />
                    <Route path="/" element={<Navigate to="/login" replace />} />
                    <Route path="*" element={<Navigate to="/login" replace />} />
                </Routes>
            </main>
        </>
    );
}
