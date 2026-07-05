import React, { useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { usePermissions } from '../utils/permissions';
import { useApiData, useMutation } from '../utils/useApiData';
import { getById as getUserById, suspend, reinstate, flagUser } from '../api/users';
import * as notesApi from '../api/notes';
import * as transactionsApi from '../api/transactions';
import * as jobsApi from '../api/jobs';
import * as listingsApi from '../api/listings';
import * as disputesApi from '../api/disputes';
import * as assessmentsApi from '../api/assessments';
import { formatDate, formatDateTime, formatCurrency, getInitials, capitalizeWords } from '../utils/helpers';
import Header from '../components/layout/Header';
import StatusBadge from '../components/common/StatusBadge';
import Tabs from '../components/common/Tabs';
import NotesPanel from '../components/common/NotesPanel';
import ConfirmModal from '../components/common/ConfirmModal';
import DataTable from '../components/common/DataTable';
import { Mail, Phone, Star, PhilippinePeso, Ban, RotateCcw, Flag, MapPin, ClipboardCheck } from 'lucide-react';

export default function UserDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const { can } = usePermissions(currentUser?.role);
  const { addNotification } = useNotifications();

  const { data: user, loading, refetch } = useApiData(() => getUserById(id), [id], {
    defaultValue: null,
    transform: (r) => r?.data ?? r,
  });
  const [doAddNote] = useMutation(notesApi.add);
  const { data: userTransactions } = useApiData(() => transactionsApi.list({ userId: id, limit: 50 }), [id]);
  const { data: userJobs } = useApiData(() => jobsApi.list({ userId: id, limit: 50 }), [id]);
  const { data: userListings } = useApiData(() => listingsApi.list({ ownerId: id, limit: 50 }), [id]);
  const { data: userDisputes } = useApiData(() => disputesApi.list({ limit: 50 }).then(r => (r?.data || r || []).filter(d => d.reporterId === id || d.respondentId === id)), [id]);

  const [activeTab, setActiveTab] = useState('profile');
  const [showConfirm, setShowConfirm] = useState(null);
  const [suspensionDays, setSuspensionDays] = useState(7);
  const [suspensionReason, setSuspensionReason] = useState('');

  if (loading) {
    return (
      <div>
        <Header title="User Detail" />
        <div className="page-loading"><div className="page-loading__spinner" /></div>
      </div>
    );
  }

  if (!user) {
    return (
      <div>
        <Header title="User Not Found" />
        <div className="empty-state">
          <div className="empty-state-text">User not found</div>
          <button className="btn btn-outline mt-4" onClick={() => navigate('/users')}>Back to Users</button>
        </div>
      </div>
    );
  }

  const tabs = ['profile', 'jobs', 'listings', 'transactions', 'disputes', 'notes'];

  const handleAction = async (action) => {
    try {
      if (action === 'suspend') {
        await suspend(id, { duration: suspensionDays, reason: suspensionReason });
      } else if (action === 'reinstate') {
        await reinstate(id);
      } else if (action === 'flag') {
        await flagUser(id);
      } else return;
      addNotification('moderation_decision', 'User Action Applied', `Action: ${action} applied to ${user.name}`, `/users/${user.id}`);
      refetch();
    } catch {}
    setShowConfirm(null);
    setSuspensionDays(7);
    setSuspensionReason('');
  };

  const isSuspended = user.status === 'suspended';
  const isExpiredSuspension = isSuspended && user.suspendedUntil && new Date(user.suspendedUntil) < new Date();

  const actionButtons = [
    { label: 'Suspend Account', action: 'suspend', permission: 'suspendUser', show: !isSuspended },
    { label: 'Reinstate Account', action: 'reinstate', permission: 'reinstateUser', show: isSuspended },
    { label: 'Flag Account', action: 'flag', permission: 'flagUser', show: true },
  ];

  const jobColumns = [
    { key: 'title', label: 'Job', render: (row) => <span className="cell-link" onClick={() => navigate(`/jobs/${row.id}`)}>{row.title}</span> },
    { key: 'type', label: 'Type' },
    { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
    { key: 'budget', label: 'Budget', render: (row) => formatCurrency(row.budget) },
    { key: 'createdAt', label: 'Created', render: (row) => formatDate(row.createdAt) },
  ];

  return (
    <div>
      <Header title="User Detail" />
      <div className="user-detail-header card p-4">
        <div className="user-avatar-lg">{getInitials(user.name)}</div>
        <div className="user-detail-info flex-1">
          <h1>{user.name}</h1>
          <div className="user-detail-meta">
            <span><Mail size={15} /> {user.email}</span>
            <span><Phone size={15} /> {user.phone || 'N/A'}</span>
            <span><MapPin size={15} /> {user.location || 'N/A'}</span>
            <span><Star size={15} /> {user.rating || 'N/A'}</span>
            <span className="text-accent"><PhilippinePeso size={15} /> {user.galawPoints || 0} GP</span>
          </div>
          <div className="flex gap-2 mt-2 flex-wrap">
            <StatusBadge status={user.status} />
            <span className="status-badge" style={{ background: 'var(--color-surface)', color: 'var(--color-text)' }}>{capitalizeWords(user.role)}</span>
            {user.flags > 0 && <StatusBadge status="flagged" label={`${user.flags} flag(s)`} />}
            {isSuspended && user.suspendedUntil && (
              <span className="status-badge" style={{
                background: isExpiredSuspension ? 'var(--color-warning-subtle, #fef3c7)' : 'var(--color-error-subtle, #fee2e2)',
                color: isExpiredSuspension ? 'var(--color-warning)' : 'var(--color-error)',
                fontSize: '0.75rem',
              }}>
                {isExpiredSuspension ? 'Suspension Expired' : `Suspended until ${formatDate(user.suspendedUntil)}`}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          {actionButtons.filter(b => b.show && can(b.permission)).map((btn) => (
            <button key={btn.action} className="btn btn-outline btn-sm" onClick={() => setShowConfirm(btn.action)}>{btn.label}</button>
          ))}
          <button className="btn btn-accent btn-sm" onClick={() => navigate('/messages')}>Send Message</button>
        </div>
      </div>

      <Tabs tabs={tabs.map(t => ({ key: t, label: t.charAt(0).toUpperCase() + t.slice(1) }))} activeTab={activeTab} onChange={setActiveTab} />
      <div className="tab-content">
        {activeTab === 'profile' && (
          <div className="card">
            <div className="card-body">
              <div className="detail-grid">
                <div className="detail-field"><div className="detail-label">Full Name</div><div className="detail-value">{user.name}</div></div>
                <div className="detail-field"><div className="detail-label">Email</div><div className="detail-value">{user.email}</div></div>
                <div className="detail-field"><div className="detail-label">Phone</div><div className="detail-value">{user.phone || 'N/A'}</div></div>
                <div className="detail-field"><div className="detail-label">Location</div><div className="detail-value">{user.location || 'N/A'}</div></div>
                <div className="detail-field"><div className="detail-label">Role</div><div className="detail-value">{capitalizeWords(user.role)}</div></div>
                <div className="detail-field"><div className="detail-label">Status</div><div className="detail-value"><StatusBadge status={user.status} /></div></div>
                {isSuspended && user.suspendedUntil && (
                  <div className="detail-field">
                    <div className="detail-label">Suspended Until</div>
                    <div className="detail-value" style={{ color: isExpiredSuspension ? 'var(--color-warning)' : 'var(--color-error)' }}>
                      {formatDateTime(user.suspendedUntil)}
                      {isExpiredSuspension && <span className="text-xs text-muted ml-2">(Expired)</span>}
                    </div>
                  </div>
                )}
                {isSuspended && user.suspensionReason && (
                  <div className="detail-field">
                    <div className="detail-label">Suspension Reason</div>
                    <div className="detail-value">{user.suspensionReason}</div>
                  </div>
                )}
                <div className="detail-field"><div className="detail-label">Verified</div><div className="detail-value">{user.verified ? 'Yes' : 'No'}</div></div>
                <div className="detail-field"><div className="detail-label">Joined</div><div className="detail-value">{formatDate(user.joinedAt)}</div></div>
                <div className="detail-field"><div className="detail-label">Rating</div><div className="detail-value">{user.rating || 'N/A'} / 5.0</div></div>
                <div className="detail-field"><div className="detail-label">Total Jobs</div><div className="detail-value">{user.totalJobs}</div></div>
                <div className="detail-field"><div className="detail-label">Galaw Points</div><div className="detail-value">{user.galawPoints}</div></div>
                <div className="detail-field"><div className="detail-label">Flags</div><div className="detail-value">{user.flags}</div></div>
              </div>
              {user.skills?.length > 0 && (
                <div className="mt-4">
                  <div className="detail-label mb-2">Skills</div>
                  <div className="flex gap-1 flex-wrap">
                    {user.skills.map((s, idx) => <span key={idx} className="status-badge" style={{ background: 'var(--color-surface)', color: 'var(--color-text)' }}>{s}</span>)}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'jobs' && (
          <div className="card">
            <div className="card-body p-0">
              <DataTable columns={jobColumns} data={userJobs} emptyMessage="No jobs found for this user." pageSize={5} />
            </div>
          </div>
        )}

        {activeTab === 'transactions' && (
          <div className="card">
            <div className="card-body p-0">
              <DataTable
                columns={[
                  { key: 'type', label: 'Type', render: (row) => <StatusBadge status={row.type} /> },
                  { key: 'amount', label: 'Amount', render: (row) => formatCurrency(row.amount) },
                  { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
                  { key: 'description', label: 'Description' },
                  { key: 'createdAt', label: 'Date', render: (row) => formatDate(row.createdAt) },
                ]}
                data={userTransactions}
                emptyMessage="No transactions found."
                pageSize={5}
              />
            </div>
          </div>
        )}

        {activeTab === 'notes' && (
          <div className="card">
            <div className="card-header"><h3>Internal Notes</h3></div>
            <div className="card-body">
              <NotesPanel
                notes={user.notes || []}
                onAddNote={async (note) => {
                  try {
                    await doAddNote(user.id, note.text);
                    addNotification('moderation_decision', 'Note Added', `Note added to ${user.name}`, `/users/${user.id}`);
                    refetch();
                  } catch {}
                }}
              />
            </div>
          </div>
        )}
      </div>

      {showConfirm === 'suspend' ? (
        <div className="modal-overlay" onClick={() => { setShowConfirm(null); setSuspensionDays(7); setSuspensionReason(''); }}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Suspend Account</h3>
              <button className="modal-close" onClick={() => { setShowConfirm(null); setSuspensionDays(7); setSuspensionReason(''); }}>
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--color-text-muted)', lineHeight: 1.6, marginBottom: '1rem' }}>
                Suspend <strong>{user.name}</strong> for the following period and reason:
              </p>
              <div style={{ marginBottom: '1rem' }}>
                <label className="detail-label" style={{ marginBottom: '0.375rem', display: 'block' }}>Suspension Duration</label>
                <select
                  value={suspensionDays}
                  onChange={(e) => setSuspensionDays(Number(e.target.value))}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '0.5rem',
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-bg)',
                    color: 'var(--color-text)',
                    fontSize: '0.875rem',
                  }}
                >
                  <option value={7}>7 days (1 week)</option>
                  <option value={14}>14 days (2 weeks)</option>
                  <option value={21}>21 days (3 weeks)</option>
                  <option value={30}>30 days (1 month)</option>
                  <option value={60}>60 days (2 months)</option>
                  <option value={90}>90 days (3 months)</option>
                </select>
              </div>
              <div style={{ marginBottom: '1rem' }}>
                <label className="detail-label" style={{ marginBottom: '0.375rem', display: 'block' }}>Reason for Suspension</label>
                <textarea
                  value={suspensionReason}
                  onChange={(e) => setSuspensionReason(e.target.value)}
                  placeholder="Enter the reason for suspension..."
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '0.5rem',
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-bg)',
                    color: 'var(--color-text)',
                    fontSize: '0.875rem',
                    resize: 'vertical',
                    fontFamily: 'inherit',
                  }}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline" onClick={() => { setShowConfirm(null); setSuspensionDays(7); setSuspensionReason(''); }}>Cancel</button>
              <button className="btn btn-danger" onClick={() => handleAction('suspend')}>
                Suspend {suspensionDays} Days
              </button>
            </div>
          </div>
        </div>
      ) : (
        <ConfirmModal
          open={!!showConfirm}
          title={`${capitalizeWords(showConfirm?.replace(/_/g, ' ') || '')}`}
          message={`Are you sure you want to ${showConfirm?.replace(/_/g, ' ') || ''} for ${user.name}?`}
          confirmLabel="Confirm"
          variant={showConfirm?.includes('reinstate') ? 'success' : 'primary'}
          onConfirm={() => handleAction(showConfirm)}
          onCancel={() => setShowConfirm(null)}
        />
      )}
    </div>
  );
}
