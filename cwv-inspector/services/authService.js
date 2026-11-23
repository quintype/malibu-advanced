import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(__dirname, '..', '.env');

// Parse .env if exists without external dependency
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  envContent.split(/\r?\n/).forEach(line => {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
      const idx = trimmed.indexOf('=');
      const key = trimmed.slice(0, idx).trim();
      const val = trimmed.slice(idx + 1).trim().replace(/^['"](.*)['"]$/, '$1');
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  });
}

const supabaseUrl = process.env.SUPABASE_URL || 'https://ucwxjcdzpmnjamhzzmcm.supabase.co';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE;
const initialAdminEmail = (process.env.INITIAL_ADMIN_EMAIL || '').trim().toLowerCase();
const whitelistFile = path.join(__dirname, '..', 'data', 'admin_whitelist.json');

export function formatNameFromEmail(email) {
  if (!email) return 'Teammate';
  const prefix = email.split('@')[0];
  // Remove numbers and replace delimiters with space
  const clean = prefix.replace(/[0-9]+/g, ' ').replace(/[._-]+/g, ' ').trim();
  if (!clean) return prefix;
  return clean
    .split(/\s+/)
    .filter(Boolean)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

export function extractBestName(userObj, email) {
  const meta = userObj?.user_metadata || userObj?.raw_user_meta_data || {};
  let name = meta.full_name || meta.name;
  if (!name && (meta.given_name || meta.first_name)) {
    const first = meta.given_name || meta.first_name || '';
    const last = meta.family_name || meta.last_name || '';
    name = `${first} ${last}`.trim();
  }
  if (!name && meta.given_name) {
    name = meta.given_name;
  }
  if (name && name.trim() && name.toLowerCase() !== 'unnamed user' && name.toLowerCase() !== 'user') {
    return name.trim();
  }
  return formatNameFromEmail(email || userObj?.email);
}

export function getAdminWhitelist() {
  try {
    if (fs.existsSync(whitelistFile)) {
      return JSON.parse(fs.readFileSync(whitelistFile, 'utf8'));
    }
  } catch (_) {}
  return [];
}

export function addToAdminWhitelist(email) {
  try {
    const dir = path.dirname(whitelistFile);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const list = getAdminWhitelist();
    const clean = (email || '').toLowerCase().trim();
    if (clean && !list.includes(clean)) {
      list.push(clean);
      fs.writeFileSync(whitelistFile, JSON.stringify(list, null, 2), 'utf8');
    }
  } catch (err) {
    console.warn('Failed to save to admin whitelist:', err.message);
  }
}

export function removeFromAdminWhitelist(email) {
  try {
    const list = getAdminWhitelist();
    const clean = (email || '').toLowerCase().trim();
    const filtered = list.filter(e => e !== clean);
    if (filtered.length !== list.length) {
      fs.writeFileSync(whitelistFile, JSON.stringify(filtered, null, 2), 'utf8');
    }
  } catch (err) {
    console.warn('Failed to remove from admin whitelist:', err.message);
  }
}

let adminClient = null;
if (serviceRoleKey) {
  adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false }
  });
}

/**
 * Extracts and verifies JWT from incoming HTTP request.
 * Supports Authorization header ("Bearer <token>") and URL query param ("?token=<token>").
 */
export async function authenticateRequest(req, options = {}) {
  if (!adminClient) {
    return { authenticated: false, error: 'Supabase admin client not initialized' };
  }

  let token = null;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7).trim();
  } else if (req.headers.cookie) {
    const match = req.headers.cookie.match(/(?:^|;\s*)sb-access-token=([^;]+)/);
    if (match) {
      token = decodeURIComponent(match[1].trim());
    }
  }

  // Fallback to query param for backward compatibility if present
  if (!token) {
    try {
      const url = new URL(req.url, 'http://localhost');
      token = url.searchParams.get('token');
    } catch (_) {}
  }

  if (!token) {
    return { authenticated: false, error: 'No authorization token provided' };
  }

  try {
    const { data: { user }, error } = await adminClient.auth.getUser(token);
    if (error || !user) {
      return { authenticated: false, error: error?.message || 'Invalid or expired token' };
    }

    const access = await getOrCreateUserAccess(user, options);
    return { authenticated: true, user, access };
  } catch (err) {
    return { authenticated: false, error: err.message };
  }
}

