import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { usePermissions } from '../utils/permissions';
import { useApiData, useMutation } from '../utils/useApiData';
import { getById as getJobById, flag as flagJob, remove as removeJob, checkIn as checkInJob } from '../api/jobs';
import * as entityNotesApi from '../api/entityNotes';
import { formatDate, formatCurrency } from '../utils/helpers';
import Header from '../components/layout/Header';
import Tabs from '../components/common/Tabs';
import StatusBadge from '../components/common/StatusBadge';
import NotesPanel from '../components/common/NotesPanel';
import EvidenceGallery from '../components/common/EvidenceGallery';
import ConfirmModal from '../components/common/ConfirmModal';
import { Check, Circle, ChevronRight } from 'lucide-react';

export default function JobDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const { can } = usePermissions(currentUser?.role);
  const { addNotification } = useNotifications();
  const [activeTab, setActiveTab] = useState('proposals');
  const [showConfirm, setShowConfirm] = useState(null);
  const [removeConfirmText, setRemoveConfirmText] = useState('');
  const [doAddNote] = useMutation(entityNotesApi.add);

  const { data: jobNotes, refetch: refetchJobNotes } = useApiData(
    () => entityNotesApi.list('jobs', id).catch(() => []),
    [id],
    { defaultValue: [], transform: (r) => r?.data ?? r ?? [] }
  );

  const { data: job, loading, refetch } = useApiData(() => getJobById(id), [id], {
    defaultValue: null,
    transform: (r) => r?.data ?? r,
  });

  if (loading) {
    return (
      <div>
        <Header title="Job" />
        <div className="page-loading"><div className="page-loading__spinner" /></div>
      </div>
    );
  }

  if (!job) {
    return (
      <div>
        <Header title="Job Not Found" />
        <div className="empty-state">
          <div className="empty-state-text">Job not found</div>
          <button className="btn btn-outline mt-4" onClick={() => navigate('/jobs')}>Back to Jobs</button>
        </div>
      </div>
    );
  }

  const proposals = job.proposals || [];
  const acceptedProp = proposals.find((p) => p.id === job.acceptedProposalId);
  const tasks = job.tasks || [];
  const allTasksDone = tasks.length > 0 && tasks.every((t) => t.status === 'completed');
  const taskProgress = tasks.length > 0 ? Math.round((tasks.filter((t) => t.status === 'completed').length / tasks.length) * 100) : 0;
  const checkIn = job.checkIn || null;
  const isCheckedIn = !!checkIn;

  const handleAction = async (action) => {
    try {
      if (action === 'flag') await flagJob(id);
      else if (action === 'remove') await removeJob(id);
      setShowConfirm(null);
      refetch();
    } catch {}
  };

  return (
    <div>
      <Header title={job.title} />
      <div className="card">
        <div className="card-body" style={{ padding: 'var(--space-3) var(--space-5)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
            <div>
              <h2 style={{ fontSize: '1.125rem', fontWeight: 700 }}>{job.title}</h2>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', color: 'var(--color-text-muted)', fontSize: 13, marginTop: 2 }}>
                <span>by {job.clientName}</span>
                <span>{job.category}</span>
                <span>{job.type}</span>
                <span>{job.location}</span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.375rem' }}>
              {can('flagJob') && <button className="btn btn-outline btn-sm" onClick={() => setShowConfirm('flag')}>Flag</button>}
              {can('removeJob') && <button className="btn btn-danger btn-sm" onClick={() => setShowConfirm('remove')}>Remove</button>}
              <button className="btn btn-accent btn-sm" onClick={() => navigate('/messages')}>Message</button>
            </div>
          </div>

          <div className="detail-grid" style={{ gap: 'var(--space-3)' }}>
            <div className="detail-field"><div className="detail-label">Status</div><div className="detail-value"><StatusBadge status={job.status} /></div></div>
            <div className="detail-field"><div className="detail-label">Budget</div><div className="detail-value">{formatCurrency(job.budget)}</div></div>
            <div className="detail-field"><div className="detail-label">Deadline</div><div className="detail-value">{formatDate(job.deadline)}</div></div>
            <div className="detail-field"><div className="detail-label">Proposals</div><div className="detail-value">{job.proposalCount || 0}</div></div>
            <div className="detail-field"><div className="detail-label">Created</div><div className="detail-value">{formatDate(job.createdAt)}</div></div>
            <div className="detail-field"><div className="detail-label">Flags</div><div className="detail-value">{job.flags > 0 ? <StatusBadge status="flagged" /> : 'None'}</div></div>
          </div>
          {job.description && (
            <div style={{ marginTop: '0.5rem' }}>
              <div className="detail-label" style={{ marginBottom: '0.25rem' }}>Description</div>
              <p style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--color-text-muted)' }}>{job.description}</p>
            </div>
          )}
          {job.skills?.length > 0 && (
            <div style={{ marginTop: '0.5rem' }}>
              <div className="detail-label" style={{ marginBottom: '0.25rem' }}>Skills Required</div>
              <div style={{ display: 'flex', gap: '0.375rem', flexWrap: 'wrap' }}>
                {job.skills.map((s, idx) => <span key={idx} className="status-badge" style={{ background: 'var(--color-surface)', color: 'var(--color-text)' }}>{s}</span>)}
              </div>
            </div>
          )}

          {(() => {
            const images = [];
            if (job.images?.length) images.push(...job.images.map((u) => (typeof u === 'string' ? { url: u, label: 'Job Image' } : u)));
            const acceptedProp = (job.proposals || []).find((p) => p.id === job.acceptedProposalId);
            if (acceptedProp?.proofFiles?.length) images.push(...acceptedProp.proofFiles.map((f) => (typeof f === 'string' ? { url: f, label: 'Proof of Completion' } : f)));
            if (job.tasks?.length) {
              job.tasks.forEach((t) => {
                if (t.proofFiles?.length) images.push(...t.proofFiles.map((f) => (typeof f === 'string' ? { url: f, label: t.name } : f)));
              });
            }
            return images.length > 0 ? (
              <div style={{ marginTop: '0.75rem' }}>
                <div className="detail-label" style={{ marginBottom: '0.375rem' }}>Images</div>
                <EvidenceGallery items={images} />
              </div>
            ) : null;
          })()}
        </div>
      </div>

      <div className="detail-strip" style={{ marginTop: 'var(--space-3)', gap: 'var(--space-3)' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Tabs tabs={['proposals', 'tasks']} activeTab={activeTab} onChange={setActiveTab} />
          <div className="tab-content" style={{ marginTop: 'var(--space-3)' }}>
            {activeTab === 'proposals' && (
              <div className="card">
                <div className="card-header">
                  <h3>Proposals</h3>
                  {proposals.length > 0 && <span style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>{proposals.length} total</span>}
                </div>
                <div className="card-body">
                  {acceptedProp && (
                    <div style={{ marginBottom: '1rem', padding: '0.75rem', background: 'var(--color-surface)', borderRadius: 'var(--radius-md)', outline: '2px solid var(--color-success)', outlineOffset: '-1px' }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-success)', marginBottom: 6 }}><Check size={14} /> Accepted Proposal</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <span style={{ fontSize: 13 }}>
                          <strong
                            className="cell-link"
                            onClick={(e) => { e.stopPropagation(); navigate(`/users/${acceptedProp.talentId}`); }}
                          >
                            {acceptedProp.talentName}
                          </strong>
                          {' '}- {formatCurrency(acceptedProp.amount)}
                        </span>
                        <StatusBadge status={acceptedProp.completionStatus || 'pending'} label={acceptedProp.completionStatus || 'Not started'} />
                      </div>
                      {acceptedProp.description && (
                        <div style={{ marginTop: 6 }}>
                          <div className="detail-label" style={{ marginBottom: 2, fontSize: 12 }}>Description</div>
                          <div style={{ fontSize: 13, color: 'var(--color-text-muted)', lineHeight: 1.5 }}>
                            {acceptedProp.description}
                          </div>
                        </div>
                      )}
                      {acceptedProp.coverLetter && (
                        <div style={{ marginTop: 6 }}>
                          <div className="detail-label" style={{ marginBottom: 2, fontSize: 12 }}>Cover Letter</div>
                          <div style={{ fontSize: 13, color: 'var(--color-text-muted)', lineHeight: 1.5 }}>
                            {acceptedProp.coverLetter}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {proposals.length === 0 ? (
                    <div className="empty-state" style={{ padding: 'var(--space-8) var(--space-5)' }}><div className="empty-state-text">No proposals yet</div></div>
                  ) : (
                    proposals.map((p) => (
                      <div key={p.id} className="proposal-card" style={{ marginBottom: '0.75rem', padding: 'var(--space-4) var(--space-5)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                          <span
                            className="cell-link"
                            style={{ fontWeight: 600, fontSize: 13 }}
                            onClick={(e) => { e.stopPropagation(); navigate(`/users/${p.talentId}`); }}
                          >
                            {p.talentName}
                          </span>
                          <span style={{ fontSize: 13 }}>{formatCurrency(p.amount)}</span>
                        </div>
                        {p.description && (
                          <div style={{ marginBottom: 4 }}>
                            <div className="detail-label" style={{ marginBottom: 2, fontSize: 12 }}>Description</div>
                            <div style={{ fontSize: 13, color: 'var(--color-text-muted)', lineHeight: 1.5 }}>{p.description}</div>
                          </div>
                        )}
                        {p.coverLetter && (
                          <div style={{ marginBottom: 4 }}>
                            <div className="detail-label" style={{ marginBottom: 2, fontSize: 12 }}>Cover Letter</div>
                            <div style={{ fontSize: 13, color: 'var(--color-text-muted)', lineHeight: 1.5 }}>{p.coverLetter}</div>
                          </div>
                        )}
                        <div style={{ fontSize: 12, color: 'var(--color-text-muted)', display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                          <span>GP Used: {p.galawPointsUsed}</span>
                          <span><StatusBadge status={p.status} /></span>
                          <span>{formatDate(p.submittedAt)}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
            {activeTab === 'tasks' && (
              <div className="card">
                <div className="card-header">
                  <h3>Tasks & Milestones</h3>
                  {tasks.length > 0 && (
                    <span style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
                      {taskProgress}% complete ({tasks.filter((t) => t.status === 'completed').length}/{tasks.length} tasks)
                    </span>
                  )}
                </div>
                <div className="card-body">
                  {acceptedProp && (
                    <div style={{ marginBottom: '0.75rem', padding: '0.625rem 0.75rem', background: 'var(--color-surface)', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ width: 8, height: 8, borderRadius: '50%', background: isCheckedIn ? 'var(--color-success)' : 'var(--color-warning)' }} />
                        <span style={{ fontSize: 13, fontWeight: 500 }}>
                          {isCheckedIn ? 'Checked in' : 'Not checked in'}
                        </span>
                        {isCheckedIn && (
                          <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                            at {new Date(checkIn.checkedInAt).toLocaleString()}
                          </span>
                        )}
                      </div>
                      {!isCheckedIn && (
                        <button
                          className="btn btn-accent btn-sm"
                          onClick={async () => {
                            try {
                              await checkInJob(id, { proposalId: acceptedProp.id });
                              refetch();
                            } catch {}
                          }}
                        >
                          Check In
                        </button>
                      )}
                    </div>
                  )}
                  {!isCheckedIn && acceptedProp && tasks.length > 0 && (
                    <div style={{ marginBottom: '0.75rem', fontSize: 12, color: 'var(--color-text-muted)', fontStyle: 'italic' }}>
                      Tasks are read-only until the talent checks in.
                    </div>
                  )}
                  {tasks.length === 0 ? (
                    <div className="empty-state"><div className="empty-state-text">No tasks configured for this job.</div></div>
                  ) : (
                    <>
                      <div style={{ marginBottom: '0.75rem', background: 'var(--color-surface)', borderRadius: 'var(--radius-md)', height: 6, overflow: 'hidden' }}>
                        <div style={{ width: `${taskProgress}%`, height: '100%', background: taskProgress === 100 ? 'var(--color-success)' : 'var(--color-accent)', borderRadius: 'var(--radius-md)', transition: 'width 0.3s' }} />
                      </div>
                      {tasks.map((task) => (
                        <div key={task.id} className="task-card" style={{ opacity: !isCheckedIn && acceptedProp ? 0.5 : 1 }}>
                          <div className="task-card-left">
                            <div className={`task-status-icon ${task.status === 'completed' ? 'done' : task.status === 'in-progress' ? 'active' : ''}`}>
                              {task.status === 'completed' ? <Check size={14} /> : <div style={{ width: 8, height: 8, borderRadius: '50%', background: task.status === 'in-progress' ? 'var(--color-warning)' : 'var(--color-border)' }} />}
                            </div>
                            <div>
                              <div className="task-card-name" style={{ fontSize: 13 }}>{task.name}</div>
                              {task.milestone && <div className="task-card-milestone"><ChevronRight size={10} /> {task.milestone}</div>}
                            </div>
                          </div>
                          <StatusBadge status={task.status} />
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="card" style={{ width: 280, flexShrink: 0 }}>
          <div className="card-header"><h3>Admin Notes</h3></div>
          <div className="card-body" style={{ padding: 'var(--space-3) var(--space-4)' }}>
            <NotesPanel
              notes={jobNotes}
              onAddNote={async (note) => {
                try {
                  await doAddNote('jobs', id, note.text);
                  addNotification('moderation_decision', 'Note Added on Job', `Note added to job "${job.title}"`, `/jobs/${job.id}`);
                  refetchJobNotes();
                } catch {}
              }}
            />
          </div>
        </div>
      </div>

      {showConfirm === 'remove' ? (
        <div className="modal-overlay" onClick={() => { setShowConfirm(null); setRemoveConfirmText(''); }}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Remove Job</h3>
              <button className="modal-close" onClick={() => { setShowConfirm(null); setRemoveConfirmText(''); }}>
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
            <div className="modal-body">
              <div style={{ padding: '0.75rem', background: 'var(--color-error-subtle, #fee2e2)', borderRadius: 'var(--radius-md)', marginBottom: '1rem', border: '1px solid var(--color-error)', color: 'var(--color-error)' }}>
                <strong>This action cannot be undone.</strong> The job and all its proposals will be removed.
              </div>
              <p style={{ color: 'var(--color-text-muted)', lineHeight: 1.6, marginBottom: '0.75rem' }}>
                To confirm, type the job title <strong>"{job.title}"</strong> below:
              </p>
              <input
                type="text"
                className="form-input"
                placeholder={`Type "${job.title}" to confirm`}
                value={removeConfirmText}
                onChange={(e) => setRemoveConfirmText(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '0.5rem',
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-bg)',
                  color: 'var(--color-text)',
                  fontSize: '0.875rem',
                }}
                autoFocus
              />
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline" onClick={() => { setShowConfirm(null); setRemoveConfirmText(''); }}>Cancel</button>
              <button
                className="btn btn-danger"
                disabled={removeConfirmText !== job?.title}
                onClick={() => {
                  if (removeConfirmText === job?.title) {
                    handleAction('remove');
                    setRemoveConfirmText('');
                  }
                }}
              >
                Remove Job
              </button>
            </div>
          </div>
        </div>
      ) : (
        <ConfirmModal
          open={!!showConfirm}
          title="Flag Job"
          message="Flag this job for review?"
          confirmLabel="Flag"
          variant="warning"
          onConfirm={() => handleAction('flag')}
          onCancel={() => setShowConfirm(null)}
        />
      )}
    </div>
  );
}
