const { useState } = React;

window.HelpTab = function HelpTab({ setActiveTab }) {
  const [activeSection, setActiveSection] = useState('quickstart');

  return (
    <div className="tab-fade-in" style={{ maxWidth: 1040, margin: '0 auto' }}>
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

      {/* Top Banner Card */}
      <div className="figma-card">
        <div className="figma-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div className="card-title-group">
            <div className="card-icon-box" style={{ background: '#FEF3C7', color: '#D97706' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
              </svg>
            </div>
            <div>
              <h2 className="figma-card-title">Documentation &amp; User Manual</h2>
              <p className="figma-card-subtitle">Complete guide to running performance audits, AST correlation, and Core Web Vitals remediation</p>
            </div>
          </div>

          {/* Sub-tabs pills */}
          <div className="figma-sub-tabs">
            <button 
              className={`sub-tab-btn ${activeSection === 'quickstart' ? 'active' : ''}`}
              onClick={() => setActiveSection('quickstart')}
            >
              Quick Start
            </button>
            <button 
              className={`sub-tab-btn ${activeSection === 'metrics' ? 'active' : ''}`}
              onClick={() => setActiveSection('metrics')}
            >
              CWV Thresholds
            </button>
            <button 
              className={`sub-tab-btn ${activeSection === 'architecture' ? 'active' : ''}`}
              onClick={() => setActiveSection('architecture')}
            >
              Correlation Engine
            </button>
            <button 
              className={`sub-tab-btn ${activeSection === 'cli' ? 'active' : ''}`}
              onClick={() => setActiveSection('cli')}
            >
              CLI Reference
            </button>
            <button 
              className={`sub-tab-btn ${activeSection === 'rbac' ? 'active' : ''}`}
              onClick={() => setActiveSection('rbac')}
            >
              Roles &amp; Access
            </button>
          </div>
        </div>
      </div>

      {/* SECTION 1: Quick Start Guide */}
      {activeSection === 'quickstart' && (
        <div className="tab-fade-in" style={{ marginTop: 24 }}>
          <div className="figma-card">
            <h3 className="help-section-title">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
              </svg>
              <span>How to Use CWV Inspector</span>
            </h3>
            <p className="help-block-desc" style={{ marginBottom: 20 }}>
              CWV Inspector bridges the gap between synthetic Lighthouse runtime diagnostics and your local source code repository. Follow these simple steps to run your first performance diagnostic audit:
            </p>

            <div className="help-step-grid">
              <div className="help-step-card">
                <div className="step-num-badge">1</div>
                <div>
                  <h4 className="step-card-heading">Select Target Project Folder</h4>
                  <p className="step-card-text">
                    Open the <strong>Target Project</strong> animated dropdown on the Dashboard and pick the repository directory containing your application code (e.g. <code>CWV</code>, <code>malibu-advanced</code>).
                  </p>
                </div>
              </div>

              <div className="help-step-card">
                <div className="step-num-badge">2</div>
                <div>
                  <h4 className="step-card-heading">Configure Target URL</h4>
                  <p className="step-card-text">
                    Enter the URL you wish to test. This can be your local development server (e.g. <code>http://localhost:3000</code>) or any staging/production endpoint. You may optionally enter a Git branch name for tracking.
                  </p>
                </div>
              </div>

              <div className="help-step-card">
                <div className="step-num-badge">3</div>
                <div>
                  <h4 className="step-card-heading">Execute Audit &amp; Stream Output</h4>
                  <p className="step-card-text">
                    Click <strong>Run CWV Inspector</strong>. Headless Chrome will boot, simulate real-user page scrolling, measure Core Web Vitals, and output live diagnostic logs in the embedded terminal window.
                  </p>
                </div>
              </div>

              <div className="help-step-card">
                <div className="step-num-badge">4</div>
                <div>
                  <h4 className="step-card-heading">Review Interactive Reports &amp; PDF</h4>
                  <p className="step-card-text">
                    Navigate to <strong>Reports</strong> to view historical runs, CrUX field trends, and download executive 3-page PDF reports styled strictly with your engineering theme.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Core Web Vitals Thresholds */}
      {activeSection === 'metrics' && (
        <div className="tab-fade-in" style={{ marginTop: 24 }}>
          <div className="figma-card">
            <h3 className="help-section-title">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <circle cx="12" cy="12" r="10"></circle>
                <polyline points="12 6 12 12 16 14"></polyline>
              </svg>
              <span>Official Core Web Vitals Standards &amp; Thresholds</span>
            </h3>
            <p className="help-block-desc" style={{ marginBottom: 20 }}>
              Google evaluates websites based on three Core Web Vitals metrics representing loading, visual stability, and user responsiveness. The 75th percentile (p75) of real-user visits must meet the &quot;Good&quot; target.
            </p>

            <div className="help-metric-grid">
              {/* LCP Card */}
              <div className="help-metric-card">
                <div className="metric-header-row">
                  <div>
                    <span className="metric-short-name">LCP</span>
                    <span className="metric-full-name">Largest Contentful Paint</span>
                  </div>
                  <span className="metric-badge good">&le; 2.5s (Good)</span>
                </div>
                <p className="metric-explanation">
                  Measures perceived page load speed. Marks the point when the main content block (hero image, banner, or large heading) has rendered on screen.
                </p>
                <div className="metric-threshold-table">
                  <div className="threshold-row pass"><span>Good</span><span>&le; 2.5 seconds</span></div>
                  <div className="threshold-row warn"><span>Needs Improvement</span><span>2.5s &ndash; 4.0s</span></div>
                  <div className="threshold-row poor"><span>Poor</span><span>&gt; 4.0 seconds</span></div>
                </div>
                <div className="metric-remediation-tip">
                  <strong>Fixing LCP:</strong> Preload hero image via <code>&lt;link rel=&quot;preload&quot;&gt;</code>, enable server-side caching/CDN, and defer non-critical CSS/JS.
                </div>
              </div>

              {/* CLS Card */}
              <div className="help-metric-card">
                <div className="metric-header-row">
                  <div>
                    <span className="metric-short-name">CLS</span>
                    <span className="metric-full-name">Cumulative Layout Shift</span>
                  </div>
                  <span className="metric-badge good">&le; 0.1 (Good)</span>
                </div>
                <p className="metric-explanation">
                  Measures visual stability. Quantifies unexpected layout movements while users are reading content or interacting with the page.
                </p>
                <div className="metric-threshold-table">
                  <div className="threshold-row pass"><span>Good</span><span>&le; 0.1</span></div>
                  <div className="threshold-row warn"><span>Needs Improvement</span><span>0.1 &ndash; 0.25</span></div>
                  <div className="threshold-row poor"><span>Poor</span><span>&gt; 0.25</span></div>
                </div>
                <div className="metric-remediation-tip">
                  <strong>Fixing CLS:</strong> Always set explicit <code>width</code> and <code>height</code> attributes on images and ad containers; reserve aspect-ratio placeholders.
                </div>
              </div>

              {/* INP Card */}
              <div className="help-metric-card">
                <div className="metric-header-row">
                  <div>
                    <span className="metric-short-name">INP</span>
                    <span className="metric-full-name">Interaction to Next Paint</span>
                  </div>
                  <span className="metric-badge good">&le; 200ms (Good)</span>
                </div>
                <p className="metric-explanation">
                  Measures overall user interaction responsiveness throughout the session (clicking buttons, expanding menus, typing in search bars).
                </p>
                <div className="metric-threshold-table">
                  <div className="threshold-row pass"><span>Good</span><span>&le; 200 milliseconds</span></div>
                  <div className="threshold-row warn"><span>Needs Improvement</span><span>200ms &ndash; 500ms</span></div>
                  <div className="threshold-row poor"><span>Poor</span><span>&gt; 500 milliseconds</span></div>
                </div>
                <div className="metric-remediation-tip">
                  <strong>Fixing INP:</strong> Break up Long Animation Frames (LoAF &gt; 50ms) using <code>scheduler.yield()</code> or <code>requestIdleCallback()</code>; debounce heavy input handlers.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: Correlation Engine Architecture */}
      {activeSection === 'architecture' && (
        <div className="tab-fade-in" style={{ marginTop: 24 }}>
          <div className="figma-card">
            <h3 className="help-section-title">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <rect x="2" y="2" width="20" height="8" rx="2" ry="2"></rect>
                <rect x="2" y="14" width="20" height="8" rx="2" ry="2"></rect>
                <line x1="6" y1="6" x2="6.01" y2="6"></line>
                <line x1="6" y1="18" x2="6.01" y2="18"></line>
              </svg>
              <span>Dual-Mode Scanning &amp; Correlation Engine</span>
            </h3>
            <p className="help-block-desc" style={{ marginBottom: 20 }}>
              Standard Lighthouse tools only tell developers that an element shifted (e.g. <code>div.banner &gt; img.ad</code>). They cannot pinpoint which component template or CSS rule in your repository authored it. CWV Inspector solves this with a dual-pipeline architecture:
            </p>

            <div className="help-arch-grid">
              <div className="arch-card">
                <div className="arch-card-header">
                  <div className="arch-step-circle">1</div>
                  <h4>Synthetic Runtime Pipeline</h4>
                </div>
                <p>
                  Puppeteer boots Headless Chrome under 4x CPU throttling. It scrolls the page, measures frame shifts, and records Long Animation Frames (LoAF) and DOM shift vectors.
                </p>
              </div>

              <div className="arch-card">
                <div className="arch-card-header">
                  <div className="arch-step-circle">2</div>
                  <h4>Static AST Source Pipeline</h4>
                </div>
                <p>
                  Recursively traverses your local project files (<code>.jsx</code>, <code>.tsx</code>, <code>.ejs</code>, <code>.css</code>) using <code>@babel/parser</code>. Builds an index of JSX elements, CSS selectors, and exact source file lines.
                </p>
              </div>

              <div className="arch-card highlight">
                <div className="arch-card-header">
                  <div className="arch-step-circle accent">3</div>
                  <h4>Correlation Engine</h4>
                </div>
                <p>
                  Correlates runtime shift selectors and heavy script signatures with the static AST index. Produces high-confidence file paths and line numbers for direct developer remediation.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: CLI Tool Reference */}
      {activeSection === 'cli' && (
        <div className="tab-fade-in" style={{ marginTop: 24 }}>
          <div className="figma-card">
            <h3 className="help-section-title">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <polyline points="4 17 10 11 4 5"></polyline>
                <line x1="12" y1="19" x2="20" y2="19"></line>
              </svg>
              <span>Command-Line Interface (`bin/cwv.js`)</span>
            </h3>
            <p className="help-block-desc" style={{ marginBottom: 16 }}>
              In addition to the web dashboard, CWV Inspector includes a standalone CLI tool for CI/CD pipelines and developer terminals:
            </p>

            <div className="help-code-block">
              <div className="code-header">
                <span>Analyze Live Page Against Local Source</span>
                <span className="code-lang">BASH</span>
              </div>
              <pre className="code-body">
                <code>node bin/cwv.js analyze https://example.com --path /path/to/source --format json</code>
              </pre>
            </div>

            <div className="help-code-block" style={{ marginTop: 14 }}>
              <div className="code-header">
                <span>Run with Custom Interaction Probing &amp; Markdown Report</span>
                <span className="code-lang">BASH</span>
              </div>
              <pre className="code-body">
                <code>node bin/cwv.js analyze https://example.com --path /path/to/source --interactions interactions.json --format md</code>
              </pre>
            </div>

            <div className="cli-flags-table-wrap" style={{ marginTop: 20 }}>
              <table className="figma-admin-table" style={{ fontSize: '0.82rem' }}>
                <thead>
                  <tr>
                    <th>Flag</th>
                    <th>Type</th>
                    <th>Description</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><code>--path &lt;dir&gt;</code></td>
                    <td>String</td>
                    <td>Absolute or relative path to the local source code repository.</td>
                  </tr>
                  <tr>
                    <td><code>--format &lt;fmt&gt;</code></td>
                    <td>json | md | html | console</td>
                    <td>Output report format (default: <code>json</code>).</td>
                  </tr>
                  <tr>
                    <td><code>--interactions &lt;file&gt;</code></td>
                    <td>JSON file</td>
                    <td>Array of click/type selectors to probe for INP latency.</td>
                  </tr>
                  <tr>
                    <td><code>--verify</code></td>
                    <td>Flag</td>
                    <td>Applies diffs to an isolated copy and runs 5 verification samples.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 5: Roles & Access Control */}
      {activeSection === 'rbac' && (
        <div className="tab-fade-in" style={{ marginTop: 24 }}>
          <div className="figma-card">
            <h3 className="help-section-title">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
              </svg>
              <span>User Roles &amp; Security Permissions</span>
            </h3>
            <p className="help-block-desc" style={{ marginBottom: 20 }}>
              CWV Inspector uses Google OAuth single sign-on paired with database-backed Role-Based Access Control (RBAC):
            </p>

            <div className="help-rbac-grid">
              <div className="rbac-card">
                <div className="rbac-badge user">USER (Teammate)</div>
                <h4 style={{ margin: '10px 0 6px 0', fontSize: '0.92rem', color: 'var(--text-main)' }}>Standard Diagnostic Access</h4>
                <ul className="rbac-list">
                  <li>Run Core Web Vitals audits on configured projects</li>
                  <li>Inspect real-time terminal audit streaming</li>
                  <li>View historical reports and CrUX trend graphs</li>
                  <li>Download 3-page executive PDF diagnostic summaries</li>
                  <li>Edit personal profile display name</li>
                </ul>
              </div>

              <div className="rbac-card admin">
                <div className="rbac-badge admin">ADMIN (Administrator)</div>
                <h4 style={{ margin: '10px 0 6px 0', fontSize: '0.92rem', color: 'var(--text-main)' }}>Full Administrative Privileges</h4>
                <ul className="rbac-list">
                  <li>All privileges granted to standard users</li>
                  <li>Exclusive access to the <strong>Admin Portal</strong></li>
                  <li>Review and approve or reject pending teammate registrations</li>
                  <li>Assign and revoke administrator privileges via animated role dropdown</li>
                  <li>Access protected <code>/api/admin/*</code> management endpoints</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
