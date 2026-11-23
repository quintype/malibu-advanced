function formatDisplayName(name, email) {
  if (name && name.trim() && name.toLowerCase() !== 'unnamed user' && name.toLowerCase() !== 'user') {
    return name.trim();
  }
  if (!email) return 'User';
  const prefix = email.split('@')[0].replace(/[0-9]+/g, ' ').replace(/[._-]+/g, ' ').trim();
  if (!prefix) return email.split('@')[0];
  return prefix
    .split(/\s+/)
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function RoleDropdown({ currentRole, onRoleChange, disabled }) {
  const [isOpen, setIsOpen] = React.useState(false);
  const dropdownRef = React.useRef(null);

  React.useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  React.useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const activeRole = (currentRole === 'admin') ? 'admin' : 'user';

  const roles = [
    { value: 'user', label: 'USER', description: 'Standard Teammate Access' },
    { value: 'admin', label: 'ADMIN', description: 'Full Administrative Privileges' }
  ];

  return (
    <div className="custom-role-dropdown-container" ref={dropdownRef}>
      <button
        type="button"
        disabled={disabled}
        className={`custom-role-trigger ${isOpen ? 'active' : ''} ${activeRole}`}
        onClick={() => setIsOpen(!isOpen)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        title="Change user role"
      >
        <span className="role-trigger-label">
          {activeRole === 'admin' ? (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="role-icon">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
            </svg>
          ) : (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="role-icon">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
              <circle cx="12" cy="7" r="4"></circle>
            </svg>
          )}
          <span>{activeRole.toUpperCase()}</span>
        </span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          className={`role-chevron ${isOpen ? 'rotate' : ''}`}
        >
          <polyline points="6 9 12 15 18 9"></polyline>
        </svg>
      </button>

      {isOpen && (
        <div className="custom-role-menu">
          {roles.map(r => {
            const isSelected = r.value === activeRole;
            return (
              <div
                key={r.value}
                className={`custom-role-item ${isSelected ? 'selected' : ''}`}
                onClick={() => {
                  onRoleChange(r.value);
                  setIsOpen(false);
                }}
              >
                <div className="role-item-left">
                  <span className={`role-badge-mini ${r.value}`}>{r.label}</span>
                  <span className="role-item-desc">{r.description}</span>
                </div>
                {isSelected && (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="role-check-icon">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

window.AdminTab = function AdminTab({
  adminUsers,
  adminTab,
  setAdminTab,
  adminLoading,
  handleAdminAction,
  handleRoleChange,
  setActiveTab
}) {
  return (
    <div className="tab-fade-in">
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

      {/* 4 Stat Cards */}
      <div className="figma-stat-grid">
        <div className="figma-stat-card warning">
          <span className="stat-label">Pending Requests</span>
          <span className="stat-value">{adminUsers.filter(u => u.status === 'pending').length}</span>
        </div>
        <div className="figma-stat-card success">
          <span className="stat-label">Approved Users</span>
          <span className="stat-value">{adminUsers.filter(u => u.status === 'approved').length}</span>
        </div>
        <div className="figma-stat-card info">
          <span className="stat-label">Administrators</span>
          <span className="stat-value">{adminUsers.filter(u => u.role === 'admin').length}</span>
        </div>
        <div className="figma-stat-card danger">
          <span className="stat-label">Rejected / Revoked</span>
          <span className="stat-value">{adminUsers.filter(u => u.status === 'rejected').length}</span>
        </div>
      </div>

      <div className="figma-card" style={{ marginTop: 24 }}>
        <div className="figma-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div className="card-title-group">
            <div className="card-icon-box">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
              </svg>
            </div>
            <div>
              <h2 className="figma-card-title">User Access Administration</h2>
              <p className="figma-card-subtitle">Manage teammate access permissions and administrator privileges</p>
            </div>
          </div>

          {/* Sub-tabs pills */}
          <div className="figma-sub-tabs">
            <button 
              className={`sub-tab-btn ${adminTab === 'pending' ? 'active' : ''}`}
              onClick={() => setAdminTab('pending')}
            >
              Pending ({adminUsers.filter(u => u.status === 'pending').length})
            </button>
            <button 
              className={`sub-tab-btn ${adminTab === 'approved' ? 'active' : ''}`}
              onClick={() => setAdminTab('approved')}
            >
              Approved ({adminUsers.filter(u => u.status === 'approved').length})
            </button>
            <button 
              className={`sub-tab-btn ${adminTab === 'rejected' ? 'active' : ''}`}
              onClick={() => setAdminTab('rejected')}
            >
              Rejected ({adminUsers.filter(u => u.status === 'rejected').length})
            </button>
            <button 
              className={`sub-tab-btn ${adminTab === 'all' ? 'active' : ''}`}
              onClick={() => setAdminTab('all')}
            >
              All Users ({adminUsers.length})
            </button>
          </div>
        </div>

        {/* Users Table */}
        <div className="figma-table-wrapper">
          {adminLoading ? (
            <div className="table-loading-state">
              <span className="btn-spinner" style={{ borderColor: '#F59E0B', borderTopColor: 'transparent' }}></span>
              <span>Loading user records...</span>
            </div>
          ) : (
            <table className="figma-admin-table">
              <thead>
                <tr>
                  <th>User / Email</th>
                  <th>Registered</th>
                  <th>Status</th>
                  <th>Role</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {adminUsers
                  .filter(u => adminTab === 'all' || u.status === adminTab)
                  .map(u => {
                    const isPrimaryAdmin = (u.email || '').toLowerCase() === 's.giri@quintype.com';
                    const displayName = formatDisplayName(u.name, u.email);
                    const userInitial = displayName.charAt(0).toUpperCase();

                    return (
                      <tr key={u.user_id}>
                        <td>
                          <div className="user-table-cell">
                            <div className="user-table-avatar">{userInitial}</div>
                            <div>
                              <div className="user-table-name">
                                {displayName}
                                {u.isPreauthorized && (
                                  <span className="preauth-badge">Pre-authorized</span>
                                )}
                              </div>
                              <div className="user-table-email">{u.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="user-date-cell">
                          {u.created_at ? new Date(u.created_at).toLocaleDateString() : 'N/A'}
                        </td>
                        <td>
                          <span className={`status-pill ${u.status === 'approved' ? 'approved' : u.status === 'rejected' ? 'rejected' : 'pending'}`}>
                            {u.status}
                          </span>
                        </td>
                        <td>
                          {isPrimaryAdmin ? (
                            <span className="primary-admin-pill">PRIMARY ADMIN</span>
                          ) : (
                            <RoleDropdown
                              currentRole={u.role || 'user'}
                              onRoleChange={(newRole) => handleRoleChange(u.user_id, newRole)}
                            />
                          )}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="table-actions-cell">
                            {u.status === 'pending' && (
                              <>
                                <button 
                                  onClick={() => handleAdminAction('/api/admin/approve', u.user_id)} 
                                  className="action-btn success"
                                >
                                  Approve
                                </button>
                                <button 
                                  onClick={() => handleAdminAction('/api/admin/reject', u.user_id)} 
                                  className="action-btn danger"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {u.status === 'approved' && !isPrimaryAdmin && (
                              <button 
                                onClick={() => handleAdminAction('/api/admin/revoke', u.user_id)} 
                                className="action-btn revoke"
                              >
                                Revoke
                              </button>
                            )}
                            {u.status === 'rejected' && (
                              <button 
                                onClick={() => handleAdminAction('/api/admin/approve', u.user_id)} 
                                className="action-btn success"
                              >
                                Re-Approve
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

