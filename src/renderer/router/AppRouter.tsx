import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { ArchivePage } from "@renderer/pages/ArchivePage";
import { DashboardPage } from "@renderer/pages/DashboardPage";
import { DocumentEditorPage } from "@renderer/pages/DocumentEditorPage";
import { DocumentsListPage } from "@renderer/pages/DocumentsListPage";
import { GlobalSearchPage } from "@renderer/pages/GlobalSearchPage";
import { ModulePlaceholderPage } from "@renderer/pages/ModulePlaceholderPage";
import { NewProjectPage } from "@renderer/pages/NewProjectPage";
import { ProjectDetailPage } from "@renderer/pages/ProjectDetailPage";
import { ProjectsListPage } from "@renderer/pages/ProjectsListPage";
import { SettingsPage } from "@renderer/pages/SettingsPage";
import { VaultSetupPage } from "@renderer/pages/VaultSetupPage";
import { useAppConfig } from "@renderer/providers/AppConfigProvider";

function RootRedirect() {
  const { config, loading } = useAppConfig();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-sm text-[var(--text-secondary)]">
        Script Studio...
      </div>
    );
  }
  return (
    <Navigate
      to={config?.activeVaultPath ? "/dashboard" : "/vault-setup"}
      replace
    />
  );
}

export function AppRouter() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<RootRedirect />} />
        <Route path="/vault-setup" element={<VaultSetupPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/projects" element={<ProjectsListPage />} />
        <Route path="/projects/new" element={<NewProjectPage />} />
        <Route path="/projects/:id" element={<ProjectDetailPage />} />
        <Route path="/documents" element={<DocumentsListPage />} />
        <Route path="/documents/:id" element={<DocumentEditorPage />} />
        <Route path="/archive" element={<ArchivePage />} />
        <Route path="/search" element={<GlobalSearchPage />} />
        <Route path="/settings" element={<SettingsPage />} />

        {/* Phase 5 & 6 Routed Placeholders */}
        <Route
          path="/ideas"
          element={
            <ModulePlaceholderPage
              titleVi="Ngân hàng Ý tưởng"
              titleEn="Idea Bank"
              phaseLabel="Phase 5 · Story Development"
              descriptionVi="Ngân hàng Ý tưởng & chuyển đổi ý tưởng thành dự án sẽ được kích hoạt ở Phase 5."
              descriptionEn="Idea Bank and one-click Idea-to-Project conversion will be activated in Phase 5."
            />
          }
        />
        <Route
          path="/projects/:id/story"
          element={
            <ModulePlaceholderPage
              titleVi="Phát triển Câu chuyện & Story Bible"
              titleEn="Story Development & Story Bible"
              phaseLabel="Phase 5 · Story Development"
              descriptionVi="Story Bible, Character Database, Story Structure, Beat Sheet & Dual Timeline sẽ được kích hoạt ở Phase 5."
              descriptionEn="Story Bible, Character Database, Story Structure, Beat Sheet & Dual Timeline will be activated in Phase 5."
            />
          }
        />
        <Route
          path="/projects/:id/series"
          element={
            <ModulePlaceholderPage
              titleVi="Quản lý Series & Tập phim"
              titleEn="Series & Episodes Hub"
              phaseLabel="Phase 5 · Story & Series Hub"
              descriptionVi="Quản lý Mùa, Tập phim và Ma trận cốt truyện Series sẽ được kích hoạt ở Phase 5."
              descriptionEn="Seasons, Episodes, and Series Arc Matrix will be activated in Phase 5."
            />
          }
        />
        <Route
          path="/projects/:id/screenplay/:screenplayId"
          element={
            <ModulePlaceholderPage
              titleVi="Trình soạn thảo Kịch bản Chuyên nghiệp"
              titleEn="Professional Screenplay Editor"
              phaseLabel="Phase 6 · Screenplay Editor & Pagination Engine"
              descriptionVi="Trình soạn thảo kịch bản chuẩn Hollywood/Việt Nam, Dual Dialogue và Pagination Engine sẽ được kích hoạt ở Phase 6."
              descriptionEn="International/Vietnamese Screenplay Editor, Dual Dialogue & Pagination Engine will be activated in Phase 6."
            />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}
