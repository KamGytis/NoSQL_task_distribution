import { Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './auth/ProtectedRoute'
import AppLayout from './components/AppLayout'
import Backlog from './pages/Backlog'
import Board from './pages/Board'
import IssueDetail from './pages/IssueDetail'
import Login from './pages/Login'
import ProjectSettings from './pages/ProjectSettings'
import Projects from './pages/Projects'
import Register from './pages/Register'
import Reports from './pages/Reports'
import Search from './pages/Search'
import Settings from './pages/Settings'

export default function App() {
    return (
        <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                    <Route path="/" element={<Projects />} />
                    <Route path="/projects/:id/board" element={<Board />} />
                    <Route path="/projects/:id/backlog" element={<Backlog />} />
                    <Route path="/projects/:id/search" element={<Search />} />
                    <Route path="/projects/:id/reports" element={<Reports />} />
                    <Route path="/settings" element={<Settings />} />
                    <Route path="/issues/:key" element={<IssueDetail />} />
                    <Route path="/projects/:id/settings" element={<ProjectSettings />} />
                </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    )
}