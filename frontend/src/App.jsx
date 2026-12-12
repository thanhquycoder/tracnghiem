import React from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import AmbientBackdrop from './components/AmbientBackdrop';
import KageEffects from './components/KageEffects';
import Navbar from './components/Navbar';
import HomePage from './pages/HomePage';
import ExamPage from './pages/ExamPage';
import ResultPage from './pages/ResultPage';
import HistoryPage from './pages/HistoryPage';
import WrongQuestionsPage from './pages/WrongQuestionsPage';

export default function App() {
  return (
    <HashRouter>
      <AmbientBackdrop />
      <KageEffects />
      <div className="app-shell">
        <Navbar />
        <main className="main-content">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/exam/:examId" element={<ExamPage />} />
            <Route path="/result/:examId" element={<ResultPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/wrong" element={<WrongQuestionsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <footer className="foot">
          <span>
            <i className="fa-solid fa-code" style={{ marginRight: 8, color: 'var(--primary)' }} aria-hidden="true" />
            © 2025 THÀNH QUÝ TECH · TRẮC NGHIỆM OOP 2025
          </span>
          <span>
            <i className="fa-brands fa-github" style={{ marginRight: 6, color: 'var(--cyan)' }} aria-hidden="true" />
            360 CÂU HỎI CHUẨN HÓA · GITHUB PAGES
          </span>
        </footer>
      </div>
    </HashRouter>
  );
}
