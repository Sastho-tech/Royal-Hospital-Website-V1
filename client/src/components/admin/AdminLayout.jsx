import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import RoyalLogo from '../RoyalLogo.jsx';
import { useAdminAuth } from '../../context/AdminAuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { localizeRoleName } from '../../utils/i18n.js';
import { ADMIN_BASE_PATH } from '../../utils/adminRedirect.js';

const NAV_GROUPS = [
  {
    label: 'Clinical & Operations',
    bn: 'হাসপাতাল পরিচালনা',
    items: [
      { to: `${ADMIN_BASE_PATH}/dashboard`, label: 'Dashboard', bn: 'ড্যাশবোর্ড', perms: ['dashboard.view'] },
      {
        to: `${ADMIN_BASE_PATH}/appointments`,
        label: 'Appointments',
        bn: 'অ্যাপয়েন্টমেন্ট',
        perms: ['appointments.view', 'appointments.view_own', 'appointments.view_department'],
      },
      { to: `${ADMIN_BASE_PATH}/messages`, label: 'Contact Messages', bn: 'যোগাযোগ বার্তা', perms: ['appointments.view'] },
      { to: `${ADMIN_BASE_PATH}/patients`, label: 'Patients', bn: 'রোগী তালিকা', perms: ['patients.view'] },
      { to: `${ADMIN_BASE_PATH}/doctors`, label: 'Doctors', bn: 'ডাক্তার তালিকা', perms: ['doctors.view'] },
      { to: `${ADMIN_BASE_PATH}/departments`, label: 'Departments', bn: 'ডিপার্টমেন্টসমূহ', perms: ['departments.view'] },
      { to: `${ADMIN_BASE_PATH}/services`, label: 'Services & Packages', bn: 'রোগ নির্ণয় সেবা ও প্যাকেজ', perms: ['services.view'] },
    ],
  },
  {
    label: 'Public Website CMS',
    bn: 'ওয়েবসাইট কনটেন্ট',
    items: [
      { to: `${ADMIN_BASE_PATH}/posts`, label: 'Blog & News', bn: 'ব্লগ ও সংবাদ', perms: ['content.view'] },
      { to: `${ADMIN_BASE_PATH}/gallery`, label: 'Gallery & Posters', bn: 'গ্যালারি ও পোস্টার', perms: ['media.manage', 'content.view'] },
      { to: `${ADMIN_BASE_PATH}/content`, label: 'Site Sections', bn: 'ওয়েবসাইট সেকশন', perms: ['content.view'] },
    ],
  },
  {
    label: 'Governance & Security',
    bn: 'অ্যাক্সেস ও নিরাপত্তা',
    items: [
      { to: `${ADMIN_BASE_PATH}/staff`, label: 'Staff Accounts', bn: 'স্টাফ অ্যাকাউন্ট', perms: ['staff.view'] },
      { to: `${ADMIN_BASE_PATH}/roles`, label: 'Roles & Permissions', bn: 'রোল ও পারমিশন', perms: ['roles.manage'] },
      { to: `${ADMIN_BASE_PATH}/reports`, label: 'Reports', bn: 'রিপোর্ট', perms: ['reports.view'] },
      { to: `${ADMIN_BASE_PATH}/activity-logs`, label: 'Activity Logs', bn: 'অ্যাক্টিভিটি লগ', perms: ['audit_logs.view'] },
      { to: `${ADMIN_BASE_PATH}/settings`, label: 'Security Settings', bn: 'নিরাপত্তা সেটিংস', perms: ['settings.manage'] },
    ],
  },
];

