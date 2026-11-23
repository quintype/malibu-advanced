window.ProfileTab = function ProfileTab({
  session,
  userAccess,
  profileName,
  setProfileName,
  handleUpdateProfile,
  profileSaving,
  profileMessage,
  setActiveTab
}) {
  return (
    <div className="tab-fade-in" style={{ maxWidth: 680 }}>
      {/* Return to Dashboard Navigation */}
      <div style={{ marginBottom: 16 }}>
        <button
          type="button"
          className="figma-back-btn"
          onClick={() => setActiveTab && setActiveTab('audit')}
          title="Return to Dashboard"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
          <span>Back to Dashboard</span>
        </button>
      </div>

      <div className="figma-card">
        <div className="figma-card-header">
          <div className="card-title-group">
            <div className="card-icon-box">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                <circle cx="12" cy="7" r="4"></circle>
              </svg>
            </div>
            <div>
              <h2 className="figma-card-title">My Profile</h2>
              <p className="figma-card-subtitle">Manage your account information and display identity</p>
            </div>
          </div>
        </div>

        {profileMessage && (
          <div className={`figma-alert-box ${profileMessage.type}`} style={{ marginBottom: 20 }}>
            {profileMessage.text}
          </div>
        )}

        <form onSubmit={handleUpdateProfile}>
          <div className="figma-form-group" style={{ marginBottom: 20 }}>
            <label className="figma-label">Full Name</label>
            <input
              type="text"
              className="figma-input"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              placeholder="Enter your display name"
              required
            />
            <span className="figma-helper-text">
              This name will appear on audit reports, user rosters, and team activity.
            </span>
          </div>

          <div className="figma-form-group" style={{ marginBottom: 20 }}>
            <label className="figma-label">Google Email</label>
            <input
              type="email"
              className="figma-input disabled"
              value={session?.user?.email || ''}
              disabled
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
            <div className="figma-form-group">
              <label className="figma-label">Account Role</label>
              <div className="figma-read-pill role">
                {(userAccess?.role || 'user').toUpperCase()}
              </div>
            </div>
            <div className="figma-form-group">
              <label className="figma-label">Access Status</label>
              <div className="figma-read-pill status">
                {(userAccess?.status || 'approved').toUpperCase()}
              </div>
            </div>
          </div>

          <div className="figma-form-actions">
            <button 
              type="submit" 
              disabled={profileSaving} 
              className="figma-btn-primary"
            >
              {profileSaving ? 'Saving Changes...' : 'Save Profile Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