/**
 * Retrieves user access row or creates one (pending or initial admin).
 */
export async function getOrCreateUserAccess(user, { reRequest = false } = {}) {
  if (!adminClient) throw new Error('Supabase admin client not configured');

  const email = (user.email || '').toLowerCase();
  const isAdminPreauthorized = (initialAdminEmail && email === initialAdminEmail) || getAdminWhitelist().includes(email);
  const defaultName = extractBestName(user, email);
  const metaStatus = user.app_metadata?.status;
  const metaRole = user.app_metadata?.role;

  // Try to find existing record in public.user_access
  try {
    const { data: existing, error: selectErr } = await adminClient
      .from('user_access')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!selectErr && existing) {
      let needsUpdate = false;
      const updates = { updated_at: new Date().toISOString() };

      if (isAdminPreauthorized && (existing.role !== 'admin' || existing.status !== 'approved')) {
        updates.role = 'admin';
        updates.status = 'approved';
        needsUpdate = true;
      }

      // If user attempted Google login or re-requested access after being revoked / rejected:
      if (!isAdminPreauthorized && reRequest && existing.status === 'rejected') {
        updates.status = 'pending';
        needsUpdate = true;
        try {
          await adminClient.auth.admin.updateUserById(user.id, {
            app_metadata: { status: 'pending' }
          });
        } catch (_) {}
      }

      // Automatically replace "Unnamed User" or missing name with Google/derived name
      if (!existing.name || existing.name === 'Unnamed User' || existing.name === 'User') {
        if (defaultName) {
          updates.name = defaultName;
          needsUpdate = true;
        }
      }

      if (needsUpdate) {
        try {
          const { data: updated, error: upErr } = await adminClient
            .from('user_access')
            .update(updates)
            .eq('user_id', user.id)
            .select()
            .single();

          if (!upErr && updated) return { ...updated, name: defaultName };
          if (upErr && updates.name) {
            delete updates.name;
            const { data: retryUpdated } = await adminClient
              .from('user_access')
              .update(updates)
              .eq('user_id', user.id)
              .select()
              .single();
            if (retryUpdated) return { ...retryUpdated, name: defaultName };
          }
        } catch (_) {}
        return { ...existing, ...updates, name: defaultName };
      }
      return { ...existing, name: existing.name || defaultName };
    }
  } catch (_) {}

  // If record not found, insert
  const baseRecord = {
    user_id: user.id,
    email: user.email,
    status: isAdminPreauthorized ? 'approved' : (metaStatus || 'pending'),
    role: isAdminPreauthorized ? 'admin' : (metaRole || 'user'),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

  try {
    // Try inserting with name column first
    const { data: inserted, error: insertErr } = await adminClient
      .from('user_access')
      .insert([{ ...baseRecord, name: defaultName }])
      .select()
      .single();

    if (!insertErr && inserted) {
      return inserted;
    }

    // If 'name' column does not exist in table, insert base record without 'name'
    if (insertErr && (insertErr.code === 'PGRST204' || insertErr.message?.includes('name'))) {
      const { data: baseInserted, error: baseErr } = await adminClient
        .from('user_access')
        .insert([baseRecord])
        .select()
        .single();

      if (!baseErr && baseInserted) {
        return { ...baseInserted, name: defaultName };
      }
    }
  } catch (_) {}

  return { ...baseRecord, name: defaultName };
}

/**
 * Admin action: list all user requests
 */
