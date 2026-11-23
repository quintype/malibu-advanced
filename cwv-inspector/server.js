import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn, exec, execSync } from 'child_process';
import { CopilotService } from './services/copilotService.js';
import { analyzeIssueWithCopilot, enrichAuditWithCopilot, readIssueSourceExcerpt } from './analyzers/aiAdvisor.js';
import { httpGet } from './utils/httpGet.js';
import { authenticateRequest, listAllUsers, updateUserStatus, updateUserProfile, reRequestAccess, updateUserRole, addAdminByEmail } from './services/authService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let currentPort = 3000;

const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.jsx': 'text/javascript',
  '.json': 'application/json',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg'
};

// In-flight report enrichment tracking for deduplication
const inFlightEnrichments = new Map();

const server = http.createServer(async (req, res) => {
  // 1. Enforce local loopback connections by default
  const remoteAddress = req.socket?.remoteAddress;
  const isLoopback = remoteAddress === '127.0.0.1' ||
                     remoteAddress === '::1' ||
                     remoteAddress === '::ffff:127.0.0.1';

  if (!isLoopback && process.env.ALLOW_REMOTE_ACCESS !== 'true') {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: 'Forbidden: Local loopback connections only. Set ALLOW_REMOTE_ACCESS=true to enable remote access.' }));
    return;
  }

  // Allow top-level browser navigations (e.g. following links or OAuth redirects from Google/Supabase)
  const isNavigating = req.method === 'GET' && (req.headers['sec-fetch-mode'] === 'navigate' || req.headers['sec-fetch-dest'] === 'document');

  // 2. Enforce local-origin access control: block non-local or opaque origins
  const origin = req.headers.origin;
  if (origin && !isNavigating) {
    if (origin === 'null') {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Forbidden: Null or opaque origin is not permitted' }));
      return;
    }
    try {
      const originUrl = new URL(origin);
      if (originUrl.hostname !== 'localhost' && originUrl.hostname !== '127.0.0.1') {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Forbidden: Cross-origin access blocked' }));
        return;
      }
    } catch (_) {
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      res.end('Invalid Origin header');
      return;
    }
  }

  // 3. Block cross-site requests via Sec-Fetch-Site (modern browsers)
  if (req.headers['sec-fetch-site'] === 'cross-site' && !isNavigating) {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: 'Forbidden: Cross-site request blocked' }));
    return;
  }

  // 4. Validate Host header to guard against DNS rebinding attacks
  const host = req.headers.host;
  if (host && !process.env.ALLOW_REMOTE_HOSTS && process.env.ALLOW_REMOTE_ACCESS !== 'true') {
    const hostName = host.split(':')[0].toLowerCase();
    if (hostName !== 'localhost' && hostName !== '127.0.0.1' && !hostName.endsWith('.localhost')) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Forbidden: Untrusted Host header' }));
      return;
    }
  }

  const decodedUrl = decodeURIComponent(req.url);
  const parsedUrl = new URL(decodedUrl, `http://localhost:${currentPort}`);
  const pathname = parsedUrl.pathname;

  // 1. Auth & User Access Endpoints
  if (pathname === '/api/auth/me') {
    const isReRequest = parsedUrl.searchParams.get('re_request') === 'true';
    const auth = await authenticateRequest(req, { reRequest: isReRequest });
    if (!auth.authenticated) {
      sendJsonResponse(res, 401, { success: false, error: auth.error });
      return;
    }
    sendJsonResponse(res, 200, { success: true, user: auth.user, access: auth.access });
    return;
  }

  // Explicit Request Access Endpoint (for users re-requesting access after being revoked / denied)
  if (pathname === '/api/auth/request-access' && req.method === 'POST') {
    const auth = await authenticateRequest(req);
    if (!auth.authenticated) {
      sendJsonResponse(res, 401, { success: false, error: auth.error });
      return;
    }
    try {
      const updated = await reRequestAccess(auth.user.id);
      sendJsonResponse(res, 200, { success: true, access: updated });
    } catch (err) {
      sendJsonResponse(res, 500, { success: false, error: err.message });
    }
    return;
  }

  // Profile Update Endpoint
  if (pathname === '/api/profile' && req.method === 'POST') {
    const auth = await authenticateRequest(req);
    if (!auth.authenticated) {
      sendJsonResponse(res, 401, { success: false, error: auth.error });
      return;
    }
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      try {
        const payload = JSON.parse(body || '{}');
        const updated = await updateUserProfile(auth.user.id, { name: payload.name });
        sendJsonResponse(res, 200, { success: true, user: updated });
      } catch (err) {
        sendJsonResponse(res, 500, { success: false, error: err.message });
      }
    });
    return;
  }

  // 2. Admin Management Endpoints (requires role === 'admin' AND status === 'approved')
  if (pathname.startsWith('/api/admin/')) {
    const auth = await authenticateRequest(req);
    if (!auth.authenticated) {
      sendJsonResponse(res, 401, { success: false, error: auth.error });
      return;
    }
    if (auth.access?.role !== 'admin' || auth.access?.status !== 'approved') {
      sendJsonResponse(res, 403, { success: false, error: 'Forbidden: Administrator privileges required' });
      return;
    }

    if (pathname === '/api/admin/users' && req.method === 'GET') {
      try {
        const users = await listAllUsers();
        sendJsonResponse(res, 200, { success: true, users });
      } catch (err) {
        sendJsonResponse(res, 500, { success: false, error: err.message });
      }
      return;
    }

    if (['/api/admin/approve', '/api/admin/reject', '/api/admin/revoke'].includes(pathname) && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          if (!payload.userId) {
            sendJsonResponse(res, 400, { success: false, error: 'Missing userId parameter' });
            return;
          }
          const newStatus = pathname === '/api/admin/approve' ? 'approved' : 'rejected';
          const updated = await updateUserStatus(payload.userId, newStatus);
          sendJsonResponse(res, 200, { success: true, user: updated });
        } catch (err) {
          sendJsonResponse(res, 500, { success: false, error: err.message });
        }
      });
      return;
    }

    if (pathname === '/api/admin/role' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          if (!payload.userId || !payload.role) {
            sendJsonResponse(res, 400, { success: false, error: 'Missing userId or role parameter' });
            return;
          }
          const updated = await updateUserRole(payload.userId, payload.role);
          sendJsonResponse(res, 200, { success: true, user: updated });
        } catch (err) {
          sendJsonResponse(res, 500, { success: false, error: err.message });
        }
      });
      return;
    }

    if (pathname === '/api/admin/add-admin' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          if (!payload.email) {
            sendJsonResponse(res, 400, { success: false, error: 'Missing email parameter' });
            return;
          }
          const result = await addAdminByEmail(payload.email);
          sendJsonResponse(res, 200, { success: true, result });
        } catch (err) {
          sendJsonResponse(res, 500, { success: false, error: err.message });
        }
      });
      return;
    }

    sendJsonResponse(res, 404, { success: false, error: 'Not Found' });
    return;
  }

  // 3. Protect all core CWV routes & APIs
  const PROTECTED_CWV_ROUTES = [
    '/run-audit',
    '/reports-view',
    '/api/projects',
    '/api/reports',
    '/api/select-folder',
    '/api/check-deployment',
    '/api/ai-advice',
    '/api/enrich-report'
  ];

  if (process.env.NODE_ENV !== 'test' && PROTECTED_CWV_ROUTES.includes(pathname)) {
    const auth = await authenticateRequest(req);
    if (!auth.authenticated) {
      if (pathname === '/reports-view') {
        res.writeHead(302, { Location: '/login?redirect=' + encodeURIComponent(req.url) });
        res.end();
        return;
      }
      sendJsonResponse(res, 401, { success: false, error: auth.error || 'Authentication required' });
      return;
    }
    if (auth.access?.status !== 'approved') {
      sendJsonResponse(res, 403, {
        success: false,
        error: `Forbidden: Access status is "${auth.access?.status || 'pending'}". Administrator approval required.`
      });
      return;
    }
  }

  // Handle run-audit EventSource stream
  if (pathname === '/run-audit') {
    const rawProject = parsedUrl.searchParams.get('project');
    const auditUrlInput = parsedUrl.searchParams.get('url');
    const branchInput = parsedUrl.searchParams.get('branch');

    const parentDir = getProjectsParentDir(rawProject);
    const project = normalizeProjectInput(rawProject, parentDir);

    if (!project || !isSafeProjectName(project, parentDir)) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Invalid or unsafe project parameter' }));
      return;
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive'
    });

    const absoluteProjectPath = path.resolve(parentDir, project);
    
    // Spawn the audit.js script
    const scriptPath = path.join(__dirname, 'audit.js');
    const args = [scriptPath, absoluteProjectPath];
    if (auditUrlInput && auditUrlInput.trim() !== '') {
      args.push('--url', auditUrlInput.trim());
    }
    if (branchInput && branchInput.trim() !== '') {
      args.push('--branch', branchInput.trim());
    }

    const auditStartTime = Date.now();
    const child = spawn('node', args, {
      env: { ...process.env, FORCE_COLOR: '1' }
    });

    const sendSseMessage = (text) => {
      if (!text) return;
      const lines = text.toString().split(/\r?\n/);
      for (const line of lines) {
        res.write(`data: ${line}\n`);
      }
      res.write('\n');
    };

    child.stdout.on('data', (data) => {
      sendSseMessage(data);
    });

    child.stderr.on('data', (data) => {
      sendSseMessage(data);
    });

    child.on('close', (code) => {
      if (code !== 0) {
        sendSseMessage(`\n❌ Audit process exited with code ${code}`);
        res.write(`data: [ERROR]Audit process failed with exit code ${code}\n\n`);
        res.end();
        return;
      }
      // Find the freshly generated HTML report in the project's reports folder
      const candidateDirs = [
        { dir: path.join(absoluteProjectPath, 'reports'), proj: project },
        { dir: path.join(__dirname, 'reports'), proj: path.basename(__dirname) }
      ];
      let latestReport = '';
      for (const candidate of candidateDirs) {
        if (fs.existsSync(candidate.dir)) {
          const files = fs.readdirSync(candidate.dir)
            .filter(f => f.endsWith('.html'))
            .filter(f => {
              try {
                return fs.statSync(path.join(candidate.dir, f)).mtimeMs >= (auditStartTime - 5000);
              } catch (_) {
                return false;
              }
            })
            .sort((a, b) => {
              try {
                return fs.statSync(path.join(candidate.dir, b)).mtimeMs - fs.statSync(path.join(candidate.dir, a)).mtimeMs;
              } catch (_) {
                return b.localeCompare(a);
              }
            });
          if (files.length > 0) {
            latestReport = `/reports-view?project=${encodeURIComponent(candidate.proj)}&file=${encodeURIComponent(files[0])}&_nocache=${Date.now()}`;
            break;
          }
        }
      }
      if (latestReport) {
        res.write(`data: [COMPLETE]${latestReport}\n\n`);
      } else {
        res.write(`data: [ERROR]Audit finished but no new HTML report was generated.\n\n`);
      }
      res.end();
    });

    return;
  }

  // Handle reports-view mapping
  if (pathname === '/reports-view') {
    const rawProject = parsedUrl.searchParams.get('project');
    const filename = parsedUrl.searchParams.get('file');

    const parentDir = getProjectsParentDir(rawProject);
    const project = normalizeProjectInput(rawProject, parentDir);

    if (!project || !filename || !isSafeProjectName(project, parentDir) || !isSafeReportFile(filename)) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Invalid project or report file parameter' }));
      return;
    }

    const absoluteProjectPath = path.resolve(parentDir, project);
    const reportsDir = path.join(absoluteProjectPath, 'reports');
    const filePath = path.join(reportsDir, filename);

    try {
      const realFilePath = fs.realpathSync(filePath);
      const realReportsDir = fs.realpathSync(reportsDir);
      if (!realFilePath.startsWith(realReportsDir)) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Access denied: File escapes reports directory' }));
        return;
      }
    } catch (_) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Not Found');
      return;
    }

    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0'
      });
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Not Found');
    }
    return;
  }

  // API Endpoint: /api/select-folder
  if (pathname === '/api/select-folder') {
    // Execute AppleScript to open directory chooser on macOS
    const script = `osascript -e 'POSIX path of (choose folder with prompt "Select a project folder:")'`;
    exec(script, (err, stdout, stderr) => {
      if (err) {
        // If user cancels or if we are not on macOS, return cancelled
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ cancelled: true }));
        return;
      }
      const selectedPath = stdout.trim().replace(/\/+$/, '');
      const parentDir = getProjectsParentDir(selectedPath);
      const projectName = (selectedPath.startsWith(parentDir) ? path.relative(parentDir, selectedPath) : null) || path.basename(selectedPath);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ path: projectName, fullPath: selectedPath }));
    });
    return;
  }

  // API Endpoint: /api/check-deployment?url=...&project=...
  if (pathname === '/api/check-deployment') {
    const rawUrl = parsedUrl.searchParams.get('url');
    const rawProject = parsedUrl.searchParams.get('project');
    if (!rawUrl) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Missing url parameter' }));
      return;
    }

    let targetOrigin = rawUrl.trim();
    if (!/^https?:\/\//i.test(targetOrigin)) {
      targetOrigin = `https://${targetOrigin}`;
    }
    try {
      const parsed = new URL(targetOrigin);
      const roundTableUrl = `${parsed.origin}/round-table.txt?_ts=${Date.now()}`;
      const resp = await httpGet(roundTableUrl, 6000);

      if (!resp.ok) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, message: `round-table.txt returned ${resp.status}` }));
        return;
      }

      const text = await resp.text();
      const commitHashMatch = text.match(/^([0-9a-f]{7,40})\s+(.*)$/m);
      const deploymentMatch = text.match(/Deployment:\s*(\S+)/i);
      const buildDateMatch = text.match(/Build Date:\s*(.+)$/m);
      const commitDateMatch = text.match(/Commit Date:\s*(.+)$/m);
      const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
      const messageLine = lines.find(l => 
        !l.startsWith('Commit Date') && 
        !l.startsWith('Build Date') && 
        !l.startsWith('Deployment') && 
        !l.match(/^[0-9a-f]{7,40}\s+/)
      );

      const commitHash = commitHashMatch ? commitHashMatch[1] : null;
      let detectedBranch = null;

      if (commitHash && rawProject) {
        const parentDir = getProjectsParentDir(rawProject);
        const project = normalizeProjectInput(rawProject, parentDir);
        const projectPath = path.resolve(parentDir, project);
        if (fs.existsSync(path.join(projectPath, '.git'))) {
          try {
            const headBranches = execSync(`git for-each-ref --format="%(objectname:short) %(refname:short)" refs/heads/ refs/remotes/origin/`, {
              cwd: projectPath,
              encoding: 'utf8',
              stdio: ['ignore', 'pipe', 'ignore']
            });
            for (const line of headBranches.split('\n')) {
              const [h, ref] = line.trim().split(' ');
              if (h && (commitHash.startsWith(h) || h.startsWith(commitHash))) {
                detectedBranch = ref.replace(/^origin\//, '');
                break;
              }
            }
            if (!detectedBranch) {
              const branchOut = execSync(`git branch -a --contains ${commitHash}`, {
                cwd: projectPath,
                encoding: 'utf8',
                stdio: ['ignore', 'pipe', 'ignore']
              });
              const branchList = branchOut.split('\n')
                .map(b => b.replace(/^\*/, '').trim().replace(/^remotes\/origin\//, ''))
                .filter(b => b && !b.includes('HEAD ->'));

              if (branchList.includes('main')) detectedBranch = 'main';
              else if (branchList.includes('master')) detectedBranch = 'master';
              else if (branchList.length > 0) detectedBranch = branchList[0];
            }
          } catch (_) {}
        }
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        host: parsed.host,
        commit: commitHash,
        author: commitHashMatch ? commitHashMatch[2] : null,
        deploymentId: deploymentMatch ? deploymentMatch[1] : null,
        buildDate: buildDateMatch ? buildDateMatch[1] : null,
        commitDate: commitDateMatch ? commitDateMatch[1] : null,
        message: messageLine || null,
        detectedBranch
      }));
    } catch (fetchErr) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: fetchErr.message }));
    }
    return;
  }

  // API Endpoint: /api/projects
  if (pathname === '/api/projects') {
    const parentDir = getProjectsParentDir();
    try {
      const directories = fs.readdirSync(parentDir, { withFileTypes: true })
        .filter(dirent => dirent.isDirectory() && !dirent.name.startsWith('.'))
        .map(dirent => dirent.name);
      
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ projects: directories }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Internal Server Error');
    }
    return;
  }

  // API Endpoint: /api/reports
  if (pathname === '/api/reports') {
    const parentDir = getProjectsParentDir();
    const reportsList = [];
    try {
      const directories = fs.readdirSync(parentDir, { withFileTypes: true })
        .filter(dirent => dirent.isDirectory() && !dirent.name.startsWith('.'))
        .map(dirent => dirent.name);

      directories.forEach(proj => {
        const reportsDir = path.join(parentDir, proj, 'reports');
        if (fs.existsSync(reportsDir) && fs.statSync(reportsDir).isDirectory()) {
          const files = fs.readdirSync(reportsDir)
            .filter(f => (f.endsWith('.html') || f.endsWith('.pdf')) && !f.startsWith('e2e'))
            .sort((a, b) => b.localeCompare(a));

          if (files.length > 0) {
            const runsMap = {};
            files.forEach(file => {
              const match = file.match(/report-(\d+)\.(html|pdf)/);
              if (match) {
                const timestamp = match[1];
                const type = match[2];
                if (!runsMap[timestamp]) {
                  runsMap[timestamp] = {
                    timestamp: parseInt(timestamp),
                    html: null,
                    pdf: null,
                    pdfAiEnriched: false
                  };
                }
                runsMap[timestamp][type] = `/reports-view?project=${encodeURIComponent(proj)}&file=${encodeURIComponent(file)}`;

                // Inspect companion JSON to determine if PDF includes AI advice or reflects initial baseline
                const compJsonPath = path.join(reportsDir, `report-${timestamp}.json`);
                if (fs.existsSync(compJsonPath)) {
                  try {
                    const parsedJson = JSON.parse(fs.readFileSync(compJsonPath, 'utf8'));
                    runsMap[timestamp].pdfAiEnriched = Boolean(parsedJson?.pdfStatus?.aiEnriched);
                  } catch (_) {}
                }
              }
            });
            const runs = Object.values(runsMap).sort((a, b) => b.timestamp - a.timestamp);
            if (runs.length > 0) {
              reportsList.push({
                project: proj,
                runs: runs
              });
            }
          }
        }
      });

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ reports: reportsList }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Internal Server Error');
    }
    return;
  }

  // API Endpoint: /api/ai-advice (GitHub Copilot CWV Advisor)
  if (pathname === '/api/ai-advice') {
    if (req.method !== 'POST') {
      sendJsonResponse(res, 405, { success: false, error: 'Method Not Allowed' });
      return;
    }

    let body = '';
    const MAX_PAYLOAD_BYTES = 64 * 1024; // 64 KB safety bound
    let exceeded = false;

    req.on('data', chunk => {
      body += chunk;
      if (body.length > MAX_PAYLOAD_BYTES) {
        exceeded = true;
        sendJsonResponse(res, 413, { success: false, error: 'Payload Too Large (maximum 64KB)' });
        req.destroy();
      }
    });

    req.on('end', async () => {
      if (exceeded) return;

      let payload;
      try {
        payload = JSON.parse(body || '{}');
      } catch (_) {
        sendJsonResponse(res, 400, { success: false, error: 'Invalid JSON payload' });
        return;
      }

      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        sendJsonResponse(res, 400, { success: false, error: 'Request body must be a JSON object' });
        return;
      }

      const parentDir = path.dirname(__dirname);
      let issueToAnalyze = null;
      let targetContext = {};

      if (payload.context && typeof payload.context === 'object') {
        if (typeof payload.context.url === 'string') {
          targetContext.url = payload.context.url.slice(0, 500);
        }
      }

      // Approach 1: Reuse existing audit result via project + reportFile + issueIndex
      if ((payload.project || payload.reportFile) && payload.issueIndex !== undefined) {
        const { project: rawProject, reportFile, issueIndex } = payload;
        const parentDir = getProjectsParentDir(rawProject);
        const project = normalizeProjectInput(rawProject, parentDir);

        if (isSafeProjectName(project, parentDir) && isSafeReportFile(reportFile)) {
          const idx = Number(issueIndex);
          if (Number.isInteger(idx) && idx >= 0 && idx <= 1000) {
            const jsonFilename = reportFile.endsWith('.html') ? reportFile.replace(/\.html$/, '.json') : reportFile;
            const reportPath = path.join(parentDir, project, 'reports', jsonFilename);

            if (fs.existsSync(reportPath)) {
              try {
                const fileData = fs.readFileSync(reportPath, 'utf8');
                const parsedReport = JSON.parse(fileData);
                const issuesList = parsedReport.issues || (parsedReport.compiledResult && parsedReport.compiledResult.issues);

                if (Array.isArray(issuesList) && idx < issuesList.length) {
                  issueToAnalyze = issuesList[idx];
                  targetContext.projectPath = path.join(parentDir, project);
                  if (parsedReport.url && !targetContext.url) {
                    targetContext.url = parsedReport.url;
                  }
                }
              } catch (_) {}
            }
          }
        }
      }

      // If issueToAnalyze was not loaded from disk, check if issue was provided directly in payload
      if (!issueToAnalyze && payload.issue) {
        issueToAnalyze = validateIssueInput(payload.issue);
      }

      // If still no issueToAnalyze, validate parameters and return appropriate error
      if (!issueToAnalyze) {
        if (payload.project || payload.reportFile) {
          const { project: rawProject, reportFile } = payload;
          const parentDir = getProjectsParentDir(rawProject);
          const project = normalizeProjectInput(rawProject, parentDir);

          if (!isSafeProjectName(project, parentDir)) {
            sendJsonResponse(res, 400, { success: false, error: 'Invalid or unsafe project parameter' });
            return;
          }
          if (!isSafeReportFile(reportFile)) {
            sendJsonResponse(res, 400, { success: false, error: 'Invalid reportFile format (expected report-<timestamp>.json or .html)' });
            return;
          }
          sendJsonResponse(res, 404, { success: false, error: 'Report file or issue not found' });
          return;
        }

        sendJsonResponse(res, 400, {
          success: false,
          error: 'Must provide either a valid issue object or (project, reportFile, issueIndex) reference.'
        });
        return;
      }

      // Invoke Copilot AI Advisor
      try {
        const copilot = getCopilotService();
        const usageBefore = copilot.getUsageSummary();
        const advice = await analyzeIssueWithCopilot(issueToAnalyze, copilot, {
          timeoutMs: 60000,
          context: {
            ...targetContext,
            sourceExcerpt: readIssueSourceExcerpt(issueToAnalyze, targetContext.projectPath)
          }
        });
        const usage = usageDelta(usageBefore, copilot.getUsageSummary());

        if (payload.project && payload.reportFile && payload.issueIndex !== undefined) {
          try {
            const jsonFilename = payload.reportFile.endsWith('.html') ? payload.reportFile.replace(/\.html$/, '.json') : payload.reportFile;
            const targetParentDir = getProjectsParentDir(payload.project);
            const rPath = path.join(targetParentDir, payload.project, 'reports', jsonFilename);
            if (fs.existsSync(rPath)) {
              const fileData = fs.readFileSync(rPath, 'utf8');
              const reportJson = JSON.parse(fileData);
              const list = reportJson.issues || (reportJson.compiledResult && reportJson.compiledResult.issues);
              if (Array.isArray(list) && list[payload.issueIndex]) {
                list[payload.issueIndex].aiAdvice = advice;
                list[payload.issueIndex].aiStatus = 'completed';

                // Preserve existing aiEnriched state if initial PDF contained synchronous advice,
                // but mark synchronization as false since JSON/HTML now has subsequent changes
                const wasPdfInitiallyEnriched = Boolean(reportJson.pdfStatus?.aiEnriched);
                reportJson.pdfStatus = {
                  generated: true,
                  aiEnriched: wasPdfInitiallyEnriched,
                  synchronized: false,
                  notice: wasPdfInitiallyEnriched
                    ? 'Saved PDF includes initial AI recommendations, but is not synchronized with later single-issue updates. Use browser Print to PDF to export latest advice.'
                    : 'Saved PDF reflects the initial audit baseline without AI advice. Use browser Print to PDF to export updated advice.'
                };
                if (reportJson.aiAdvisor) {
                  reportJson.aiAdvisor.pdfSynchronized = false;
                }
                reportJson.copilotUsage = mergeUsageTotals(reportJson.copilotUsage, usage);

                fs.writeFileSync(rPath, JSON.stringify(reportJson, null, 2));
              }
            }
          } catch (_) {
            // Non-critical background save error
          }
        }

        sendJsonResponse(res, 200, {
          success: true,
          advice,
          copilotUsage: usage
        });
      } catch (err) {
        const sanitizedMsg = sanitizeServiceError(err);
        const isClientFailure = sanitizedMsg.includes('initialize') || sanitizedMsg.includes('auth');
        const isTimeout = sanitizedMsg.includes('timed out');
        const statusCode = isClientFailure || isTimeout ? 503 : 500;

        sendJsonResponse(res, statusCode, {
          success: false,
          error: 'Failed to generate Copilot advice',
          message: sanitizedMsg
        });
      }
    });

    return;
  }

  // API Endpoint: /api/enrich-report (Auto-enrich entire report with Copilot advice)
  if (pathname === '/api/enrich-report') {
    if (req.method !== 'POST') {
      sendJsonResponse(res, 405, { success: false, error: 'Method Not Allowed' });
      return;
    }

    let body = '';
    const MAX_PAYLOAD_BYTES = 64 * 1024;
    let exceeded = false;

    req.on('data', chunk => {
      body += chunk;
      if (body.length > MAX_PAYLOAD_BYTES) {
        exceeded = true;
        sendJsonResponse(res, 413, { success: false, error: 'Payload Too Large (maximum 64KB)' });
        req.destroy();
      }
    });

    req.on('end', async () => {
      if (exceeded) return;

      let payload;
      try {
        payload = JSON.parse(body || '{}');
      } catch (_) {
        sendJsonResponse(res, 400, { success: false, error: 'Invalid JSON payload' });
        return;
      }

      const { project: rawProject, reportFile } = payload || {};
      const parentDir = getProjectsParentDir(rawProject);
      const project = normalizeProjectInput(rawProject, parentDir);

      if (!isSafeProjectName(project, parentDir)) {
        sendJsonResponse(res, 400, { success: false, error: 'Invalid or unsafe project parameter' });
        return;
      }

      if (!isSafeReportFile(reportFile)) {
        sendJsonResponse(res, 400, { success: false, error: 'Invalid reportFile format (expected report-<timestamp>.json or .html)' });
        return;
      }

      const jsonFilename = reportFile.endsWith('.html') ? reportFile.replace(/\.html$/, '.json') : reportFile;
      const reportPath = path.join(parentDir, project, 'reports', jsonFilename);

      if (!fs.existsSync(reportPath)) {
        sendJsonResponse(res, 404, { success: false, error: `Report file "${jsonFilename}" not found` });
        return;
      }

      // Check if enrichment for this report is already running (deduplication)
      const enrichmentKey = `${project}:${jsonFilename}`;
      if (inFlightEnrichments.has(enrichmentKey)) {
        try {
          const result = await inFlightEnrichments.get(enrichmentKey);
          sendJsonResponse(res, 200, result);
        } catch (err) {
          sendJsonResponse(res, 500, { success: false, error: 'In-flight enrichment failed' });
        }
        return;
      }

      const enrichmentPromise = (async () => {
        const fileContent = fs.readFileSync(reportPath, 'utf8');
        const parsedReport = JSON.parse(fileContent);

        // Check if report is already fully completed
        if (parsedReport.aiAdvisor && parsedReport.aiAdvisor.status === 'completed') {
          return {
            success: true,
            aiAdvisor: parsedReport.aiAdvisor,
            pdfStatus: parsedReport.pdfStatus,
            issues: parsedReport.issues || (parsedReport.compiledResult && parsedReport.compiledResult.issues) || []
          };
        }

        const issuesList = parsedReport.issues || (parsedReport.compiledResult && parsedReport.compiledResult.issues) || [];
        const compiledResult = {
          scores: parsedReport.scores,
          issues: issuesList,
          summary: parsedReport.summary
        };

        const copilot = getCopilotService();
        const usageBefore = copilot.getUsageSummary();
        const maxIssues = Math.max(1, Number(payload.maxIssues || process.env.COPILOT_MAX_ISSUES) || 5);
        const enriched = await enrichAuditWithCopilot(compiledResult, {
          copilotService: copilot,
          url: parsedReport.url,
          projectPath: path.join(parentDir, project),
          maxIssues,
          severities: ['high', 'medium']
        });
        const usage = usageDelta(usageBefore, copilot.getUsageSummary());

        // Update JSON file on disk with clear PDF status distinction
        parsedReport.issues = enriched.issues;
        parsedReport.copilotUsage = mergeUsageTotals(parsedReport.copilotUsage, usage);
        parsedReport.aiAdvisor = {
          ...enriched.aiAdvisor,
          pdfSynchronized: false
        };
        const wasPdfInitiallyEnriched = Boolean(parsedReport.pdfStatus?.aiEnriched);
        parsedReport.pdfStatus = {
          generated: true,
          aiEnriched: wasPdfInitiallyEnriched,
          synchronized: false,
          notice: wasPdfInitiallyEnriched
            ? 'Saved PDF includes initial AI recommendations, but is not synchronized with post-audit enrichment. Use browser Print to PDF to export latest advice.'
            : 'Saved PDF reflects the initial audit baseline without AI advice. Use browser Print to PDF to export updated advice.'
        };
        fs.writeFileSync(reportPath, JSON.stringify(parsedReport, null, 2));

        return {
          success: true,
          aiAdvisor: parsedReport.aiAdvisor,
          pdfStatus: parsedReport.pdfStatus,
          copilotUsage: parsedReport.copilotUsage,
          issues: enriched.issues
        };
      })();

      inFlightEnrichments.set(enrichmentKey, enrichmentPromise);

      try {
        const result = await enrichmentPromise;
        sendJsonResponse(res, 200, result);
      } catch (err) {
        const sanitizedMsg = sanitizeServiceError(err);
        sendJsonResponse(res, 500, { success: false, error: sanitizedMsg });
      } finally {
        inFlightEnrichments.delete(enrichmentKey);
      }
    });

    return;
  }

  // Serve static dashboard assets from cwv-inspector/dashboard/
  const SPA_ROUTES = ['/', '/login', '/reports', '/profile', '/admin', '/help', '/index.html'];
  let targetPath = SPA_ROUTES.includes(pathname) ? '/index.html' : pathname;
  const localFilePath = path.join(__dirname, 'dashboard', targetPath);

  if (fs.existsSync(localFilePath) && fs.statSync(localFilePath).isFile()) {
    const ext = path.extname(localFilePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    fs.createReadStream(localFilePath).pipe(res);
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('404 Not Found');
  }
});

