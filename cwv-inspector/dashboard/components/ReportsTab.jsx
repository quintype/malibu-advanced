window.ReportsTab = function ReportsTab({
  reports,
  searchReport,
  setSearchReport,
  withToken,
  totalReportsCount,
  setActiveTab
}) {
  const filteredProjects = reports.map(projObj => {
    const q = (searchReport || '').trim().toLowerCase();
    const runs = (projObj.runs || []).filter(r => {
      if (!q) return true;
      return (
        (projObj.project && projObj.project.toLowerCase().includes(q)) ||
        (r.html && r.html.toLowerCase().includes(q)) ||
        (r.pdf && r.pdf.toLowerCase().includes(q))
      );
    });
    return { ...projObj, runs };
  }).filter(p => p.runs.length > 0);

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

      <div className="figma-card">
        <div className="figma-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div className="card-title-group">
            <div className="card-icon-box">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
              </svg>
            </div>
            <div>
              <h2 className="figma-card-title">Generated CWV Reports</h2>
              <p className="figma-card-subtitle">{totalReportsCount} completed audit runs available across projects</p>
            </div>
          </div>

          <div style={{ minWidth: 260 }}>
            <input
              type="text"
              placeholder="Search reports by project or filename..."
              value={searchReport}
              onChange={(e) => setSearchReport(e.target.value)}
              className="figma-input"
              style={{ fontSize: '0.88rem', padding: '10px 14px' }}
            />
          </div>
        </div>

        {filteredProjects.length === 0 ? (
          <div className="empty-state-box">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.5">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
              <polyline points="14 2 14 8 20 8"></polyline>
            </svg>
            <p>No audit reports found matching your search. Run an audit to generate one!</p>
          </div>
        ) : (
          <div className="reports-projects-list">
            {filteredProjects.map(projObj => (
              <div key={projObj.project} className="project-report-group">
                <div className="project-group-header">
                  <div className="project-badge-title">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="2">
                      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
                    </svg>
                    <span>{projObj.project}</span>
                  </div>
                  <span className="project-run-count">
                    {projObj.runs.length} run{projObj.runs.length !== 1 ? 's' : ''}
                  </span>
                </div>

                <div className="run-items-container">
                  {projObj.runs.map(run => {
                    const dateObj = new Date(run.timestamp > 10000000000 ? run.timestamp : run.timestamp * 1000);
                    const dateStr = isNaN(dateObj.getTime())
                      ? `Run #${run.timestamp}`
                      : `${dateObj.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} at ${dateObj.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;

                    return (
                      <div key={run.timestamp} className="figma-run-row">
                        <div className="run-info-left">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2">
                            <circle cx="12" cy="12" r="10"></circle>
                            <polyline points="12 6 12 12 16 14"></polyline>
                          </svg>
                          <span className="run-timestamp-text">{dateStr}</span>
                          {run.pdfAiEnriched && (
                            <span className="figma-badge success">AI ENRICHED</span>
                          )}
                        </div>

                        <div className="run-actions-right">
                          {run.html && (
                            <a
                              href={withToken(run.html)}
                              target="_blank"
                              rel="noreferrer"
                              className="figma-btn-sm primary"
                            >
                              <span>&lt;/&gt; HTML Report</span>
                              <span>↗</span>
                            </a>
                          )}
                          {run.pdf && (
                            <a
                              href={withToken(run.pdf)}
                              target="_blank"
                              rel="noreferrer"
                              className="figma-btn-sm secondary"
                            >
                              PDF
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

