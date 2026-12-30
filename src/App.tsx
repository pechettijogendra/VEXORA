import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Landing } from './pages/Landing'
import { AuthPage } from './pages/AuthPage'
import { OnboardingPage } from './pages/OnboardingPage'
import { StudioLayout } from './pages/studio/StudioLayout'
import { OverviewPage } from './pages/studio/OverviewPage'
import { ProjectsPage } from './pages/studio/ProjectsPage'
import { NewProjectPage } from './pages/studio/NewProjectPage'
import { RecentPage } from './pages/studio/RecentPage'
import { TemplatesPage } from './pages/studio/TemplatesPage'
import { AssetsPage } from './pages/studio/AssetsPage'
import { ProfilePage } from './pages/studio/ProfilePage'
import { SettingsPage } from './pages/studio/SettingsPage'
import { EditorPage } from './pages/EditorPage'
import { FeaturesPage } from './pages/FeaturesPage'
import { ExplorePage } from './pages/ExplorePage'
import { PrivacyPage, TermsPage } from './pages/LegalPages'
import { SharePage } from './pages/SharePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { RequireAuth } from './components/RequireAuth'
import './App.css'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/features" element={<FeaturesPage />} />
        <Route path="/explore" element={<ExplorePage />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />

        <Route
          path="/onboarding"
          element={
            <RequireAuth>
              <OnboardingPage />
            </RequireAuth>
          }
        />

        <Route
          path="/studio"
          element={
            <RequireAuth>
              <StudioLayout />
            </RequireAuth>
          }
        >
          <Route index element={<OverviewPage />} />
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="projects/new" element={<NewProjectPage />} />
          <Route path="recent" element={<RecentPage />} />
          <Route path="templates" element={<TemplatesPage />} />
          <Route path="assets" element={<AssetsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>

        <Route
          path="/editor/:projectId"
          element={
            <RequireAuth>
              <EditorPage />
            </RequireAuth>
          }
        />

        <Route path="/share/:id" element={<SharePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  )
}
