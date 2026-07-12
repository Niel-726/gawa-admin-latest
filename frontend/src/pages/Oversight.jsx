import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { usePermissions } from '../utils/permissions';
import { useApiData, useMutation } from '../utils/useApiData';
import { get, post } from '../api/client';
import { list as listDisputes } from '../api/disputes';
import { list as listReports } from '../api/reports';
import { list as listAppeals } from '../api/appeals';
import { list as listReviews } from '../api/reviews';
import { list as listUserIncidents, updateStatus as updateIncidentStatus } from '../api/userIncidents';
import { list as listEscalated } from '../api/escalatedJobs';
import { listDisputed, resolveDispute as resolveCompletionDispute } from '../api/completions';
import { formatDate, formatDateTime, formatCurrency, timeAgo, getInitials } from '../utils/helpers';
import Header from '../components/layout/Header';
import Tabs from '../components/common/Tabs';
import FilterBar from '../components/common/FilterBar';
import SearchBar from '../components/common/SearchBar';
import DataTable from '../components/common/DataTable';
import StatusBadge from '../components/common/StatusBadge';
import SeverityBadge from '../components/common/SeverityBadge';
import DetailPanel from '../components/common/DetailPanel';
import EvidenceGallery from '../components/common/EvidenceGallery';
import CaseTimeline from '../components/common/CaseTimeline';
import ConfirmModal from '../components/common/ConfirmModal';
import { Star, Skull, Clock, AlertTriangle, ShieldAlert, CheckCircle, XCircle, User, Briefcase, ExternalLink, FileText } from 'lucide-react';

const oversightTabs = [
  { key: 'disputes', label: 'Disputes' },
  { key: 'moderation', label: 'Moderation' },
  { key: 'incidents', label: 'Incidents' },
  { key: 'appeals', label: 'Appeals' },
  { key: 'escalated-jobs', label: 'Escalated Jobs' },
  { key: 'disputed-completions', label: 'Disputed Completions' },
  { key: 'escalations', label: 'Account Escalations' },
];

const disputeFilters = [
  { key: 'type', label: 'Type', placeholder: 'All Types', options: [
    { value: 'job_dispute', label: 'Job Dispute' },
    { value: 'damage_report', label: 'Damage Report' },
    { value: 'fraud_report', label: 'Fraud Report' },
    { value: 'abuse_report', label: 'Abuse Report' },
    { value: 'report', label: 'Report' },
  ]},
  { key: 'severity', label: 'Severity', placeholder: 'All Severities', options: [
    { value: 'low', label: 'Low' },
    { value: 'medium', label: 'Medium' },
    { value: 'high', label: 'High' },
    { value: 'critical', label: 'Critical' },
  ]},
  { key: 'status', label: 'Status', placeholder: 'All Statuses', options: [
    { value: 'pending', label: 'Pending' },
    { value: 'under-review', label: 'Under Review' },
    { value: 'resolved', label: 'Resolved' },
    { value: 'dismissed', label: 'Dismissed' },
  ]},
];

const incidentFilters = [
  { key: 'type', label: 'Type', placeholder: 'All Types', options: [
    { value: 'violation', label: 'Violation' },
    { value: 'fraud', label: 'Fraud' },
    { value: 'damage', label: 'Damage' },
    { value: 'abuse', label: 'Abuse' },
    { value: 'other', label: 'Other' },
  ]},
  { key: 'severity', label: 'Severity', placeholder: 'All Severities', options: [
    { value: 'low', label: 'Low' },
    { value: 'medium', label: 'Medium' },
    { value: 'high', label: 'High' },
    { value: 'critical', label: 'Critical' },
  ]},
  { key: 'status', label: 'Status', placeholder: 'All Statuses', options: [
    { value: 'open', label: 'Open' },
    { value: 'investigating', label: 'Investigating' },
    { value: 'resolved', label: 'Resolved' },
  ]},
];

const appealFilters = [
  { key: 'status', label: 'Status', placeholder: 'All Statuses', options: [
    { value: 'pending', label: 'Pending' },
    { value: 'forwarded', label: 'Forwarded' },
    { value: 'decided', label: 'Decided' },
  ]},
];

