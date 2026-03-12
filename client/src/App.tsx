import { Routes, Route } from 'react-router-dom';
import Layout from './components/layout/Layout';
import LandingPage from './pages/LandingPage';
import UploadPage from './pages/UploadPage';
import ProcessingPage from './pages/ProcessingPage';
import ReportDashboard from './pages/ReportDashboard';
import ModuleDetailPage from './pages/ModuleDetailPage';
import DownloadReportPage from './pages/DownloadReportPage';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/scan" element={<UploadPage />} />
        <Route path="/scan/processing" element={<ProcessingPage />} />
        <Route path="/scan/report" element={<ReportDashboard />} />
        <Route path="/scan/report/download" element={<DownloadReportPage />} />
        <Route path="/scan/report/:moduleId" element={<ModuleDetailPage />} />
      </Route>
    </Routes>
  );
}
