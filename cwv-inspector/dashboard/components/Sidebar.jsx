window.Sidebar = function Sidebar({
  activeTab,
  setActiveTab,
  userAccess,
  session,
  totalReportsCount,
  onSignOut,
  drawerOpen,
  setDrawerOpen,
  searchProject,
  setSearchProject
}) {
  const userStartingLetter = (
    (userAccess?.name && userAccess.name.trim().charAt(0)) ||
    (session?.user?.user_metadata?.full_name && session.user.user_metadata.full_name.trim().charAt(0)) ||
    (session?.user?.email && session.user.email.trim().charAt(0)) ||
    'U'
  ).toUpperCase();

  const displayName = userAccess?.name || session?.user?.user_metadata?.full_name || session?.user?.email?.split('@')[0] || 'User';
  const role = (userAccess?.role || 'user').toUpperCase();
  const isAdmin = (userAccess?.role || '').toLowerCase() === 'admin';

  const handleNav = (tab) => {
    if (tab === 'admin' && !isAdmin) return;
    setActiveTab(tab);
    if (setDrawerOpen) setDrawerOpen(false);
  };

  return (
    <>
      {/* Slide-out Backdrop Overlay */}
      <div 
        className={`sidebar-backdrop ${drawerOpen ? 'open' : ''}`}
        onClick={() => setDrawerOpen && setDrawerOpen(false)}
      />

      {/* Slide-out Drawer Sidebar */}
      <aside className={`figma-sidebar ${drawerOpen ? 'open' : ''}`}>
        {/* Brand Header with Close Button */}
        <div className="sidebar-brand">
          <div className="brand-logo-wrap">
            <img 
              src="https://cdn.prod.website-files.com/64819da6f9ae7ae6e232658c/66ed2342896c97c223a0a15c_256x256%20Quintype%20Logo.png" 
              alt="Logo" 
              className="brand-logo-img"
            />
          </div>
          <div className="brand-text">
            <span className="brand-name">CWV Inspector</span>
            <span className="brand-subtitle">Diagnostic Lab</span>
          </div>
          <button 
            className="sidebar-close-btn"
            onClick={() => setDrawerOpen && setDrawerOpen(false)}
            aria-label="Close Navigation"
            title="Close menu"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

        {/* Navigation Menu */}
        <nav className="sidebar-nav">
          <button 
            className={`sidebar-nav-item ${activeTab === 'audit' ? 'active' : ''}`}
            onClick={() => handleNav('audit')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="7" height="7"></rect>
              <rect x="14" y="3" width="7" height="7"></rect>
              <rect x="14" y="14" width="7" height="7"></rect>
              <rect x="3" y="14" width="7" height="7"></rect>
            </svg>
            <span>Dashboard</span>
          </button>

          <button 
            className={`sidebar-nav-item ${activeTab === 'reports' ? 'active' : ''}`}
            onClick={() => handleNav('reports')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
              <polyline points="14 2 14 8 20 8"></polyline>
            </svg>
            <span>Reports</span>
            {totalReportsCount > 0 && (
              <span className="nav-badge">{totalReportsCount}</span>
            )}
          </button>

          <button 
            className={`sidebar-nav-item ${activeTab === 'profile' ? 'active' : ''}`}
            onClick={() => handleNav('profile')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
              <circle cx="12" cy="7" r="4"></circle>
            </svg>
            <span>Profile</span>
          </button>

          {isAdmin && (
            <button 
              className={`sidebar-nav-item ${activeTab === 'admin' ? 'active' : ''}`}
              onClick={() => handleNav('admin')}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
              </svg>
              <span>Admin Portal</span>
            </button>
          )}

          <button 
            className={`sidebar-nav-item ${activeTab === 'help' ? 'active' : ''}`}
            onClick={() => handleNav('help')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10"></circle>
              <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
              <line x1="12" y1="17" x2="12.01" y2="17"></line>
            </svg>
            <span>Help & Docs</span>
          </button>
        </nav>

        {/* Sidebar Footer: User Card + Logout */}
        <div className="sidebar-footer">
          <div className="sidebar-user-card" onClick={() => handleNav('profile')}>
            <div className="sidebar-avatar">
              {userStartingLetter}
            </div>
            <div className="sidebar-user-info">
              <div className="user-name" title={displayName}>{displayName}</div>
              <span className={`user-role-badge ${role === 'ADMIN' ? 'admin' : ''}`}>
                {role}
              </span>
            </div>
          </div>

          <div className="sidebar-footer-actions">
            <button 
              className="footer-action-btn logout"
              onClick={onSignOut}
              title="Sign Out"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                <polyline points="16 17 21 12 16 7"></polyline>
                <line x1="21" y1="12" x2="9" y2="12"></line>
              </svg>
              <span>Log out</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