const disputeColumns = [
  { key: 'title', label: 'Case', render: (row) => <span className="cell-link">{row.title}</span> },
  { key: 'type', label: 'Type', render: (row) => <StatusBadge status={row.type} /> },
  { key: 'severity', label: 'Severity', render: (row) => <SeverityBadge severity={row.severity} /> },
  { key: 'reporterName', label: 'Reporter' },
  { key: 'respondentName', label: 'Respondent' },
  { key: 'assignedName', label: 'Assigned To', render: (row) => row.assignedName || <span className="text-muted text-xs">Unassigned</span> },
  { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
  { key: 'createdAt', label: 'Filed', render: (row) => timeAgo(row.createdAt) },
];

const reviewColumns = [
  { key: 'id', label: 'ID', render: (row) => <span className="text-xs text-muted font-mono">{row.id}</span> },
  { key: 'reviewerName', label: 'Reviewer' },
  { key: 'targetName', label: 'Target' },
  { key: 'rating', label: 'Rating', render: (row) => (
    <div className="flex items-center gap-0" style={{ whiteSpace: 'nowrap' }}>
      {Array.from({length: row.rating || 0}, (_, i) => <Star key={`f-${i}`} size={13} fill="var(--color-warning)" color="var(--color-warning)" />)}
      {Array.from({length: 5 - (row.rating || 0)}, (_, i) => <Star key={`e-${i}`} size={13} color="var(--color-border)" />)}
    </div>
  )},
  { key: 'text', label: 'Content', render: (row) => <span className="truncate" style={{ maxWidth: 250, display: 'inline-block' }}>{row.text}</span> },
  { key: 'flags', label: 'Flags', render: (row) => row.flags > 0 ? <StatusBadge status="flagged" label={row.flags} /> : '-' },
  { key: 'createdAt', label: 'Date', render: (row) => formatDate(row.createdAt) },
];

const reportColumns = [
  { key: 'id', label: 'ID' },
  { key: 'title', label: 'Title' },
  { key: 'reporterName', label: 'Reporter' },
  { key: 'severity', label: 'Severity', render: (row) => <SeverityBadge severity={row.severity} /> },
  { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
  { key: 'targetType', label: 'Target Type' },
  { key: 'createdAt', label: 'Filed', render: (row) => formatDate(row.createdAt) },
];

const incidentColumns = [
  { key: 'title', label: 'Incident', render: (row) => <span className="cell-link">{row.title}</span> },
  { key: 'type', label: 'Type', render: (row) => <StatusBadge status={row.type} /> },
  { key: 'severity', label: 'Severity', render: (row) => <SeverityBadge severity={row.severity} /> },
  { key: 'module', label: 'Module', render: (row) => <StatusBadge status={row.module} /> },
  { key: 'reporterName', label: 'Reporter' },
  { key: 'respondentName', label: 'User Involved' },
  { key: 'assignedName', label: 'Assigned To', render: (row) => row.assignedName || <span className="text-muted text-xs">Unassigned</span> },
  { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
  { key: 'createdAt', label: 'Reported', render: (row) => timeAgo(row.createdAt) },
];

const appealColumns = [
  { key: 'userName', label: 'User', render: (row) => <span className="cell-link">{row.userName}</span> },
  { key: 'userRole', label: 'Role', render: (row) => <StatusBadge status={row.userRole} /> },
  { key: 'suspensionReason', label: 'Suspension Reason', render: (row) => <span className="truncate" style={{ maxWidth: 250, display: 'inline-block' }}>{row.suspensionReason}</span> },
  { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
  { key: 'filedAt', label: 'Filed', render: (row) => formatDate(row.filedAt) },
  { key: 'decidedAt', label: 'Decided', render: (row) => row.decidedAt ? formatDate(row.decidedAt) : '-' },
  { key: 'decision', label: 'Decision', render: (row) => row.decision ? <StatusBadge status={row.decision} /> : '-' },
];

export default function Oversight() {
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const { can } = usePermissions(currentUser?.role);
  const { addNotification } = useNotifications();
  const [tab, setTab] = useState('disputes');
  const [dFil, dSetFil] = useState({ type: '', severity: '', status: '' });
  const [iFil, iSetFil] = useState({ type: '', severity: '', status: '' });
  const [aFil, aSetFil] = useState({ status: '' });
  const [selectedReview, setSelectedReview] = useState(null);
  const [selectedIncident, setSelectedIncident] = useState(null);
  const [modTab, setModTab] = useState('reviews');

  const { data: disputes } = useApiData(() => listDisputes({ limit: 100 }), [], {
    defaultValue: [], transform: (r) => r?.data ?? r ?? [],
  });
  const { data: allReports, refetch: refetchReports } = useApiData(() => listReports({ limit: 100 }), [], {
    defaultValue: [], transform: (r) => r?.data ?? r ?? [],
  });
  const { data: reviews, refetch: refetchReviews } = useApiData(() => listReviews({ limit: 100 }), [], {
    defaultValue: [], transform: (r) => r?.data ?? r ?? [],
  });
  const { data: incidents, refetch: refetchIncidents } = useApiData(() => listUserIncidents({ limit: 100 }), [], {
    defaultValue: [], transform: (r) => r?.data ?? r ?? [],
  });
  const { data: appeals } = useApiData(() => listAppeals({ limit: 100 }), [], {
    defaultValue: [], transform: (r) => r?.data ?? r ?? [],
  });

  // Escalated jobs
  const { data: escalatedJobs, loading: escJobsLoading, refetch: refetchEscJobs } = useApiData(() => listEscalated({ limit: 100 }), [], {
    defaultValue: [], transform: (r) => r?.data ?? r ?? [],
  });

  // Disputed completions
  const { data: disputedCompletions, loading: dispLoading, refetch: refetchDisp } = useApiData(() => listDisputed({ limit: 100 }), [], {
    defaultValue: [], transform: (r) => r?.data ?? r ?? [],
  });

  // Escalated jobs review state
  const [escJobSearch, setEscJobSearch] = useState('');
  const [selectedEscJob, setSelectedEscJob] = useState(null);
  const [escJobTab, setEscJobTab] = useState('details');
  const [escJobAction, setEscJobAction] = useState(null);
  const [escJobNote, setEscJobNote] = useState('');
  const [escJobProcessing, setEscJobProcessing] = useState(false);

  // Disputed completions review state
  const [selectedDispJob, setSelectedDispJob] = useState(null);
  const [dispTab, setDispTab] = useState('details');
  const [dispAction, setDispAction] = useState(null);
  const [dispNote, setDispNote] = useState('');
  const [dispProcessing, setDispProcessing] = useState(false);

  // Escalation queue state
  const [escTab, setEscTab] = useState('expired');
  const [actionTarget, setActionTarget] = useState(null);
  const [actionType, setActionType] = useState(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const { data: queueData, refetch: refetchEsc, loading: escLoading } = useApiData(
    () => get('/users/escalation/list'),
    [],
    {
      defaultValue: { expiredSuspensions: [], escalatedToDeletion: [] },
      transform: (r) => r?.data ?? r ?? { expiredSuspensions: [], escalatedToDeletion: [] },
    }
  );

  const handleEscalate = async (user) => {
    try {
      await post(`/users/${user.id}/escalate`);
      addNotification('moderation_decision', 'User Escalated',
        `${user.name} has been escalated to deletion queue`, `/users/${user.id}`);
      refetchEsc();
    } catch {}
    setActionTarget(null);
  };

  const handleEscalationAction = async (user, action) => {
    try {
      await post(`/users/${user.id}/remove-from-escalation`, { action });
      const label = action === 'reinstate' ? 'Reinstated' : action === 'delete_permanently' ? 'Deleted' : 'Removed from queue';
      addNotification('moderation_decision', 'Escalation Resolved',
        `${user.name}: ${label}`, `/users/${user.id}`);
      refetchEsc();
    } catch {}
    setActionTarget(null);
    setActionType(null);
  };

  const expiredList = queueData.expiredSuspensions || [];
  const escalatedList = queueData.escalatedToDeletion || [];

  const filteredDisputes = useMemo(() => {
    let data = [...disputes];
    if (dFil.type) data = data.filter((d) => d.type === dFil.type);
    if (dFil.severity) data = data.filter((d) => d.severity === dFil.severity);
    if (dFil.status) data = data.filter((d) => d.status === dFil.status);
    return data;
  }, [dFil, disputes]);

  const flaggedReviews = useMemo(() => (reviews || []).filter((r) => r.status === 'flagged' || r.status === 'hidden' || r.flags > 0), [reviews]);
  const flaggedReports = useMemo(() => allReports.filter((r) => r.status === 'pending' || r.status === 'under-review'), [allReports]);

  const filteredIncidents = useMemo(() => {
    let data = [...incidents];
    if (iFil.type) data = data.filter((i) => i.type === iFil.type);
    if (iFil.severity) data = data.filter((i) => i.severity === iFil.severity);
    if (iFil.status) data = data.filter((i) => i.status === iFil.status);
    return data;
  }, [iFil, incidents]);

  const filteredAppeals = useMemo(() => {
    let data = [...appeals];
    if (aFil.status) data = data.filter((a) => a.status === aFil.status);
    return data;
  }, [aFil, appeals]);

  const handleModDecision = async (decision) => {
    const item = selectedReview;
    if (!item) return;
    const reason = prompt(`Enter notes for ${decision} decision:`) || '';
    try {
      // Detect if it's a review (has rating) or a report (has severity)
      if (item.rating !== undefined) {
        // It's a review — use reviews API
        await post(`/reviews/${item.id}/moderate`, { action: decision });
        refetchReviews();
      } else {
        // It's a report — use reports API
        await post(`/reports/${item.id}/moderate`, { decision, decisionNotes: reason });
        refetchReports();
      }
      addNotification('moderation_decision', 'Moderation Decision', `Decision: ${decision} on ${item.id} - ${reason}`, '/oversight');
      setSelectedReview(null);
    } catch {}
  };

  const handleIncidentAction = async (action) => {
    const item = selectedIncident;
    if (!item) return;
    const reason = prompt(`Enter notes for ${action} action:`) || '';
    try {
      const body = {};
      if (action === 'resolve') {
        body.status = 'resolved';
        body.resolution = reason;
      } else if (action === 'assign') {
        body.assignedTo = currentUser?.id;
      } else if (action === 'escalate') {
        body.status = 'investigating';
      } else if (action === 'reopen') {
        body.status = 'open';
      }
      await updateIncidentStatus(item.id, body);
      refetchIncidents();
      addNotification('moderation_decision', 'Incident Action', `Incident ${action} on ${item.id} - ${reason}`, '/oversight');
      setSelectedIncident(null);
    } catch {}
  };

  const handleResolveEscJob = async () => {
    if (!escJobAction || !escJobNote.trim()) return;
    setEscJobProcessing(true);
    try {
      const response = await post(`/jobs/${escJobAction.job.id}/resolve`, { action: escJobAction.action, adminNote: escJobNote.trim() });
      const message = response?.message || 'Job resolved successfully.';
      addNotification('moderation_decision', `Escalated Job ${escJobAction.action === 'approve' ? 'Approved' : 'Rejected'}`, `${escJobAction.job.title} — ${escJobNote.trim()}`, `/jobs/${escJobAction.job.id}`);
      setEscJobAction(null);
      setSelectedEscJob(null);
      setEscJobNote('');
      refetchEscJobs();
    } catch {} finally {
      setEscJobProcessing(false);
    }
  };

  const handleResolveDisp = async () => {
    if (!dispAction || !dispNote.trim()) return;
    setDispProcessing(true);
    try {
      await resolveCompletionDispute(dispAction.job.id, { action: dispAction.action, adminNote: dispNote.trim() });
      addNotification('moderation_decision', `Dispute ${dispAction.action === 'approve' ? 'Approved' : 'Rejected'}`, `${dispAction.job.title} — ${dispNote.trim()}`, `/jobs/${dispAction.job.id}`);
      setDispAction(null);
      setSelectedDispJob(null);
      setDispNote('');
      refetchDisp();
    } catch {} finally {
      setDispProcessing(false);
    }
  };

  const buildEscJobTimeline = (job) => {
    const entries = [];
    if (job.createdAt) entries.push({ date: job.createdAt, title: 'Job Posted', description: `Job "${job.title}" was created`, completed: true });
    if (job.talent?.submittedAt) entries.push({ date: job.talent.submittedAt, title: 'Proposal Accepted', description: `${job.talent.talentInfo?.name} was hired`, completed: true });
    if (job.talent?.completionStatus === 'completed' || job.talent?.proofFiles?.length > 0) entries.push({ date: job.updatedAt, title: 'Proof Submitted', description: 'Talent marked job as done', completed: true });
    if (job.status === 'escalated') entries.push({ date: job.updatedAt, title: 'Escalated to Admin', description: 'Client did not respond — awaiting admin review', completed: false, actor: 'System' });
    return entries;
  };

  const buildDispTimeline = (job) => {
    const entries = [];
    if (job.createdAt) entries.push({ date: job.createdAt, title: 'Job Posted', description: `Job "${job.title}" was created`, completed: true });
    if (job.talent?.submittedAt) entries.push({ date: job.talent.submittedAt, title: 'Proposal Accepted', description: `${job.talent.talentInfo?.name} was hired`, completed: true });
    if (job.talent?.completionStatus === 'completed' || job.talent?.proofFiles?.length > 0) entries.push({ date: job.talent?.completedAt || job.updatedAt, title: 'Talent Marked Done', description: 'Talent marked job as complete', completed: true });
    if (job.status === 'disputed') entries.push({ date: job.updatedAt, title: 'Disputed by Client', description: 'Client disputed the completion — awaiting admin review', completed: false, actor: 'Client' });
    return entries;
  };

  const getProofFiles = (job) => job.talent?.proofFiles || [];

  const renderEscalatedJobs = () => {
    const filtered = escJobSearch ? escalatedJobs.filter((j) =>
      j.title?.toLowerCase().includes(escJobSearch.toLowerCase()) ||
      j.clientInfo?.name?.toLowerCase().includes(escJobSearch.toLowerCase()) ||
      j.talent?.talentInfo?.name?.toLowerCase().includes(escJobSearch.toLowerCase())
    ) : escalatedJobs;

    return (
      <>
        <div className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldAlert size={18} style={{ color: 'var(--color-warning)' }} />
              <span style={{ fontWeight: 600, fontSize: 14 }}>Jobs awaiting review ({escalatedJobs.length})</span>
            </div>
            <input className="form-input" style={{ maxWidth: 240, padding: '0.375rem 0.625rem', fontSize: 13 }} placeholder="Search jobs..." value={escJobSearch} onChange={(e) => setEscJobSearch(e.target.value)} />
          </div>
          <div className="card-body p-0">
            <DataTable
              columns={[
                { key: 'title', label: 'Job', render: (row) => (<div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><ShieldAlert size={15} style={{ color: 'var(--color-warning)', flexShrink: 0 }} /><span className="cell-link">{row.title}</span></div>) },
                { key: 'clientName', label: 'Client', render: (row) => row.clientInfo?.name || row.clientId?.slice(0, 8) || 'Unknown' },
                { key: 'talentName', label: 'Talent', render: (row) => row.talent?.talentInfo?.name || 'N/A' },
                { key: 'budget', label: 'Budget', render: (row) => formatCurrency(row.budget) },
                { key: 'updatedAt', label: 'Escalated', render: (row) => <span title={formatDateTime(row.updatedAt)}>{timeAgo(row.updatedAt)}</span> },
                { key: 'actions', label: '', width: '100px', render: (row) => (<button className="btn btn-accent btn-sm" onClick={(e) => { e.stopPropagation(); setSelectedEscJob(row); setEscJobTab('details'); setEscJobNote(''); setEscJobAction(null); }}>Review</button>) },
              ]}
              data={filtered}
              onRowClick={(row) => { setSelectedEscJob(row); setEscJobTab('details'); setEscJobNote(''); setEscJobAction(null); }}
              pageSize={10}
              emptyMessage={escJobsLoading ? 'Loading escalated jobs...' : 'No escalated jobs.'}
              sortable={false}
            />
          </div>
        </div>

        <DetailPanel open={!!selectedEscJob} onClose={() => { setSelectedEscJob(null); setEscJobAction(null); setEscJobNote(''); }}
          title={selectedEscJob ? (<div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><ShieldAlert size={16} style={{ color: 'var(--color-warning)' }} /><span>{selectedEscJob.title}</span></div>) : ''}>
          {selectedEscJob && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              {can('resolveEscalatedJob') && (
                <div style={{ display: 'flex', gap: '0.5rem', padding: 'var(--space-3) var(--space-4)', background: 'var(--color-surface)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
                  <button className="btn btn-success btn-sm" style={{ flex: 1 }} onClick={() => { setEscJobAction({ action: 'approve', job: selectedEscJob }); setEscJobNote(''); }}><CheckCircle size={15} /> Approve & Release</button>
                  <button className="btn btn-danger btn-sm" style={{ flex: 1 }} onClick={() => { setEscJobAction({ action: 'reject', job: selectedEscJob }); setEscJobNote(''); }}><XCircle size={15} /> Reject & Investigate</button>
                </div>
              )}
              <Tabs tabs={[{ key: 'details', label: 'Details' }, { key: 'proof', label: 'Proof' }, { key: 'timeline', label: 'Timeline' }, { key: 'parties', label: 'Parties' }]} activeTab={escJobTab} onChange={setEscJobTab} />
              {escJobTab === 'details' && (
                <div className="card"><div className="card-body">
                  <div className="detail-grid" style={{ gap: 'var(--space-3)' }}>
                    <div className="detail-field"><div className="detail-label">Status</div><div className="detail-value"><StatusBadge status={selectedEscJob.status} /></div></div>
                    <div className="detail-field"><div className="detail-label">Type</div><div className="detail-value" style={{ textTransform: 'capitalize' }}>{selectedEscJob.type?.replace('-', ' ')}</div></div>
                    <div className="detail-field"><div className="detail-label">Budget</div><div className="detail-value">{formatCurrency(selectedEscJob.budget)}</div></div>
                    <div className="detail-field"><div className="detail-label">Client</div><div className="detail-value">{selectedEscJob.clientInfo?.name || 'Unknown'}</div></div>
                    <div className="detail-field"><div className="detail-label">Talent</div><div className="detail-value">{selectedEscJob.talent?.talentInfo?.name || 'N/A'}</div></div>
                    <div className="detail-field"><div className="detail-label">Location</div><div className="detail-value">{selectedEscJob.location || 'N/A'}</div></div>
                    <div className="detail-field"><div className="detail-label">Category</div><div className="detail-value">{selectedEscJob.category || 'N/A'}</div></div>
                    <div className="detail-field"><div className="detail-label">Created</div><div className="detail-value">{formatDateTime(selectedEscJob.createdAt)}</div></div>
                    <div className="detail-field"><div className="detail-label">Escalated</div><div className="detail-value">{formatDateTime(selectedEscJob.updatedAt)}</div></div>
                  </div>
                  {selectedEscJob.description && <div style={{ marginTop: 'var(--space-3)' }}><div className="detail-label">Description</div><p style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--color-text-muted)', whiteSpace: 'pre-wrap' }}>{selectedEscJob.description}</p></div>}
                </div></div>
              )}
              {escJobTab === 'proof' && (
                <div className="card"><div className="card-header"><h3>Proof of Completion</h3>{selectedEscJob.talent?.talentInfo?.name && <span style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Submitted by {selectedEscJob.talent.talentInfo.name}</span>}</div><div className="card-body">
                  {getProofFiles(selectedEscJob).length > 0 ? (<div><EvidenceGallery items={getProofFiles(selectedEscJob)} /></div>) : (<div className="empty-state" style={{ padding: '2rem' }}><FileText size={36} /><div className="empty-state-text">No proof submitted</div></div>)}
                </div></div>
              )}
              {escJobTab === 'timeline' && (<div className="card"><div className="card-header"><h3>Job Timeline</h3></div><div className="card-body"><CaseTimeline entries={buildEscJobTimeline(selectedEscJob)} /></div></div>)}
              {escJobTab === 'parties' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                  <div className="card"><div className="card-header"><h3><User size={14} /> Client</h3><button className="btn btn-ghost btn-sm" onClick={() => navigate(`/users/${selectedEscJob.clientId}`)}><ExternalLink size={13} /> Profile</button></div><div className="card-body"><div className="detail-grid" style={{ gap: 'var(--space-2)' }}>
                    <div className="detail-field"><div className="detail-label">Name</div><div className="detail-value">{selectedEscJob.clientInfo?.name || 'Unknown'}</div></div>
                    <div className="detail-field"><div className="detail-label">Email</div><div className="detail-value">{selectedEscJob.clientInfo?.email || 'N/A'}</div></div>
                    <div className="detail-field"><div className="detail-label">Phone</div><div className="detail-value">{selectedEscJob.clientInfo?.phone || 'N/A'}</div></div>
                    <div className="detail-field"><div className="detail-label">Location</div><div className="detail-value">{selectedEscJob.clientInfo?.location || 'N/A'}</div></div>
                  </div></div></div>
                  <div className="card"><div className="card-header"><h3><Briefcase size={14} /> Talent</h3>{selectedEscJob.talent?.talentId && <button className="btn btn-ghost btn-sm" onClick={() => navigate(`/users/${selectedEscJob.talent.talentId}`)}><ExternalLink size={13} /> Profile</button>}</div><div className="card-body">
                    {selectedEscJob.talent ? (<div className="detail-grid" style={{ gap: 'var(--space-2)' }}>
                      <div className="detail-field"><div className="detail-label">Name</div><div className="detail-value">{selectedEscJob.talent.talentInfo?.name || 'Unknown'}</div></div>
                      <div className="detail-field"><div className="detail-label">Email</div><div className="detail-value">{selectedEscJob.talent.talentInfo?.email || 'N/A'}</div></div>
                      <div className="detail-field"><div className="detail-label">Bid</div><div className="detail-value">{formatCurrency(selectedEscJob.talent.amount)}</div></div>
                    </div>) : (<div className="empty-state" style={{ padding: '1rem' }}><div className="empty-state-text">No talent assigned</div></div>)}
                  </div></div>
                </div>
              )}
            </div>
          )}
        </DetailPanel>

        {escJobAction && (
          <div className="modal-overlay" onClick={() => { if (!escJobProcessing) { setEscJobAction(null); setEscJobNote(''); } }}>
            <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 500 }}>
              <div className="modal-header">
                <h3>{escJobAction.action === 'approve' ? 'Approve & Release Payment' : 'Reject & Flag for Investigation'}</h3>
                <button className="modal-close" onClick={() => { if (!escJobProcessing) { setEscJobAction(null); setEscJobNote(''); } }} disabled={escJobProcessing}>
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </button>
              </div>
              <div className="modal-body">
                {escJobAction.action === 'approve' ? (
                  <div style={{ padding: '0.75rem', background: 'var(--color-success-subtle, #dcfce7)', borderRadius: 'var(--radius-md)', marginBottom: '1rem', border: '1px solid var(--color-success)', color: 'var(--color-success)', fontSize: 13, lineHeight: 1.5 }}>
                    <CheckCircle size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                    <strong>Approve this job?</strong><br />Payment of {formatCurrency(escJobAction.job.budget)} will be released to {escJobAction.job.talent?.talentInfo?.name || 'the talent'} and the job will be marked as finished.
                  </div>
                ) : (
                  <div style={{ padding: '0.75rem', background: 'var(--color-error-subtle, #fee2e2)', borderRadius: 'var(--radius-md)', marginBottom: '1rem', border: '1px solid var(--color-error)', color: 'var(--color-error)', fontSize: 13, lineHeight: 1.5 }}>
                    <XCircle size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                    <strong>Reject this job?</strong><br />The job will be flagged for investigation. No payment released.
                  </div>
                )}
                <div className="form-group">
                  <label className="form-label">Admin Note <span style={{ color: 'var(--color-error)' }}>*</span></label>
                  <textarea className="form-textarea" rows={4} placeholder={escJobAction.action === 'approve' ? 'Explain why...' : 'Describe the issue...'} value={escJobNote} onChange={(e) => setEscJobNote(e.target.value)} style={{ width: '100%' }} disabled={escJobProcessing} autoFocus />
                </div>
              </div>
              <div className="modal-footer">
                <button className="btn btn-outline" onClick={() => { setEscJobAction(null); setEscJobNote(''); }} disabled={escJobProcessing}>Cancel</button>
                <button className={`btn ${escJobAction.action === 'approve' ? 'btn-success' : 'btn-danger'}`} onClick={handleResolveEscJob} disabled={!escJobNote.trim() || escJobProcessing}>
                  {escJobProcessing ? 'Processing...' : escJobAction.action === 'approve' ? (<><CheckCircle size={15} /> Approve & Release</>) : (<><XCircle size={15} /> Reject & Investigate</>)}
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  };

  const renderDisputedCompletions = () => (
    <>
      <div className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldAlert size={18} style={{ color: 'var(--color-error)' }} />
            <span style={{ fontWeight: 600, fontSize: 14 }}>Completions disputed by clients ({disputedCompletions.length})</span>
          </div>
        </div>
        <div className="card-body p-0">
          <DataTable
            columns={[
              { key: 'title', label: 'Job', render: (row) => (<div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><ShieldAlert size={15} style={{ color: 'var(--color-error)', flexShrink: 0 }} /><span className="cell-link">{row.title}</span></div>) },
              { key: 'clientName', label: 'Client', render: (row) => row.clientInfo?.name || row.clientId?.slice(0, 8) || 'Unknown' },
              { key: 'talentName', label: 'Talent', render: (row) => row.talent?.talentInfo?.name || 'N/A' },
              { key: 'budget', label: 'Budget', render: (row) => formatCurrency(row.budget) },
              { key: 'updatedAt', label: 'Disputed', render: (row) => <span title={formatDateTime(row.updatedAt)}>{timeAgo(row.updatedAt)}</span> },
              { key: 'actions', label: '', width: '100px', render: (row) => (<button className="btn btn-accent btn-sm" onClick={(e) => { e.stopPropagation(); setSelectedDispJob(row); setDispTab('details'); setDispNote(''); setDispAction(null); }}>Review</button>) },
            ]}
            data={disputedCompletions}
            onRowClick={(row) => { setSelectedDispJob(row); setDispTab('details'); setDispNote(''); setDispAction(null); }}
            pageSize={10}
            emptyMessage={dispLoading ? 'Loading...' : 'No disputed completions.'}
            sortable={false}
          />
        </div>
      </div>

      <DetailPanel open={!!selectedDispJob} onClose={() => { setSelectedDispJob(null); setDispAction(null); setDispNote(''); }}
        title={selectedDispJob ? (<div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><ShieldAlert size={16} style={{ color: 'var(--color-error)' }} /><span>{selectedDispJob.title}</span></div>) : ''}>
        {selectedDispJob && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            {can('resolveEscalatedJob') && (
              <div style={{ display: 'flex', gap: '0.5rem', padding: 'var(--space-3) var(--space-4)', background: 'var(--color-surface)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
                <button className="btn btn-success btn-sm" style={{ flex: 1 }} onClick={() => { setDispAction({ action: 'approve', job: selectedDispJob }); setDispNote(''); }}><CheckCircle size={15} /> Approve & Release</button>
                <button className="btn btn-danger btn-sm" style={{ flex: 1 }} onClick={() => { setDispAction({ action: 'reject', job: selectedDispJob }); setDispNote(''); }}><XCircle size={15} /> Reject & Investigate</button>
              </div>
            )}
            <Tabs tabs={[{ key: 'details', label: 'Details' }, { key: 'proof', label: 'Proof' }, { key: 'timeline', label: 'Timeline' }, { key: 'parties', label: 'Parties' }]} activeTab={dispTab} onChange={setDispTab} />
            {dispTab === 'details' && (
              <div className="card"><div className="card-body">
                <div className="detail-grid" style={{ gap: 'var(--space-3)' }}>
                  <div className="detail-field"><div className="detail-label">Status</div><div className="detail-value"><StatusBadge status={selectedDispJob.status} /></div></div>
                  <div className="detail-field"><div className="detail-label">Type</div><div className="detail-value" style={{ textTransform: 'capitalize' }}>{selectedDispJob.type?.replace('-', ' ')}</div></div>
                  <div className="detail-field"><div className="detail-label">Budget</div><div className="detail-value">{formatCurrency(selectedDispJob.budget)}</div></div>
                  <div className="detail-field"><div className="detail-label">Client</div><div className="detail-value">{selectedDispJob.clientInfo?.name || 'Unknown'}</div></div>
                  <div className="detail-field"><div className="detail-label">Talent</div><div className="detail-value">{selectedDispJob.talent?.talentInfo?.name || 'N/A'}</div></div>
                  <div className="detail-field"><div className="detail-label">Location</div><div className="detail-value">{selectedDispJob.location || 'N/A'}</div></div>
                  <div className="detail-field"><div className="detail-label">Created</div><div className="detail-value">{formatDateTime(selectedDispJob.createdAt)}</div></div>
                  <div className="detail-field"><div className="detail-label">Disputed</div><div className="detail-value">{formatDateTime(selectedDispJob.updatedAt)}</div></div>
                </div>
              </div></div>
            )}
            {dispTab === 'proof' && (
              <div className="card"><div className="card-header"><h3>Proof of Completion</h3>{selectedDispJob.talent?.talentInfo?.name && <span style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Submitted by {selectedDispJob.talent.talentInfo.name}</span>}</div><div className="card-body">
                {getProofFiles(selectedDispJob).length > 0 ? (<div><EvidenceGallery items={getProofFiles(selectedDispJob)} /></div>) : (<div className="empty-state" style={{ padding: '2rem' }}><FileText size={36} /><div className="empty-state-text">No proof submitted</div></div>)}
              </div></div>
            )}
            {dispTab === 'timeline' && (<div className="card"><div className="card-header"><h3>Job Timeline</h3></div><div className="card-body"><CaseTimeline entries={buildDispTimeline(selectedDispJob)} /></div></div>)}
            {dispTab === 'parties' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                <div className="card"><div className="card-header"><h3><User size={14} /> Client</h3><button className="btn btn-ghost btn-sm" onClick={() => navigate(`/users/${selectedDispJob.clientId}`)}><ExternalLink size={13} /> Profile</button></div><div className="card-body"><div className="detail-grid" style={{ gap: 'var(--space-2)' }}>
                  <div className="detail-field"><div className="detail-label">Name</div><div className="detail-value">{selectedDispJob.clientInfo?.name || 'Unknown'}</div></div>
                  <div className="detail-field"><div className="detail-label">Email</div><div className="detail-value">{selectedDispJob.clientInfo?.email || 'N/A'}</div></div>
                  <div className="detail-field"><div className="detail-label">Phone</div><div className="detail-value">{selectedDispJob.clientInfo?.phone || 'N/A'}</div></div>
                  <div className="detail-field"><div className="detail-label">Location</div><div className="detail-value">{selectedDispJob.clientInfo?.location || 'N/A'}</div></div>
                </div></div></div>
                <div className="card"><div className="card-header"><h3><Briefcase size={14} /> Talent</h3>{selectedDispJob.talent?.talentId && <button className="btn btn-ghost btn-sm" onClick={() => navigate(`/users/${selectedDispJob.talent.talentId}`)}><ExternalLink size={13} /> Profile</button>}</div><div className="card-body">
                  {selectedDispJob.talent ? (<div className="detail-grid" style={{ gap: 'var(--space-2)' }}>
                    <div className="detail-field"><div className="detail-label">Name</div><div className="detail-value">{selectedDispJob.talent.talentInfo?.name || 'Unknown'}</div></div>
                    <div className="detail-field"><div className="detail-label">Email</div><div className="detail-value">{selectedDispJob.talent.talentInfo?.email || 'N/A'}</div></div>
                    <div className="detail-field"><div className="detail-label">Bid</div><div className="detail-value">{formatCurrency(selectedDispJob.talent.amount)}</div></div>
                  </div>) : (<div className="empty-state" style={{ padding: '1rem' }}><div className="empty-state-text">No talent assigned</div></div>)}
                </div></div>
              </div>
            )}
          </div>
        )}
      </DetailPanel>

      {dispAction && (
        <div className="modal-overlay" onClick={() => { if (!dispProcessing) { setDispAction(null); setDispNote(''); } }}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 500 }}>
            <div className="modal-header">
              <h3>{dispAction.action === 'approve' ? 'Approve & Release Payment' : 'Reject & Investigate'}</h3>
              <button className="modal-close" onClick={() => { if (!dispProcessing) { setDispAction(null); setDispNote(''); } }} disabled={dispProcessing}>
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
            <div className="modal-body">
              {dispAction.action === 'approve' ? (
                <div style={{ padding: '0.75rem', background: 'var(--color-success-subtle, #dcfce7)', borderRadius: 'var(--radius-md)', marginBottom: '1rem', border: '1px solid var(--color-success)', color: 'var(--color-success)', fontSize: 13, lineHeight: 1.5 }}>
                  <CheckCircle size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  <strong>Approve this completion?</strong><br />Payment of {formatCurrency(dispAction.job.budget)} will be released.
                </div>
              ) : (
                <div style={{ padding: '0.75rem', background: 'var(--color-error-subtle, #fee2e2)', borderRadius: 'var(--radius-md)', marginBottom: '1rem', border: '1px solid var(--color-error)', color: 'var(--color-error)', fontSize: 13, lineHeight: 1.5 }}>
                  <XCircle size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  <strong>Reject this completion?</strong><br />The job will be flagged for investigation.
                </div>
              )}
              <div className="form-group">
                <label className="form-label">Admin Note <span style={{ color: 'var(--color-error)' }}>*</span></label>
                <textarea className="form-textarea" rows={4} placeholder={dispAction.action === 'approve' ? 'Explain why...' : 'Describe the issue...'} value={dispNote} onChange={(e) => setDispNote(e.target.value)} style={{ width: '100%' }} disabled={dispProcessing} autoFocus />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline" onClick={() => { setDispAction(null); setDispNote(''); }} disabled={dispProcessing}>Cancel</button>
              <button className={`btn ${dispAction.action === 'approve' ? 'btn-success' : 'btn-danger'}`} onClick={handleResolveDisp} disabled={!dispNote.trim() || dispProcessing}>
                {dispProcessing ? 'Processing...' : dispAction.action === 'approve' ? (<><CheckCircle size={15} /> Approve & Release</>) : (<><XCircle size={15} /> Reject & Investigate</>)}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  const renderModeration = () => (
    <>
      <div className="mb-4">
        <Tabs
          tabs={[{ key: 'reviews', label: 'Flagged Reviews' }, { key: 'reports', label: 'Flagged Reports' }]}
          activeTab={modTab}
          onChange={setModTab}
        />
      </div>
      <div className="card">
        <div className="card-body p-0">
          <DataTable
            columns={modTab === 'reviews' ? reviewColumns : reportColumns}
            data={modTab === 'reviews' ? flaggedReviews : flaggedReports}
            onRowClick={(row) => setSelectedReview(row)}
            pageSize={10}
            emptyMessage={modTab === 'reviews' ? 'No flagged reviews.' : 'No flagged reports.'}
          />
        </div>
      </div>
      <DetailPanel open={!!selectedReview} onClose={() => setSelectedReview(null)} title="Moderation Decision">
        {selectedReview && (
          <div>
            <div className="detail-panel-section">
              <h4>Details</h4>
              <div className="detail-field"><div className="detail-label">ID</div><div className="detail-value">{selectedReview.id}</div></div>
              {selectedReview.reviewerName && <div className="detail-field"><div className="detail-label">Reviewer</div><div className="detail-value">{selectedReview.reviewerName}</div></div>}
              {selectedReview.targetName && <div className="detail-field"><div className="detail-label">Target</div><div className="detail-value">{selectedReview.targetName}</div></div>}
              {selectedReview.title && <div className="detail-field"><div className="detail-label">Title</div><div className="detail-value">{selectedReview.title}</div></div>}
              {selectedReview.text && <div className="detail-field"><div className="detail-label">Content</div><div className="detail-value">{selectedReview.text}</div></div>}
              {selectedReview.description && <div className="detail-field"><div className="detail-label">Description</div><div className="detail-value">{selectedReview.description}</div></div>}
              {selectedReview.rating && (
                <div className="detail-field">
                  <div className="detail-label">Rating</div>
                  <div className="detail-value flex items-center gap-0" style={{ whiteSpace: 'nowrap' }}>
                    {Array.from({length: selectedReview.rating}, (_, i) => <Star key={`f-${i}`} size={13} fill="var(--color-warning)" color="var(--color-warning)" />)}
                    {Array.from({length: 5 - selectedReview.rating}, (_, i) => <Star key={`e-${i}`} size={13} color="var(--color-border)" />)}
                  </div>
                </div>
              )}
              <div className="detail-field"><div className="detail-label">Status</div><div className="detail-value"><StatusBadge status={selectedReview.status} /></div></div>
            </div>
            <div className="detail-panel-section">
              <h4>Actions</h4>
              <div className="flex flex-col gap-2">
                <button className="btn btn-success" onClick={() => handleModDecision('keep')}>Keep (No Action)</button>
                <button className="btn btn-warning" onClick={() => handleModDecision('warn')}>Warn User</button>
                {selectedReview.rating !== undefined && (
                  <button className="btn btn-outline" onClick={() => handleModDecision('hide')}>Hide Content</button>
                )}
                {can('moderateReview') && <button className="btn btn-danger" onClick={() => handleModDecision('remove')}>Remove Content</button>}
              </div>
            </div>
            {selectedReview.decision && (
              <div className="detail-panel-section">
                <h4>Previous Decision</h4>
                <div className="detail-field"><div className="detail-label">Decision</div><div className="detail-value">{selectedReview.decision}</div></div>
                {selectedReview.decisionNotes && <div className="detail-field"><div className="detail-label">Notes</div><div className="detail-value">{selectedReview.decisionNotes}</div></div>}
              </div>
            )}
          </div>
        )}
      </DetailPanel>
    </>
  );

  return (
    <div>
      <Header title="Oversight" />
      <Tabs tabs={oversightTabs} activeTab={tab} onChange={setTab} />
      <div className="tab-content">
        {tab === 'disputes' && (
          <div className="card">
            <div className="card-header">
              <FilterBar filters={disputeFilters} values={dFil} onChange={(key, value) => dSetFil((p) => ({ ...p, [key]: value }))} />
            </div>
            <div className="card-body p-0">
              <DataTable columns={disputeColumns} data={filteredDisputes} onRowClick={(row) => navigate(`/disputes/${row.id}`)} pageSize={10} emptyMessage="No disputes or reports found." />
            </div>
          </div>
        )}
        {tab === 'moderation' && renderModeration()}
        {tab === 'incidents' && (
          <div>
            <div className="card">
              <div className="card-header">
                <FilterBar filters={incidentFilters} values={iFil} onChange={(key, value) => iSetFil((p) => ({ ...p, [key]: value }))} />
                {can('exportIncidents') && (
                  <button className="btn btn-outline btn-sm" onClick={() => {
                    const params = new URLSearchParams();
                    if (iFil.type) params.set('type', iFil.type);
                    if (iFil.severity) params.set('severity', iFil.severity);
                    if (iFil.status) params.set('status', iFil.status);
                    const qs = params.toString();
                    const a = document.createElement('a');
                    a.href = `/api/user-incidents/export${qs ? '?' + qs : ''}`;
                    a.download = 'user-incidents.csv';
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                  }}>
                    Export CSV
                  </button>
                )}
              </div>
              <div className="card-body p-0">
                <DataTable columns={incidentColumns} data={filteredIncidents} onRowClick={(row) => setSelectedIncident(row)} pageSize={10} emptyMessage="No user incidents found." />
              </div>
            </div>
            <DetailPanel open={!!selectedIncident} onClose={() => setSelectedIncident(null)} title="Incident Details">
              {selectedIncident && (
                <div>
                  <div className="detail-panel-section">
                    <h4>Overview</h4>
                    <div className="detail-field"><div className="detail-label">ID</div><div className="detail-value">{selectedIncident.id}</div></div>
                    <div className="detail-field"><div className="detail-label">Title</div><div className="detail-value">{selectedIncident.title}</div></div>
                    <div className="detail-field"><div className="detail-label">Description</div><div className="detail-value">{selectedIncident.description}</div></div>
                    <div className="detail-field"><div className="detail-label">Type</div><div className="detail-value"><StatusBadge status={selectedIncident.type} /></div></div>
                    <div className="detail-field"><div className="detail-label">Severity</div><div className="detail-value"><SeverityBadge severity={selectedIncident.severity} /></div></div>
                    <div className="detail-field"><div className="detail-label">Module</div><div className="detail-value"><StatusBadge status={selectedIncident.module} /></div></div>
                    <div className="detail-field"><div className="detail-label">Reporter</div><div className="detail-value">{selectedIncident.reporter}</div></div>
                    <div className="detail-field"><div className="detail-label">User Involved</div><div className="detail-value">{selectedIncident.respondentName}</div></div>
                    <div className="detail-field"><div className="detail-label">Assigned To</div><div className="detail-value">{selectedIncident.assignedName || <span className="text-muted">Unassigned</span>}</div></div>
                    <div className="detail-field"><div className="detail-label">Status</div><div className="detail-value"><StatusBadge status={selectedIncident.status} /></div></div>
                  </div>
                  {selectedIncident.resolution && (
                    <div className="detail-panel-section">
                      <h4>Resolution</h4>
                      <div className="detail-field"><div className="detail-label">Resolution</div><div className="detail-value">{selectedIncident.resolution}</div></div>
                      {selectedIncident.resolvedAt && <div className="detail-field"><div className="detail-label">Resolved At</div><div className="detail-value">{formatDateTime(selectedIncident.resolvedAt)}</div></div>}
                    </div>
                  )}
                  <div className="detail-panel-section">
                    <h4>Actions</h4>
                    <div className="flex flex-col gap-2">
                      {selectedIncident.status !== 'resolved' && (
                        <>
                          <button className="btn btn-success" onClick={() => handleIncidentAction('resolve')}>Resolve Incident</button>
                          <button className="btn btn-outline" onClick={() => handleIncidentAction('assign')}>Assign to Me</button>
                          <button className="btn btn-outline" onClick={() => handleIncidentAction('escalate')}>Escalate</button>
                        </>
                      )}
                      {selectedIncident.status === 'resolved' && (
                        <button className="btn btn-outline" onClick={() => handleIncidentAction('reopen')}>Reopen Incident</button>
                      )}
                    </div>
                  </div>
                  {selectedIncident.timeline && selectedIncident.timeline.length > 0 && (
                    <div className="detail-panel-section">
                      <h4>Timeline</h4>
                      {selectedIncident.timeline.map((entry, i) => (
                        <div key={i} className="flex gap-3 py-2" style={{ borderBottom: '1px solid var(--color-border)' }}>
                          <div className="text-xs text-muted" style={{ minWidth: 140 }}>{formatDateTime(entry.date)}</div>
                          <div className="flex-1">
                            <div className="font-medium text-xs">{entry.title}</div>
                            <div className="text-xs text-muted">{entry.actor}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </DetailPanel>
          </div>
        )}
        {tab === 'appeals' && (
          <div className="card">
            <div className="card-header">
              <FilterBar filters={appealFilters} values={aFil} onChange={(key, value) => aSetFil((p) => ({ ...p, [key]: value }))} />
            </div>
            <div className="card-body p-0">
              <DataTable columns={appealColumns} data={filteredAppeals} onRowClick={(row) => navigate(`/appeals/${row.id}`)} pageSize={10} emptyMessage="No appeals found." />
            </div>
          </div>
        )}
        {tab === 'escalated-jobs' && renderEscalatedJobs()}
        {tab === 'disputed-completions' && renderDisputedCompletions()}
        {tab === 'escalations' && (
          <>
            <div className="card mb-4">
              <div className="card-body" style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                <div className="stat-card-sm">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--color-warning)' }}>
                    <Clock size={16} />
                    <span className="text-sm">Expired Suspensions</span>
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{expiredList.length}</div>
                </div>
                <div className="stat-card-sm">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--color-error)' }}>
                    <Skull size={16} />
                    <span className="text-sm">Escalated to Deletion</span>
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{escalatedList.length}</div>
                </div>
              </div>
            </div>

            <Tabs
              tabs={[
                { key: 'expired', label: 'Expired Suspensions' },
                { key: 'escalated', label: 'Escalated to Deletion' },
              ]}
              activeTab={escTab}
              onChange={setEscTab}
            />

            {escTab === 'expired' && (
              <div className="card">
                {escLoading ? (
                  <div className="card-body"><div className="empty-state"><div className="empty-state-text">Loading...</div></div></div>
                ) : expiredList.length === 0 ? (
                  <div className="card-body">
                    <div className="empty-state">
                      <AlertTriangle size={32} style={{ color: 'var(--color-text-muted)', marginBottom: '0.5rem' }} />
                      <div className="empty-state-text">No expired suspensions</div>
                      <div className="text-xs text-muted mt-2">All suspended users are within their suspension period.</div>
                    </div>
                  </div>
                ) : (
                  <div className="card-body p-0">
                    <DataTable
                      columns={[
                        {
                          key: 'name', label: 'User', render: (row) => (
                            <div className="flex items-center gap-2">
                              <div className="user-avatar-sm">{getInitials(row.name)}</div>
                              <span className="cell-link" onClick={() => navigate(`/users/${row.id}`)}>{row.name}</span>
                            </div>
                          ),
                        },
                        { key: 'role', label: 'Role', render: (row) => <StatusBadge status={row.role} /> },
                        { key: 'email', label: 'Email' },
                        {
                          key: 'suspendedUntil', label: 'Suspended Until', render: (row) => (
                            <span style={{ color: 'var(--color-warning)' }}>
                              {formatDateTime(row.suspendedUntil)} <span className="text-xs text-muted">(Expired)</span>
                            </span>
                          ),
                        },
                        {
                          key: 'suspensionReason', label: 'Reason', render: (row) => (
                            <span className="truncate" style={{ maxWidth: 200, display: 'inline-block' }}>
                              {row.suspensionReason || 'No reason provided'}
                            </span>
                          ),
                        },
                        {
                          key: 'actions', label: 'Actions', render: (row) => (
                            <div className="flex gap-1">
                              <button className="btn btn-sm btn-danger" onClick={(e) => { e.stopPropagation(); setActionTarget(row); setActionType('escalate'); }}>
                                Escalate to Deletion
                              </button>
                              <button className="btn btn-sm btn-success" onClick={(e) => { e.stopPropagation(); handleEscalationAction(row, 'reinstate'); }}>
                                Reinstate
                              </button>
                            </div>
                          ),
                        },
                      ]}
                      data={expiredList}
                      onRowClick={(row) => navigate(`/users/${row.id}`)}
                      pageSize={10}
                      emptyMessage="No expired suspensions."
                    />
                  </div>
                )}
              </div>
            )}
            {escTab === 'escalated' && (
              <div className="card">
                {escLoading ? (
                  <div className="card-body"><div className="empty-state"><div className="empty-state-text">Loading...</div></div></div>
                ) : escalatedList.length === 0 ? (
                  <div className="card-body">
                    <div className="empty-state">
                      <Skull size={32} style={{ color: 'var(--color-text-muted)', marginBottom: '0.5rem' }} />
                      <div className="empty-state-text">No escalated accounts</div>
                      <div className="text-xs text-muted mt-2">No users have been escalated to the deletion queue.</div>
                    </div>
                  </div>
                ) : (
                  <div className="card-body p-0">
                    <DataTable
                      columns={[
                        {
                          key: 'name', label: 'User', render: (row) => (
                            <div className="flex items-center gap-2">
                              <div className="user-avatar-sm">{getInitials(row.name)}</div>
                              <span className="cell-link" onClick={() => navigate(`/users/${row.id}`)}>{row.name}</span>
                            </div>
                          ),
                        },
                        { key: 'role', label: 'Role', render: (row) => <StatusBadge status={row.role} /> },
                        { key: 'email', label: 'Email' },
                        {
                          key: 'suspensionReason', label: 'Suspension Reason', render: (row) => (
                            <span className="truncate" style={{ maxWidth: 200, display: 'inline-block' }}>{row.suspensionReason || 'No reason provided'}</span>
                          ),
                        },
                        {
                          key: 'actions', label: 'Actions', render: (row) => (
                            <div className="flex gap-1">
                              <button className="btn btn-sm btn-success" onClick={(e) => { e.stopPropagation(); handleEscalationAction(row, 'reinstate'); }}>Reinstate</button>
                              <button className="btn btn-sm btn-outline" onClick={(e) => { e.stopPropagation(); handleEscalationAction(row, 'keep_suspended'); }}>Keep Suspended</button>
                              <button className="btn btn-sm btn-danger" onClick={(e) => { e.stopPropagation(); setActionTarget(row); setActionType('delete'); }}>Delete Permanently</button>
                            </div>
                          ),
                        },
                      ]}
                      data={escalatedList}
                      onRowClick={(row) => navigate(`/users/${row.id}`)}
                      pageSize={10}
                      emptyMessage="No escalated accounts."
                    />
                  </div>
                )}
              </div>
            )}

            {actionTarget && actionType === 'delete' ? (
              <div className="modal-overlay" onClick={() => { setActionTarget(null); setActionType(null); setDeleteConfirmText(''); }}>
                <div className="modal" onClick={(e) => e.stopPropagation()}>
                  <div className="modal-header">
                    <h3>Delete Account Permanently</h3>
                    <button className="modal-close" onClick={() => { setActionTarget(null); setActionType(null); setDeleteConfirmText(''); }}>
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    </button>
                  </div>
                  <div className="modal-body">
                    <div style={{ padding: '0.75rem', background: 'var(--color-error-subtle, #fee2e2)', borderRadius: 'var(--radius-md)', marginBottom: '1rem', border: '1px solid var(--color-error)', color: 'var(--color-error)' }}>
                      <strong>This action CANNOT be undone.</strong> All personal data will be removed or anonymized.
                    </div>
                    <p style={{ color: 'var(--color-text-muted)', lineHeight: 1.6, marginBottom: '0.75rem' }}>
                      To confirm, type <strong>{actionTarget.name}</strong> below:
                    </p>
                    <input
                      type="text"
                      className="form-input"
                      placeholder={`Type "${actionTarget.name}" to confirm`}
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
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
                    <button className="btn btn-outline" onClick={() => { setActionTarget(null); setActionType(null); setDeleteConfirmText(''); }}>
                      Cancel
                    </button>
                    <button
                      className="btn btn-danger"
                      disabled={deleteConfirmText !== actionTarget?.name}
                      onClick={() => {
                        if (deleteConfirmText === actionTarget?.name) {
                          handleEscalationAction(actionTarget, 'delete_permanently');
                          setDeleteConfirmText('');
                        }
                      }}
                    >
                      Delete Permanently
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <ConfirmModal
                open={!!actionTarget}
                title={actionType === 'escalate' ? 'Escalate to Deletion' : ''}
                message={
                  actionType === 'escalate'
                    ? `Are you sure you want to escalate ${actionTarget?.name} to the deletion queue? This will archive their account and flag it for permanent deletion. The user will be notified.`
                    : ''
                }
                confirmLabel="Escalate"
                variant="danger"
                onConfirm={() => { if (actionType === 'escalate') handleEscalate(actionTarget); }}
                onCancel={() => { setActionTarget(null); setActionType(null); setDeleteConfirmText(''); }}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
