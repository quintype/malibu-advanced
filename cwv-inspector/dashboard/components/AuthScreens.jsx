window.AuthScreens = {
  Loading: function Loading() {
    return (
      <div className="figma-center-screen">
        <div className="figma-loading-box">
          <div className="figma-spinner"></div>
          <p className="figma-loading-text">Loading CWV Diagnostic Lab...</p>
        </div>
      </div>
    );
  },

  Login: function Login({ onSignIn }) {
    return (
      <div className="figma-center-screen">
        <div className="figma-auth-card">
          <div className="auth-brand-icon">
            <img 
              src="https://cdn.prod.website-files.com/64819da6f9ae7ae6e232658c/66ed2342896c97c223a0a15c_256x256%20Quintype%20Logo.png" 
              alt="Quintype Logo" 
              style={{ width: 52, height: 52, borderRadius: 14 }} 
            />
          </div>
          <h2 className="auth-title">CWV Diagnostic Lab</h2>
          <p className="auth-subtitle">Sign in with your Google account to access performance analytics and audit diagnostics.</p>
          
          <button onClick={onSignIn} className="figma-btn-google">
            <svg width="20" height="20" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
            </svg>
            <span>Sign in with Google</span>
          </button>
        </div>
      </div>
    );
  },

  Pending: function Pending({ userAccess, session, onRefresh, onSignOut }) {
    return (
      <div className="figma-center-screen">
        <div className="figma-auth-card">
          <div className="auth-status-icon warning">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <circle cx="12" cy="12" r="10"></circle>
              <polyline points="12 6 12 12 16 14"></polyline>
            </svg>
          </div>
          <h2 className="auth-title">Access Request Pending</h2>
          <p className="auth-subtitle">
            Hello <strong>{userAccess?.name || session?.user?.email}</strong>. Your account is authenticated, but your access request is waiting for administrator approval.
          </p>
          <div style={{ display: 'inline-block', marginBottom: 24 }}>
            <span className="status-pill pending">Status: Pending Approval</span>
          </div>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
            <button onClick={onRefresh} className="figma-btn-sm primary">Refresh Status</button>
            <button onClick={onSignOut} className="figma-btn-sm secondary">Sign Out</button>
          </div>
        </div>
      </div>
    );
  },

  Rejected: function Rejected({ session, onRequestAccess, onSignOut }) {
    return (
      <div className="figma-center-screen">
        <div className="figma-auth-card">
          <div className="auth-status-icon warning">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <circle cx="12" cy="12" r="10"></circle>
              <polyline points="12 6 12 12 16 14"></polyline>
            </svg>
          </div>
          <h2 className="auth-title">Access Inactive</h2>
          <p className="auth-subtitle">
            Access for <strong>{session?.user?.email}</strong> was previously revoked or denied. You can submit an access request to the administrator.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
            <button onClick={onRequestAccess} className="figma-btn-sm primary">Request Access Again</button>
            <button onClick={onSignOut} className="figma-btn-sm secondary">Sign Out</button>
          </div>
        </div>
      </div>
    );
  }
};

