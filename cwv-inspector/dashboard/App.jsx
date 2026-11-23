const { createClient } = window.supabase;

const SUPABASE_URL = "https://ucwxjcdzpmnjamhzzmcm.supabase.co";
const SUPABASE_KEY = "sb_publishable_MJBkjjucvAFyUoqMVbp9xg_FXXjnnWK";

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const { useState, useEffect, useRef } = React;

const getTabFromPath = (path) => {
  const clean = (path || window.location.pathname).replace(/\/+$/, '') || '/';
  if (clean === '/reports') return 'reports';
  if (clean === '/profile') return 'profile';
  if (clean === '/admin') return 'admin';
  if (clean === '/help') return 'help';
  return 'audit'; // '/' or any other path
};

const getPathFromTab = (tab) => {
  switch (tab) {
    case 'audit': return '/';
    case 'reports': return '/reports';
    case 'profile': return '/profile';
    case 'admin': return '/admin';
    case 'help': return '/help';
    default: return '/';
  }
};

const getCachedAccess = () => {
  try {
    const raw = localStorage.getItem('cwv_user_access');
    return raw ? JSON.parse(raw) : null;
  } catch (_) { return null; }
};

function App() {
  const cachedAccess = getCachedAccess();
  const [session, setSession] = useState(null);
  const [userAccess, setUserAccess] = useState(cachedAccess);
  const [loading, setLoading] = useState(!cachedAccess);
  const [activeTab, setActiveTab] = useState(() => getTabFromPath(window.location.pathname));
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Synchronize browser URL bar with activeTab
  const navigateToTab = (tab) => {
    setActiveTab(tab);
    const targetPath = getPathFromTab(tab);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ tab }, '', targetPath);
    }
  };

  // Synchronize authentication cookie with session so navigation (e.g. /reports-view) is authenticated seamlessly without URL tokens
  useEffect(() => {
    try {
      if (session?.access_token) {
        document.cookie = `sb-access-token=${encodeURIComponent(session.access_token)}; path=/; max-age=604800; SameSite=Lax`;
      } else {
        document.cookie = 'sb-access-token=; path=/; max-age=0; SameSite=Lax';
      }
    } catch (_) {}
  }, [session]);

  // Dashboard Data State
  const [projects, setProjects] = useState([]);
  const [reports, setReports] = useState([]);
  const [selectedProject, setSelectedProject] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [targetBranch, setTargetBranch] = useState('');
  const [searchReport, setSearchReport] = useState('');
  const [searchProject, setSearchProject] = useState('');

  // Audit Running State
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditLogs, setAuditLogs] = useState('');
  const [latestReportUrl, setLatestReportUrl] = useState(null);
  const terminalRef = useRef(null);

  // Profile Edit State
  const [profileName, setProfileName] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState(null);

  // Admin State
  const [adminUsers, setAdminUsers] = useState([]);
  const [adminTab, setAdminTab] = useState('pending'); // 'pending', 'approved', 'rejected', 'all'
  const [adminLoading, setAdminLoading] = useState(false);

  const isAdmin = (userAccess?.role || '').toLowerCase() === 'admin';

  // Strict RBAC Guard: If user is not an admin, they can never view or remain on the admin portal
  useEffect(() => {
    if (activeTab === 'admin' && !isAdmin) {
      navigateToTab('audit');
    }
  }, [activeTab, isAdmin]);

  // Route and Tab Synchronization with browser URL history
  useEffect(() => {
    if (loading) return;
    const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';

    if (!session) {
      if (currentPath !== '/login') {
        window.history.replaceState({ route: 'login' }, '', '/login');
      }
    } else {
      if (currentPath === '/login') {
        const redirectParam = new URLSearchParams(window.location.search).get('redirect');
        if (redirectParam && redirectParam.startsWith('/reports-view')) {
          window.location.href = redirectParam;
          return;
        }
        window.history.replaceState({ route: 'audit' }, '', '/');
        setActiveTab('audit');
      } else {
        const tab = getTabFromPath(currentPath);
        if (tab === 'admin' && !isAdmin) {
          window.history.replaceState({ route: 'audit' }, '', '/');
          setActiveTab('audit');
        } else {
          setActiveTab(tab);
        }
      }
    }
  }, [loading, session, isAdmin]);

  // Handle browser back/forward navigation
  useEffect(() => {
    const handlePopState = () => {
      const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
      if (!session) {
        if (currentPath !== '/login') {
          window.history.replaceState({ route: 'login' }, '', '/login');
        }
      } else {
        if (currentPath === '/login') {
          window.history.replaceState({ route: 'audit' }, '', '/');
          setActiveTab('audit');
        } else {
          const tab = getTabFromPath(currentPath);
          if (tab === 'admin' && !isAdmin) {
            window.history.replaceState({ route: 'audit' }, '', '/');
            setActiveTab('audit');
          } else {
            setActiveTab(tab);
          }
        }
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [session, isAdmin]);

  // Guards against redundant background re-fetching on tab/window focus
  const initialLoadDone = useRef(Boolean(cachedAccess));
  const projectsLoaded = useRef(false);
  const reportsLoaded = useRef(false);

  const updateAccessState = (access) => {
    setUserAccess(access);
    try {
      if (access) {
        localStorage.setItem('cwv_user_access', JSON.stringify(access));
      } else {
        localStorage.removeItem('cwv_user_access');
      }
    } catch (_) {}
  };

  // 1. Initialize Auth on Mount
  useEffect(() => {
    let mounted = true;

    const initAuth = async () => {
      try {
        // Exchange authorization code for session if redirected via PKCE flow
        const urlParams = new URLSearchParams(window.location.search);
        const code = urlParams.get('code');
        if (code) {
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);
          if (data?.session && mounted) {
            try {
              window.history.replaceState(null, null, window.location.pathname);
            } catch (_) {}
            setSession(data.session);
            syncUser(data.session, true);
            return;
          }
        }
      } catch (err) {
        console.warn('Auth code exchange notice:', err);
      }

      const { data: { session: s } } = await supabase.auth.getSession();
      if (!mounted) return;
      setSession(s);
      if (s) {
        syncUser(s, !cachedAccess);
      } else {
        initialLoadDone.current = true;
        setLoading(false);
      }
    };

    initAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, s) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT') {
        setSession(null);
        updateAccessState(null);
        setLoading(false);
      } else if (event === 'SIGNED_IN') {
        // Clean up access_token hash from address bar ONLY after session is successfully established
        if (window.location.hash || window.location.search.includes('code=')) {
          try {
            const redirectParam = new URLSearchParams(window.location.search).get('redirect');
            if (redirectParam && redirectParam.startsWith('/reports-view')) {
              window.location.href = redirectParam;
              return;
            }
            window.history.replaceState(null, null, '/');
          } catch (_) {}
        }
        setSession(s);
        if (s && !initialLoadDone.current) {
          syncUser(s, true);
        } else if (s) {
          syncUser(s, false);
        }
      } else if (event === 'TOKEN_REFRESHED' && s) {
        setSession(s);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // 2. Fetch User Access Record
  const syncUser = async (s, isInitial = false) => {
    try {
      if (isInitial && !initialLoadDone.current && !cachedAccess) {
        setLoading(true);
      }
      const isLoginAttempt = localStorage.getItem('cwv_login_attempt') === 'true';
      if (isLoginAttempt) {
        try { localStorage.removeItem('cwv_login_attempt'); } catch (_) {}
      }

      const endpoint = isLoginAttempt ? '/api/auth/me?re_request=true' : '/api/auth/me';
      const res = await fetch(endpoint, {
        headers: { 'Authorization': `Bearer ${s.access_token}` }
      });
      const data = await res.json();
      if (data.success && data.access) {
        updateAccessState(data.access);
        setProfileName(prev => prev || data.access.name || '');
        if (data.access.status === 'approved') {
          if (!projectsLoaded.current) {
            projectsLoaded.current = true;
            loadProjects(s.access_token);
          }
          if (!reportsLoaded.current) {
            reportsLoaded.current = true;
            loadReports(s.access_token);
          }
        }
      }
    } catch (err) {
      console.error('Failed to sync user access:', err);
    } finally {
      initialLoadDone.current = true;
      setLoading(false);
    }
  };

  // 3. API Loaders
  const loadProjects = async (token) => {
    try {
      const res = await fetch('/api/projects', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.projects) {
        setProjects(data.projects);
        if (data.projects.length > 0 && !selectedProject) {
          setSelectedProject(data.projects[0]);
        }
      }
    } catch (err) {
      console.error('Error fetching projects:', err);
    }
  };

  const loadReports = async (token) => {
    try {
      const res = await fetch('/api/reports', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (data.reports) setReports(data.reports);
    } catch (err) {
      console.error('Error fetching reports:', err);
    }
  };

  const loadAdminData = async () => {
    if (!session) return;
    if (adminUsers.length === 0) setAdminLoading(true);
    try {
      const res = await fetch('/api/admin/users', {
        headers: { 'Authorization': `Bearer ${session.access_token}` }
      });
      const data = await res.json();
      if (data.success) setAdminUsers(data.users || []);
    } catch (err) {
      console.error('Error loading admin users:', err);
    } finally {
      setAdminLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'admin' && isAdmin) {
      loadAdminData();
    }
  }, [activeTab, isAdmin]);

  // 4. Auth Actions
  const handleSignIn = async () => {
    try {
      localStorage.setItem('cwv_login_attempt', 'true');
    } catch (_) {}
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { 
          redirectTo: window.location.origin + window.location.pathname
        }
      });
      if (error) {
        alert('Sign in error: ' + error.message);
      } else if (data?.url) {
        window.location.href = data.url;
      }
    } catch (err) {
      alert('Sign in failed: ' + err.message);
    }
  };

  const handleRequestAccess = async () => {
    if (!session) return;
    try {
      setLoading(true);
      const res = await fetch('/api/auth/request-access', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${session.access_token}` }
      });
      const data = await res.json();
      if (data.success && data.access) {
        setUserAccess(data.access);
      } else {
        alert('Failed to request access: ' + (data.error || 'Unknown error'));
      }
    } catch (err) {
      alert('Error requesting access: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      document.cookie = 'sb-access-token=; path=/; max-age=0; SameSite=Lax';
    } catch (_) {}
    await supabase.auth.signOut();
    setSession(null);
    setUserAccess(null);
    window.history.replaceState({ route: 'login' }, '', '/login');
  };

  // 5. Update Profile Action
  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    if (!session) return;
    setProfileSaving(true);
    setProfileMessage(null);
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({ name: profileName })
      });
      const data = await res.json();
      if (data.success) {
        setUserAccess(prev => ({ ...prev, name: data.user.name }));
        setProfileMessage({ type: 'success', text: 'Profile updated successfully!' });
      } else {
        setProfileMessage({ type: 'error', text: data.error || 'Failed to update profile.' });
      }
    } catch (err) {
      setProfileMessage({ type: 'error', text: err.message });
    } finally {
      setProfileSaving(false);
    }
  };

  // 6. Admin Actions
  const handleAdminAction = async (endpoint, userId) => {
    if (!session) return;
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({ userId })
      });
      const data = await res.json();
      if (data.success) loadAdminData();
      else alert('Action failed: ' + data.error);
    } catch (err) {
      alert('Error: ' + err.message);
    }
  };

  const handleRoleChange = async (userId, newRole) => {
    if (!session) return;
    try {
      const res = await fetch('/api/admin/role', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({ userId, role: newRole })
      });
      const data = await res.json();
      if (data.success) {
        loadAdminData();
      } else {
        alert('Failed to change role: ' + (data.error || 'Unknown error'));
      }
    } catch (err) {
      alert('Error changing role: ' + err.message);
    }
  };

  // 7. Audit Runner
  const handleRunAudit = (e) => {
    e.preventDefault();
    if (!selectedProject) {
      alert('Please select or specify a project folder.');
      return;
    }
    setIsAuditing(true);
    setAuditLogs('Starting audit inspection process...\n');
    setLatestReportUrl(null);

    let eventUrl = `/run-audit?project=${encodeURIComponent(selectedProject)}&url=${encodeURIComponent(targetUrl)}`;
    if (targetBranch) eventUrl += `&branch=${encodeURIComponent(targetBranch)}`;

    const eventSource = new EventSource(eventUrl);

    eventSource.onmessage = (event) => {
      const data = event.data;
      if (data.startsWith('[COMPLETE]')) {
        const reportPath = data.replace('[COMPLETE]', '');
        eventSource.close();
        setIsAuditing(false);
        if (reportPath) {
          setLatestReportUrl(reportPath);
          loadReports(session.access_token);
          window.open(reportPath, '_blank');
        }
      } else if (data.startsWith('[ERROR]')) {
        eventSource.close();
        setIsAuditing(false);
        setAuditLogs(prev => prev + `\n❌ ${data.replace('[ERROR]', '')}\n`);
      } else {
        setAuditLogs(prev => prev + data + '\n');
        if (terminalRef.current) {
          terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
        }
      }
    };

    eventSource.onerror = () => {
      eventSource.close();
      setIsAuditing(false);
      setAuditLogs(prev => prev + '\n❌ Connection interrupted.\n');
    };
  };

  // Helper to format report URLs (authenticated securely via session cookie)
  const withToken = (url) => {
    return url || '#';
  };

  const totalReportsCount = reports.reduce((acc, p) => acc + (p.runs?.length || 0), 0);

  // Filter projects by search input if typed
  const displayedProjects = projects.filter(p => 
    !searchProject || p.toLowerCase().includes(searchProject.toLowerCase())
  );

  // --- RENDER LOGIC ---

  if (loading) {
    return <window.AuthScreens.Loading />;
  }

  if (!session) {
    return <window.AuthScreens.Login onSignIn={handleSignIn} />;
  }

  if (userAccess?.status === 'pending') {
    return (
      <window.AuthScreens.Pending 
        userAccess={userAccess}
        session={session}
        onRefresh={() => syncUser(session, true)}
        onSignOut={handleSignOut}
      />
    );
  }

  if (userAccess?.status === 'rejected') {
    return (
      <window.AuthScreens.Rejected 
        session={session}
        onRequestAccess={handleRequestAccess}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <div className="figma-app-shell">
      <window.Sidebar
        activeTab={activeTab}
        setActiveTab={navigateToTab}
        userAccess={userAccess}
        session={session}
        totalReportsCount={totalReportsCount}
        onSignOut={handleSignOut}
        drawerOpen={drawerOpen}
        setDrawerOpen={setDrawerOpen}
        searchProject={searchProject}
        setSearchProject={setSearchProject}
      />

      <div className="figma-main-container">
        <window.Header
          activeTab={activeTab}
          setActiveTab={navigateToTab}
          drawerOpen={drawerOpen}
          setDrawerOpen={setDrawerOpen}
          userAccess={userAccess}
          session={session}
          onSignOut={handleSignOut}
          selectedProject={selectedProject}
        />

        <main className="figma-content-area">
          {activeTab === 'audit' && (
            <window.AuditTab
              projects={projects}
              selectedProject={selectedProject}
              setSelectedProject={setSelectedProject}
              targetUrl={targetUrl}
              setTargetUrl={setTargetUrl}
              targetBranch={targetBranch}
              setTargetBranch={setTargetBranch}
              handleRunAudit={handleRunAudit}
              isAuditing={isAuditing}
              auditLogs={auditLogs}
              latestReportUrl={latestReportUrl}
              setAuditLogs={setAuditLogs}
              terminalRef={terminalRef}
            />
          )}

          {activeTab === 'reports' && (
            <window.ReportsTab
              reports={reports}
              searchReport={searchReport}
              setSearchReport={setSearchReport}
              withToken={withToken}
              totalReportsCount={totalReportsCount}
              setActiveTab={navigateToTab}
            />
          )}

          {activeTab === 'profile' && (
            <window.ProfileTab
              session={session}
              userAccess={userAccess}
              profileName={profileName}
              setProfileName={setProfileName}
              handleUpdateProfile={handleUpdateProfile}
              profileSaving={profileSaving}
              profileMessage={profileMessage}
              setActiveTab={navigateToTab}
            />
          )}

          {activeTab === 'admin' && isAdmin && (
            <window.AdminTab
              adminUsers={adminUsers}
              adminTab={adminTab}
              setAdminTab={setAdminTab}
              adminLoading={adminLoading}
              handleAdminAction={handleAdminAction}
              handleRoleChange={handleRoleChange}
              setActiveTab={navigateToTab}
            />
          )}

          {activeTab === 'help' && (
            <window.HelpTab setActiveTab={navigateToTab} />
          )}
        </main>
      </div>
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