export async function listAllUsers() {
  if (!adminClient) throw new Error('Supabase admin client not configured');
  const whitelist = getAdminWhitelist();

  // 1. Fetch all registered auth users from Supabase Auth to extract Google profile names
  const authUsersMap = new Map();
  try {
    const { data: authData } = await adminClient.auth.admin.listUsers();
    if (authData?.users) {
      authData.users.forEach(u => {
        authUsersMap.set(u.id, u);
      });
    }
  } catch (err) {
    console.warn('listUsers error:', err.message);
  }

  // 2. Fetch public.user_access table
  let tableUsers = [];
  try {
    const { data, error } = await adminClient
      .from('user_access')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && data) {
      tableUsers = data;
    }
  } catch (_) {}

  // 3. Merge: ensure every user has their Google Name (not "Unnamed User")
  const mergedUsers = [];
  const processedUserIds = new Set();

  tableUsers.forEach(tUser => {
    processedUserIds.add(tUser.user_id);
    const authUser = authUsersMap.get(tUser.user_id);
    const bestName = extractBestName(authUser, tUser.email || authUser?.email);
    const hasValidName = tUser.name && tUser.name.trim() && tUser.name.toLowerCase() !== 'unnamed user' && tUser.name.toLowerCase() !== 'user';
    const finalName = hasValidName ? tUser.name.trim() : bestName;

    // Asynchronously fix in database if table had "Unnamed User" or missing name
    if (!hasValidName && bestName && bestName !== 'Teammate') {
      adminClient
        .from('user_access')
        .update({ name: bestName, updated_at: new Date().toISOString() })
        .eq('user_id', tUser.user_id)
        .then(() => {})
        .catch(() => {});
    }

    mergedUsers.push({
      ...tUser,
      name: finalName,
      email: tUser.email || authUser?.email,
      role: tUser.role || authUser?.app_metadata?.role || ((tUser.email || '').toLowerCase() === initialAdminEmail ? 'admin' : 'user'),
      status: tUser.status || authUser?.app_metadata?.status || 'pending'
    });
  });

  // Any auth users not yet in table
  authUsersMap.forEach((authUser, uid) => {
    if (!processedUserIds.has(uid)) {
      const email = authUser.email || '';
      const googleName = extractBestName(authUser, email);
      const isAdm = email.toLowerCase() === initialAdminEmail || whitelist.includes(email.toLowerCase());
      mergedUsers.push({
        user_id: uid,
        email: email,
        name: googleName,
        created_at: authUser.created_at,
        status: isAdm ? 'approved' : (authUser.app_metadata?.status || 'pending'),
        role: isAdm ? 'admin' : (authUser.app_metadata?.role || 'user')
      });
    }
  });

  return mergedUsers;
}

/**
 * Admin action: update user role ('admin' or 'user')
 */
export async function updateUserRole(targetUserId, newRole) {
  if (!adminClient) throw new Error('Supabase admin client not configured');
  if (!['admin', 'user'].includes(newRole)) {
    throw new Error('Invalid role. Must be admin or user');
  }

  if (targetUserId.startsWith('preauth-')) {
    const email = targetUserId.replace('preauth-', '');
    if (newRole === 'user') {
      removeFromAdminWhitelist(email);
    }
    return { user_id: targetUserId, email, role: newRole, status: 'approved' };
  }

  const { data: { user } } = await adminClient.auth.admin.getUserById(targetUserId);
  if (!user) throw new Error('User not found');

  if ((user.email || '').toLowerCase() === initialAdminEmail && newRole !== 'admin') {
    throw new Error('Cannot demote the primary initial administrator');
  }

  if (newRole === 'admin') {
    addToAdminWhitelist(user.email);
  } else {
    removeFromAdminWhitelist(user.email);
  }

  // 1. Update Supabase Auth app_metadata directly
  try {
    await adminClient.auth.admin.updateUserById(targetUserId, {
      app_metadata: { role: newRole }
    });
  } catch (err) {
    console.warn('Could not update role in app_metadata:', err.message);
  }

  // 2. Update user_access table
  try {
    const { data, error } = await adminClient
      .from('user_access')
      .update({ role: newRole, updated_at: new Date().toISOString() })
      .eq('user_id', targetUserId)
      .select()
      .maybeSingle();

    if (!error && data) return data;
  } catch (_) {}

  return {
    user_id: targetUserId,
    email: user.email,
    name: user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split('@')[0],
    role: newRole,
    status: user.app_metadata?.status || 'approved'
  };
}