/**
 * Shared Copilot Service singleton instance
 */
let copilotServiceInstance = null;
export function getCopilotService() {
  if (!copilotServiceInstance) {
    copilotServiceInstance = new CopilotService();
  }
  return copilotServiceInstance;
}

export function resetCopilotService() {
  if (copilotServiceInstance) {
    copilotServiceInstance.stop().catch(() => {});
    copilotServiceInstance = null;
  }
}

/**
 * Helper to safely send JSON response with standard security headers
 */
function sendJsonResponse(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(JSON.stringify(data));
}

function usageDelta(before = {}, after = {}) {
  const fields = ['calls', 'inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'requestCostMultiplier'];
  const result = {};
  fields.forEach(field => { result[field] = Math.max(0, (Number(after[field]) || 0) - (Number(before[field]) || 0)); });
  result.byModel = {};
  for (const [model, totals] of Object.entries(after.byModel || {})) {
    const prior = before.byModel?.[model] || {};
    result.byModel[model] = {};
    fields.filter(field => field !== 'cacheReadTokens' && field !== 'cacheWriteTokens').forEach(field => {
      result.byModel[model][field] = Math.max(0, (Number(totals[field]) || 0) - (Number(prior[field]) || 0));
    });
  }
  return result;
}

function mergeUsageTotals(existing = {}, increment = {}) {
  const fields = ['calls', 'inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'requestCostMultiplier'];
  const result = {};
  fields.forEach(field => { result[field] = (Number(existing[field]) || 0) + (Number(increment[field]) || 0); });
  result.byModel = { ...(existing.byModel || {}) };
  for (const [model, totals] of Object.entries(increment.byModel || {})) {
    const prior = result.byModel[model] || {};
    const merged = { ...prior };
    Object.keys(totals).forEach(field => { merged[field] = (Number(prior[field]) || 0) + (Number(totals[field]) || 0); });
    result.byModel[model] = merged;
  }
  return result;
}

/**
 * Resolves the root directory containing project folders.
 * Checks PROJECTS_DIR env var, enclosing workspace root (if inside subproject),
 * or falls back to one level up.
 */
function getProjectsParentDir(project = null) {
  if (process.env.PROJECTS_DIR && fs.existsSync(process.env.PROJECTS_DIR)) {
    return path.resolve(process.env.PROJECTS_DIR);
  }
  const oneUp = path.dirname(__dirname);
  const twoUp = path.dirname(oneUp);

  if (project && typeof project === 'string') {
    const clean = project.trim().replace(/\/+$/, '');
    if (path.isAbsolute(clean)) {
      if (clean.startsWith(twoUp) && fs.existsSync(clean)) return twoUp;
      if (clean.startsWith(oneUp) && fs.existsSync(clean)) return oneUp;
    } else if (!clean.includes('..')) {
      if (fs.existsSync(path.resolve(twoUp, clean))) return twoUp;
      if (fs.existsSync(path.resolve(oneUp, clean))) return oneUp;
    }
  }

  // If oneUp is a project itself (e.g. malibu-advanced with a package.json)
  if (fs.existsSync(path.join(oneUp, 'package.json')) && path.basename(oneUp) !== 'cwv-inspector') {
    return twoUp;
  }
  return oneUp;
}

/**
 * Normalizes project input (supports absolute paths inside parentDir and relative project names).
 */
function normalizeProjectInput(project, parentDir) {
  if (!project || typeof project !== 'string') return '';
  const clean = project.trim().replace(/\/+$/, '');
  if (path.isAbsolute(clean)) {
    if (clean.startsWith(parentDir)) {
      return path.relative(parentDir, clean);
    }
  }
  return clean;
}

/**
 * Validates that project directory name is safe and exists within parent directory
 */
function isSafeProjectName(project, parentDir) {
  if (typeof project !== 'string' || !project.trim()) return false;
  if (project.includes('..') || project.includes('/') || project.includes('\\') || project.includes('\0')) {
    return false;
  }
  const resolved = path.resolve(parentDir, project);
  if (!resolved.startsWith(parentDir)) return false;
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) return false;
  try {
    const realTarget = fs.realpathSync(resolved);
    const realParent = fs.realpathSync(parentDir);
    if (!realTarget.startsWith(realParent)) {
      return false;
    }
  } catch (_) {
    return false;
  }
  return true;
}

/**
 * Validates report filename pattern
 */
function isSafeReportFile(filename) {
  if (typeof filename !== 'string') return false;
  if (filename.includes('/') || filename.includes('\\') || filename.includes('..') || filename.includes('\0')) return false;
  return /^report-\d+\.(json|html|pdf)$/.test(filename);
}

/**
 * Validates and sanitizes issue payload to prevent arbitrary prompt injection or excess size
 */
function validateIssueInput(issue) {
  if (!issue || typeof issue !== 'object' || Array.isArray(issue)) return null;
  if (typeof issue.message !== 'string' || !issue.message.trim() || issue.message.length > 500) {
    return null;
  }

  const sanitized = {
    message: String(issue.message).trim().slice(0, 500),
    cwv: issue.cwv ? String(issue.cwv).trim().slice(0, 20) : 'General',
    severity: issue.severity ? String(issue.severity).trim().slice(0, 20) : 'medium',
    type: issue.type ? String(issue.type).trim().slice(0, 50) : 'code',
    file: issue.file ? String(issue.file).trim().slice(0, 500) : 'Unknown file',
    line: issue.line !== undefined && issue.line !== null ? issue.line : '-',
    impact: issue.impact ? String(issue.impact).slice(0, 2000) : '',
    suggestion: issue.suggestion ? String(issue.suggestion).slice(0, 2000) : '',
    selector: issue.selector ? String(issue.selector).slice(0, 1000) : null,
    snippet: issue.snippet ? String(issue.snippet).slice(0, 2000) : null,
    score: typeof issue.score === 'number' ? issue.score : null,
    confidence: issue.confidence ? String(issue.confidence).slice(0, 30) : null,
    correlationState: issue.correlationState ? String(issue.correlationState).slice(0, 30) : null,
    inpPhase: issue.inpPhase ? String(issue.inpPhase).slice(0, 50) : null,
    callChainString: issue.callChainString ? String(issue.callChainString).slice(0, 1000) : null
  };

  if (Array.isArray(issue.evidence)) {
    sanitized.evidence = issue.evidence.slice(0, 20).map(e => String(e).slice(0, 500));
  } else if (typeof issue.evidence === 'string') {
    sanitized.evidence = [issue.evidence.slice(0, 500)];
  }

  if (Array.isArray(issue.occurrences)) {
    sanitized.occurrences = issue.occurrences.slice(0, 20).map(o => ({
      file: String(o.file || '').slice(0, 500),
      line: o.line !== undefined ? o.line : '-'
    }));
  }

  return sanitized;
}

/**
 * Sanitizes errors to prevent credential or internal path leakage
 */
function sanitizeServiceError(err) {
  if (!err) return 'Unknown error occurred';
  const msg = typeof err === 'string' ? err : err.message || String(err);
  return msg
    .replace(/gh[pousr]_[A-Za-z0-9_]{20,}/g, '[REDACTED_GITHUB_TOKEN]')
    .replace(/bearer\s+[A-Za-z0-9_.-]+/gi, 'Bearer [REDACTED_TOKEN]');
}

function startServer() {
  server.listen(currentPort);
}

server.on('listening', () => {
  console.log(`\n📶 Preview Server started successfully!`);
  console.log(`🌎 Open your browser and navigate to: http://localhost:${currentPort}\n`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log(`⚠️ Port ${currentPort} is already in use. Trying port ${currentPort + 1}...`);
    currentPort++;
    startServer();
  } else {
    console.error(`⚠️ Server error: ${err.message}`);
  }
});

if (process.env.NODE_ENV !== 'test') {
  startServer();
}

export { server };

