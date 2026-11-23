const { useState, useEffect, useRef } = React;

function ProjectDropdown({ projects = [], selectedProject, onSelect }) {
  const [isOpen, setIsOpen] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const dropdownRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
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

  const filteredProjects = projects.filter(p =>
    !filterText || p.toLowerCase().includes(filterText.toLowerCase())
  );

  // Keyboard navigation
  useEffect(() => {
    function handleKeyDown(e) {
      if (!isOpen) return;

      if (e.key === 'Escape') {
        setIsOpen(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex(prev => (prev < filteredProjects.length - 1 ? prev + 1 : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex(prev => (prev > 0 ? prev - 1 : filteredProjects.length - 1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (highlightedIndex >= 0 && highlightedIndex < filteredProjects.length) {
          onSelect(filteredProjects[highlightedIndex]);
          setIsOpen(false);
          setFilterText('');
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, highlightedIndex, filteredProjects, onSelect]);

  return (
    <div className="custom-dropdown-container" ref={dropdownRef}>
      {/* Trigger Button */}
      <button
        type="button"
        className={`custom-dropdown-trigger ${isOpen ? 'active' : ''}`}
        onClick={() => setIsOpen(!isOpen)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <div className="dropdown-trigger-left">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="dropdown-folder-icon">
            <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
          </svg>
          <span className={selectedProject ? 'dropdown-value-selected' : 'dropdown-placeholder'}>
            {selectedProject || '-- Choose a Project Folder --'}
          </span>
        </div>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          className={`dropdown-chevron ${isOpen ? 'rotate' : ''}`}
        >
          <polyline points="6 9 12 15 18 9"></polyline>
        </svg>
      </button>

      {/* Animated Dropdown Menu */}
      {isOpen && (
        <div className="custom-dropdown-menu">
          {/* Quick Filter Box */}
          {projects.length > 5 && (
            <div className="dropdown-search-wrap">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2.2" className="dropdown-search-icon">
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
              <input
                type="text"
                className="dropdown-search-input"
                placeholder="Type to filter projects..."
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                autoFocus
              />
            </div>
          )}

          {/* Options List */}
          <div className="dropdown-options-scroll">
            {filteredProjects.length === 0 ? (
              <div className="dropdown-empty">No matching project found</div>
            ) : (
              filteredProjects.map((p, idx) => {
                const isSelected = p === selectedProject;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <div
                    key={p}
                    className={`dropdown-option-item ${isSelected ? 'selected' : ''} ${isHighlighted ? 'highlighted' : ''}`}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => {
                      onSelect(p);
                      setIsOpen(false);
                      setFilterText('');
                    }}
                  >
                    <div className="option-name-group">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="option-icon">
                        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
                      </svg>
                      <span>{p}</span>
                    </div>
                    {isSelected && (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#D97706" strokeWidth="2.5">
                        <polyline points="20 6 9 17 4 12"></polyline>
                      </svg>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

window.AuditTab = function AuditTab({
  projects,
  selectedProject,
  setSelectedProject,
  targetUrl,
  setTargetUrl,
  targetBranch,
  setTargetBranch,
  handleRunAudit,
  isAuditing,
  auditLogs,
  latestReportUrl,
  setAuditLogs,
  terminalRef
}) {
  return (
    <div className="tab-fade-in">
      {/* Main Audit Form Card */}
      <div className="figma-card">
        <div className="figma-card-header">
          <div className="card-title-group">
            <div className="card-icon-box">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="3"></circle>
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
              </svg>
            </div>
            <div>
              <h2 className="figma-card-title">Audit Configuration</h2>
              <p className="figma-card-subtitle">Select repository folder and target URL to execute Core Web Vitals diagnostic tests</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleRunAudit}>
          <div className="figma-form-grid">
            {/* Custom Animated Project Dropdown */}
            <div className="figma-form-group">
              <label className="figma-label">Target Project *</label>
              <ProjectDropdown
                projects={projects}
                selectedProject={selectedProject}
                onSelect={(proj) => setSelectedProject(proj)}
              />
            </div>

            <div className="figma-form-group">
              <label className="figma-label">Target URL (Optional)</label>
              <input
                type="url"
                className="figma-input"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="http://localhost:3000 or staging URL"
              />
            </div>

            <div className="figma-form-group">
              <label className="figma-label">Git Branch (Optional)</label>
              <input
                type="text"
                className="figma-input"
                value={targetBranch}
                onChange={(e) => setTargetBranch(e.target.value)}
                placeholder="master / main"
              />
            </div>
          </div>

          <div className="figma-form-actions">
            <button 
              type="submit" 
              disabled={isAuditing} 
              className="figma-btn-primary"
            >
              {isAuditing ? (
                <>
                  <span className="btn-spinner"></span>
                  <span>Running Inspector...</span>
                </>
              ) : (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polygon points="5 3 19 12 5 21 5 3"></polygon>
                  </svg>
                  <span>Run CWV Inspector</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Real-time Streaming Terminal */}
      {auditLogs && (
        <div className="figma-terminal-card" style={{ marginTop: 24 }}>
          <div className="terminal-topbar">
            <div className="terminal-title-group">
              <span className="pulse-indicator"></span>
              <span className="terminal-title">Live Audit Stream</span>
            </div>
            <div className="terminal-quick-actions">
              {latestReportUrl && (
                <a 
                  href={latestReportUrl} 
                  target="_blank" 
                  rel="noreferrer" 
                  className="terminal-view-btn"
                >
                  View Report ↗
                </a>
              )}
              <button 
                onClick={() => setAuditLogs('')} 
                className="terminal-clear-btn"
              >
                Clear
              </button>
            </div>
          </div>
          <pre ref={terminalRef} className="terminal-content">{auditLogs}</pre>
        </div>
      )}
    </div>
  );
};
