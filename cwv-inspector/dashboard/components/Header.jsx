window.Header = function Header({
  activeTab,
  setActiveTab,
  setDrawerOpen,
  drawerOpen,
  userAccess,
  session,
  onSignOut,
  selectedProject
}) {
  const userStartingLetter = (
    (userAccess?.name && userAccess.name.trim().charAt(0)) ||
    (session?.user?.user_metadata?.full_name && session.user.user_metadata.full_name.trim().charAt(0)) ||
    (session?.user?.email && session.user.email.trim().charAt(0)) ||
    'U'
  ).toUpperCase();

  const isAdmin = (userAccess?.role || '').toLowerCase() === 'admin';

  const getTabTitle = () => {
    switch (activeTab) {
      case 'audit': return 'Audit Dashboard';
      case 'reports': return 'Reports History';
      case 'profile': return 'My Profile';
      case 'admin': return isAdmin ? 'User Access Administration' : 'Audit Dashboard';
      case 'help': return 'Diagnostic Lab & Docs';
      default: return 'Dashboard';
    }
  };

  return (
    <header className="figma-header">
      <div className="header-left">
        {/* Hamburger Menu Toggle Button */}
        <button 
          className="header-menu-toggle"
          onClick={() => setDrawerOpen && setDrawerOpen(!drawerOpen)}
          aria-label="Toggle Navigation Menu"
          title="Open Menu"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <line x1="3" y1="12" x2="21" y2="12"></line>
            <line x1="3" y1="6" x2="21" y2="6"></line>
            <line x1="3" y1="18" x2="21" y2="18"></line>
          </svg>
        </button>

        {/* Brand Details in Header */}
        <div 
          className="header-brand-group" 
          onClick={() => setActiveTab && setActiveTab('audit')}
          style={{ cursor: 'pointer' }}
          title="Return to Dashboard"
        >
          <img 
            src="https://cdn.prod.website-files.com/64819da6f9ae7ae6e232658c/66ed2342896c97c223a0a15c_256x256%20Quintype%20Logo.png" 
            alt="Quintype Logo" 
            style={{ width: 34, height: 34, borderRadius: 8 }} 
          />
          <div className="header-brand-text">
            <span className="header-brand-title">Core Web Vitals Lab</span>
            <span className="header-tab-sub">{getTabTitle()}</span>
          </div>
        </div>
      </div>

      <div className="header-right">
        {/* User Avatar Circle */}
        <button 
          className={`header-avatar-circle ${activeTab === 'profile' ? 'active' : ''}`}
          onClick={() => setActiveTab && setActiveTab('profile')}
          title={`My Profile (${userAccess?.name || session?.user?.email})`}
        >
          {userStartingLetter}
        </button>
      </div>
    </header>
  );
};
