import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { useAppConfig } from "@renderer/providers/AppConfigProvider";
import { DashboardPage } from "@renderer/pages/DashboardPage";
import { ModulePlaceholderPage } from "@renderer/pages/ModulePlaceholderPage";
import { SettingsPage } from "@renderer/pages/SettingsPage";
import { VaultSetupPage } from "@renderer/pages/VaultSetupPage";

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
        <Route path="/settings" element={<SettingsPage />} />
        <Route
          path="/projects"
          element={
            <ModulePlaceholderPage
              titleVi="Danh sách Dự án"
              titleEn="Projects Directory"
              phaseLabel="Phase 4 · Project Management"
              descriptionVi="Sẽ được kết nối với SQLite Repositories & ProjectService ở Phase 4 sau khi hoàn tất tầng dữ liệu cục bộ (Phase 3)."
              descriptionEn="Will connect to SQLite Repositories & ProjectService in Phase 4 after completing Local Data Management (Phase 3)."
            />
          }
        />
        <Route
          path="/projects/new"
          element={
            <ModulePlaceholderPage
              titleVi="Tạo Dự án mới"
              titleEn="Create New Project"
              phaseLabel="Phase 4 · Project Management"
              descriptionVi="Trình khởi tạo 7 loại dự án phim lẻ/series sẽ được kích hoạt ở Phase 4."
              descriptionEn="The 7-type film/series project wizard will be activated in Phase 4."
            />
          }
        />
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
          path="/documents"
          element={
            <ModulePlaceholderPage
              titleVi="Thư viện Tài liệu"
              titleEn="Documents Library"
              phaseLabel="Phase 4 · Project & Document Workspace"
              descriptionVi="Trình soạn thảo tài liệu có lịch sử phiên bản & tệp đính kèm sẽ được kích hoạt ở Phase 4."
              descriptionEn="Revisioned document editor and attachment storage will be activated in Phase 4."
            />
          }
        />
        <Route
          path="/search"
          element={
            <ModulePlaceholderPage
              titleVi="Tìm kiếm Toàn cục"
              titleEn="Global Search"
              phaseLabel="Phase 4 · Local Search"
              descriptionVi="Tìm kiếm offline xuyên suốt dự án, kịch bản, nhân vật và tài liệu sẽ được kích hoạt ở Phase 4."
              descriptionEn="Offline global search across projects, screenplays, characters, and documents will be activated in Phase 4."
            />
          }
        />
        <Route
          path="/archive"
          element={
            <ModulePlaceholderPage
              titleVi="Lưu trữ & Thùng rác"
              titleEn="Archive & Trash"
              phaseLabel="Phase 4 · Non-destructive Lifecycle"
              descriptionVi="Khôi phục hoặc xóa vĩnh viễn dự án/tài liệu đã lưu trữ sẽ được kích hoạt ở Phase 4."
              descriptionEn="Restore or permanently purge archived/trashed items will be activated in Phase 4."
            />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}