const ROUTE_LABELS = {
  '/admin/dashboard': { en: 'Overview Dashboard', bn: 'ওভারভিউ ড্যাশবোর্ড' },
  '/admin/appointments': { en: 'Appointments List', bn: 'অ্যাপয়েন্টমেন্ট তালিকা' },
  '/admin/messages': { en: 'Contact Messages', bn: 'যোগাযোগ বার্তা' },
  '/admin/patients': { en: 'Online Registered Patients', bn: 'অনলাইনে নিবন্ধিত রোগী' },
  '/admin/doctors': { en: 'Doctors Directory', bn: 'ডাক্তারদের তালিকা' },
  '/admin/departments': { en: 'Departments & Specialties', bn: 'আমাদের ডিপার্টমেন্টসমূহ' },
  '/admin/services': { en: 'Services & Health Packages', bn: 'রোগ নির্ণয় সেবা ও স্বাস্থ্য পরীক্ষা' },
  '/admin/posts': { en: 'Blog & News Publishing', bn: 'ব্লগ ও সংবাদ প্রকাশনা' },
  '/admin/gallery': { en: 'Gallery & Promotional Posters', bn: 'গ্যালারি ও ডাক্তার পোস্টার' },
  '/admin/content': { en: 'Website Sections & Copy', bn: 'ওয়েবসাইট সেকশন ও তথ্য' },
  '/admin/staff': { en: 'Staff Account Management', bn: 'স্টাফ অ্যাকাউন্ট ব্যবস্থাপনা' },
  '/admin/roles': { en: 'Roles & Permissions (RBAC)', bn: 'রোল ও পারমিশন (RBAC)' },
  '/admin/reports': { en: 'Operational Reports', bn: 'হাসপাতাল রিপোর্ট' },
  '/admin/activity-logs': { en: 'Administrative Activity Logs', bn: 'অ্যাডমিন অ্যাক্টিভিটি লগ' },
  '/admin/settings': { en: 'Security & System Settings', bn: 'নিরাপত্তা ও সিস্টেম সেটিংস' },
  '/admin/account': { en: 'My Account & Security', bn: 'আমার অ্যাকাউন্ট ও নিরাপত্তা' },
};

export default function AdminLayout() {
  const { user, canAny, logout } = useAdminAuth();
  const { lang, toggleLang, L } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  const routeEntry = ROUTE_LABELS[location.pathname];
  const currentLabel = routeEntry ? L(routeEntry.en, routeEntry.bn) : L('Administration', 'অ্যাডমিন পোর্টাল');

  const handleSignOut = async () => {
    navigate(`${ADMIN_BASE_PATH}/login`, { replace: true });
    await logout();
  };

  return (
    <div className="admin-workspace">
      <aside className="admin-sidebar">
        <div className="admin-sidebar-top">
          <div className="admin-sidebar-brand">
            <div className="admin-sidebar-logo-box">
              <RoyalLogo height={34} interactive={false} />
            </div>
            <span className="admin-sidebar-sub">
              {L('Hospital Admin Portal', 'হাসপাতাল অ্যাডমিন পোর্টাল')}
            </span>
          </div>

          <nav className="admin-nav" aria-label={L('Hospital administration modules', 'হাসপাতাল অ্যাডমিন মডিউলসমূহ')}>
            {NAV_GROUPS.map((group) => {
              const visibleItems = group.items.filter((item) => canAny(item.perms));
              if (visibleItems.length === 0) return null;
              return (
                <div key={group.label} className="admin-nav-group">
                  <span className="admin-nav-group-label">{L(group.label, group.bn)}</span>
                  {visibleItems.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) => `admin-nav-btn ${isActive ? 'active' : ''}`}
                    >
                      <span>{L(item.label, item.bn)}</span>
                    </NavLink>
                  ))}
                </div>
              );
            })}
          </nav>
        </div>

        <div className="admin-sidebar-footer">
          <NavLink
            to={`${ADMIN_BASE_PATH}/account`}
            className={({ isActive }) => `admin-user-card ${isActive ? 'active' : ''}`}
          >
            <strong>{user?.fullName}</strong>
            <span>
              {localizeRoleName(user?.roleName, lang)}
              {user?.departmentId ? ` · ${user.departmentId}` : ''}
            </span>
          </NavLink>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Link to="/" className="admin-sidebar-link">
              {L('Public Website ↗', 'মূল ওয়েবসাইট ↗')}
            </Link>
            <button type="button" className="admin-logout-btn" onClick={handleSignOut}>
              {L('Sign Out', 'সাইন আউট')}
            </button>
          </div>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div className="admin-breadcrumb">
            {L('Royal Hospital Admin', 'রয়েল হাসপাতাল অ্যাডমিন')} / <strong>{currentLabel}</strong>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="admin-role-meta">
              {localizeRoleName(user?.roleName, lang)} · {user?.email}
            </span>
            <button
              type="button"
              className="admin-lang-toggle"
              onClick={toggleLang}
              aria-label={lang === 'bn' ? 'Switch Admin Portal to English' : 'অ্যাডমিন পোর্টাল বাংলায় দেখুন'}
            >
              {lang === 'bn' ? 'EN' : 'বাংলা'}
            </button>
            <Link to="/" className="btn btn-outline admin-btn-sm">
              {L('Public Website ↗', 'মূল ওয়েবসাইট ↗')}
            </Link>
            <Link to={`${ADMIN_BASE_PATH}/account`} className="btn btn-outline admin-btn-sm">
              {L('Account Security', 'অ্যাকাউন্ট নিরাপত্তা')}
            </Link>
          </div>
        </header>

        <div className="admin-content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