/**
 * Admin action: Add or Pre-authorize an Administrator by email address
 */
export async function addAdminByEmail(targetEmail) {
  if (!adminClient) throw new Error('Supabase admin client not configured');
  const cleanEmail = (targetEmail || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please provide a valid email address');
  }

  addToAdminWhitelist(cleanEmail);

  // Check if user has already signed in
  const { data: authData } = await adminClient.auth.admin.listUsers();
  const existingUser = (authData?.users || []).find(u => (u.email || '').toLowerCase() === cleanEmail);

  if (existingUser) {
    await updateUserRole(existingUser.id, 'admin');
    await updateUserStatus(existingUser.id, 'approved');
    return {
      email: cleanEmail,
      status: 'approved',
      role: 'admin',
      registered: true,
      message: `User ${cleanEmail} has been promoted to Administrator and approved.`
    };
  }

  return {
    email: cleanEmail,
    status: 'approved',
    role: 'admin',
    registered: false,
    message: `Administrator pre-authorized! When ${cleanEmail} signs in with Google, they will automatically receive full Admin privileges.`
  };
}

/**
 * Admin action: update user status (approved / rejected / pending)
 */
export async function updateUserStatus(targetUserId, newStatus) {
  if (!adminClient) throw new Error('Supabase admin client not configured');
  if (!['approved', 'rejected', 'pending'].includes(newStatus)) {
    throw new Error('Invalid status');
  }

  // 1. Always update Supabase Auth app_metadata directly in Supabase
  try {
    await adminClient.auth.admin.updateUserById(targetUserId, {
      app_metadata: { status: newStatus }
    });
  } catch (authErr) {
    console.warn('Could not update user app_metadata:', authErr.message);
  }

  // 2. Also update public.user_access table if permissions permit
  try {
    const { data, error } = await adminClient
      .from('user_access')
      .update({ status: newStatus, updated_at: new Date().toISOString() })
      .eq('user_id', targetUserId)
      .select()
      .maybeSingle();

    if (!error && data) {
      return data;
    }
  } catch (_) {}

  // 3. Fallback return user state from Supabase
  try {
    const { data: { user } } = await adminClient.auth.admin.getUserById(targetUserId);
    return {
      user_id: targetUserId,
      email: user?.email,
      name: user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email?.split('@')[0],
      status: newStatus,
      role: (user?.email || '').toLowerCase() === initialAdminEmail ? 'admin' : (user?.app_metadata?.role || 'user')
    };
  } catch (_) {
    return { user_id: targetUserId, status: newStatus };
  }
}

/**
 * User action: update own profile (name)
 */
export async function updateUserProfile(userId, { name }) {
  if (!adminClient) throw new Error('Supabase admin client not configured');
  const safeName = (name || '').trim();

  // 1. Update Supabase Auth metadata (stored directly in Supabase auth.users)
  try {
    await adminClient.auth.admin.updateUserById(userId, {
      user_metadata: { full_name: safeName, name: safeName }
    });
  } catch (authErr) {
    console.warn('Could not update auth metadata:', authErr.message);
  }

  // 2. Update user_access table in public schema
  try {
    const { data, error } = await adminClient
      .from('user_access')
      .update({ name: safeName, updated_at: new Date().toISOString() })
      .eq('user_id', userId)
      .select()
      .maybeSingle();

    if (error) {
      console.warn('user_access table update:', error.message);
      return { user_id: userId, name: safeName, status: 'approved' };
    }
    return data || { user_id: userId, name: safeName, status: 'approved' };
  } catch (err) {
    console.warn('Database user_access error:', err.message);
    return { user_id: userId, name: safeName, status: 'approved' };
  }
}

/**
 * User action: re-request access after being revoked / rejected.
 * Transitions status back to 'pending' so administrators see the request in Pending Requests.
 */
export async function reRequestAccess(userId) {
  return await updateUserStatus(userId, 'pending');
}

