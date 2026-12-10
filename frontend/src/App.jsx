import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, AlertTriangle, ArrowDownToLine, BarChart3, BookOpenCheck, ChevronDown, CircleHelp, ClipboardList, GraduationCap, HeartHandshake, LayoutDashboard, LoaderCircle, LogOut, Menu, Pencil, Plus, Search, Shield, Sparkles, Users, X } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, json } from './api';
import './admin.css';

const sections = [
  ['Overview', LayoutDashboard], ['Students', Users], ['Dropout Prediction', Sparkles],
  ['Risk Analysis', Activity], ['Counselling Cases', HeartHandshake], ['Progress & Reports', ClipboardList],
  ['Model Evaluation', BarChart3], ['User Access', Shield]
];
const label = 'Synthetic Data Evaluation — Not Validated on Real Student Data.';
const blankFeatures = { attendance: '', grade: '', engagement: '' };
const number = (value, digits = 1) => typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '—';
const initials = name => (name || '?').split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
const navLabel = (name, role) => role === 'Student'
  ? ({ Students: 'My profile', 'Counselling Cases': 'My support', 'Progress & Reports': 'My progress' }[name] || name)
  : name;
const pageLabel = (name, role) => role === 'Student' && name === 'Progress & Reports' ? 'My progress' : name;

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [login, setLogin] = useState(true);
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' });
  const [page, setPage] = useState('Overview');
  const [students, setStudents] = useState([]);
  const [predictions, setPredictions] = useState([]);
  const [riskSummary, setRiskSummary] = useState(null);
  const [cases, setCases] = useState([]);
  const [report, setReport] = useState(null);
  const [evaluation, setEvaluation] = useState(null);
  const [progress, setProgress] = useState([]);
  const [users, setUsers] = useState([]);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [profileDialogOpen, setProfileDialogOpen] = useState(false);
  const [profileDraft, setProfileDraft] = useState({ name: '', email: '' });
  const [profileSaving, setProfileSaving] = useState(false);
  const profileMenuRef = useRef(null);
  const [reportDownloading, setReportDownloading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedStudent, setSelectedStudent] = useState('');
  const [features, setFeatures] = useState(blankFeatures);
  const [riskResult, setRiskResult] = useState(null);
  const [studentForm, setStudentForm] = useState({ name: '', email: '', grade: '', attendance: '', engagement: '' });
  const [caseForm, setCaseForm] = useState({ studentId: '', summary: '', priority: 'normal', counsellorId: '' });
  const [progressForm, setProgressForm] = useState({ observation: '', milestone: '' });
  const ownedStudent = students.find(student => student.ownerId === user?.id) || students[0];
  const progressStudentId = user?.role === 'Student'
    ? user.studentId || ownedStudent?.id
    : selectedStudent || students[0]?.id;

  const refresh = useCallback(async current => {
    const [studentData, caseData] = await Promise.all([api('/students'), api('/counselling-cases')]);
    setStudents(studentData.students || []);
    setCases(caseData.cases || []);
    if (['Admin', 'Faculty', 'Counsellor'].includes(current.role)) {
      const predictionData = await api('/predictions');
      setPredictions(predictionData.predictions || []);
    } else setPredictions([]);
    if (['Admin', 'Faculty'].includes(current.role)) setReport(await api('/reports/summary'));
  }, []);

  useEffect(() => {
    api('/auth/me').then(data => { setUser(data.user); return refresh(data.user); })
      .catch(reason => {
        if (!['Authentication required', 'Session is invalid or expired'].includes(reason.message)) setError(reason.message || 'Unable to connect to the EduSupport API.');
      }).finally(() => setAuthLoading(false));
  }, [refresh]);

  useEffect(() => {
    setError('');
    if (!user) return;
    refresh(user).catch(reason => setError(reason.message));
    if (page === 'Model Evaluation' && user.role === 'Admin') api('/model-evaluation').then(setEvaluation).catch(reason => setError(reason.message));
    if (page === 'User Access' && user.role === 'Admin') api('/admin/users').then(data => setUsers(data.users || [])).catch(reason => setError(reason.message));
    if (page === 'Risk Analysis' && ['Admin', 'Faculty', 'Counsellor'].includes(user.role)) api('/risk-summary').then(setRiskSummary).catch(reason => setError(reason.message));
    if (['Progress & Reports', 'Overview'].includes(page) && user.role === 'Student' && progressStudentId)
      api(`/students/${progressStudentId}/progress`).then(data => setProgress(data.progress || [])).catch(reason => setError(reason.message));
    else if (page === 'Progress & Reports' && progressStudentId)
      api(`/students/${progressStudentId}/progress`).then(data => setProgress(data.progress || [])).catch(reason => setError(reason.message));
  }, [page, user, refresh, selectedStudent, progressStudentId]);

  useEffect(() => {
    if (!profileMenuOpen) return undefined;
    const dismiss = event => {
      if (event.type === 'keydown' && event.key === 'Escape') setProfileMenuOpen(false);
      if (event.type === 'mousedown' && !profileMenuRef.current?.contains(event.target)) setProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', dismiss);
    document.addEventListener('keydown', dismiss);
    return () => {
      document.removeEventListener('mousedown', dismiss);
      document.removeEventListener('keydown', dismiss);
    };
  }, [profileMenuOpen]);

  const filteredStudents = useMemo(() => students.filter(item => `${item.name} ${item.email || ''}`.toLowerCase().includes(search.toLowerCase())), [students, search]);
  const visibleSections = sections.filter(([name]) => {
    if (name === 'Model Evaluation') return user?.role === 'Admin';
    if (name === 'User Access') return user?.role === 'Admin';
    if (['Dropout Prediction', 'Risk Analysis'].includes(name)) return ['Admin', 'Faculty', 'Counsellor'].includes(user?.role);
    return true;
  });

  async function submitAuth(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const response = await api(`/auth/${login ? 'login' : 'register'}`, { method: 'POST', body: json(authForm) });
      if (login) { setUser(response.user); setNotice(''); await refresh(response.user); }
      else { setLogin(true); setNotice('Student account created. Sign in to continue.'); }
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }

  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' });
      setUser(null); setStudents([]); setCases([]); setPredictions([]);
    } catch (reason) { setError(reason.message); }
  }

  function openProfileEditor() {
    setProfileDraft({ name: user.name, email: user.email });
    setProfileMenuOpen(false);
    setProfileDialogOpen(true);
  }

  async function saveProfile(event) {
    event.preventDefault();
    setProfileSaving(true);
    setError('');
    try {
      const response = await api('/auth/profile', { method: 'PATCH', body: json(profileDraft) });
      setUser(response.user);
      setProfileDialogOpen(false);
      setNotice('Profile updated.');
      await refresh(response.user);
    } catch (reason) {
      setError(reason.message);
    } finally {
      setProfileSaving(false);
    }
  }

  async function submitStudent(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      await api('/students', { method: 'POST', body: json({ ...studentForm, grade: Number(studentForm.grade), attendance: Number(studentForm.attendance), engagement: Number(studentForm.engagement), synthetic: true }) });
      setStudentForm({ name: '', email: '', grade: '', attendance: '', engagement: '' }); setNotice('Synthetic student record created.'); await refresh(user);
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }

  async function removeStudent(student) {
    if (!window.confirm(`Delete ${student.name}'s student record?`)) return;
    try { await api(`/students/${student.id}`, { method: 'DELETE' }); setNotice('Student record deleted.'); await refresh(user); }
    catch (reason) { setError(reason.message); }
  }

  async function generateSampleStudents() {
    try {
      const result = await api('/students/generate', { method: 'POST', body: json({ count: 24, seed: 731 }) });
      setNotice(`${result.generated} new reproducible synthetic profiles generated.`);
      await refresh(user);
    } catch (reason) { setError(reason.message); }
  }

  async function updateStudent(studentId, changes) {
    try {
      await api(`/students/${studentId}`, { method: 'PATCH', body: json(changes) });
      setNotice('Student record updated.');
      await refresh(user);
    } catch (reason) { setError(reason.message); }
  }

  async function importStudents(file) {
    if (!file) return;
    try {
      const csv = await file.text();
      const result = await api('/students/import.csv', { method: 'POST', body: json({ csv }) });
      setNotice(`${result.imported} synthetic student records imported.`);
      await refresh(user);
    } catch (reason) { setError(reason.message); }
  }

  async function predict(event) {
    event.preventDefault(); setBusy(true); setError(''); setRiskResult(null);
    try {
      const result = await api('/predictions', { method: 'POST', body: json({ studentId: selectedStudent, features: Object.fromEntries(Object.entries(features).map(([key, value]) => [key, Number(value)])) }) });
      setRiskResult(result.prediction); setNotice('Prediction saved to history.'); await refresh(user);
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }

  async function createCase(event) {
    event.preventDefault();
    try { await api('/counselling-cases', { method: 'POST', body: json(caseForm) }); setCaseForm({ studentId: '', summary: '', priority: 'normal', counsellorId: '' }); setNotice('Counselling case created.'); await refresh(user); }
    catch (reason) { setError(reason.message); }
  }

  async function addProgress(event) {
    event.preventDefault(); const studentId = selectedStudent || students[0]?.id;
    if (!studentId) return;
    try {
      await api(`/students/${studentId}/progress`, { method: 'POST', body: json(progressForm) });
      setProgressForm({ observation: '', milestone: '' }); setNotice('Progress observation recorded.');
      const result = await api(`/students/${studentId}/progress`); setProgress(result.progress || []);
    } catch (reason) { setError(reason.message); }
  }

  async function exportStudents() {
    try {
      const response = await fetch('/api/students/export.csv', { credentials: 'include' });
      if (!response.ok) { const data = await response.json(); throw new Error(data.error || 'Export failed'); }
      const blob = await response.blob(); const href = URL.createObjectURL(blob); const anchor = document.createElement('a');
      anchor.href = href; anchor.download = 'synthetic-students.csv'; anchor.click(); URL.revokeObjectURL(href);
    } catch (reason) { setError(reason.message); }
  }

  async function downloadProgressReport() {
    if (!progressStudentId) {
      setError('No student profile is available for this report.');
      return;
    }
    setReportDownloading(true);
    setError('');
    try {
      const csv = await api(`/students/${progressStudentId}/report.csv`);
      const link = document.createElement('a');
      const href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      link.href = href;
      link.download = 'synthetic-student-progress-report.csv';
      link.click();
      URL.revokeObjectURL(href);
      setNotice('Progress report downloaded. It contains saved records only.');
    } catch (reason) {
      setError(reason.message);
    } finally {
      setReportDownloading(false);
    }
  }

  if (authLoading) return <div className="loading-screen"><LoaderCircle className="spin" size={25} /> Loading your workspace…</div>;
  if (!user) return <AuthScreen login={login} setLogin={setLogin} form={authForm} setForm={setAuthForm} submit={submitAuth} busy={busy} error={error} notice={notice} />;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><GraduationCap size={21} /></div><span>EduSupport <b>AI</b></span></div>
      <div className="workspace-caption">WORKSPACE</div>
      <nav>{visibleSections.map(([name, Icon]) => <button key={name} aria-label={navLabel(name, user.role)} aria-current={page === name ? 'page' : undefined} title={navLabel(name, user.role)} className={`nav-item ${page === name ? 'active' : ''}`} onClick={() => setPage(name)}><Icon size={18} /><span>{navLabel(name, user.role)}</span>{name === 'Counselling Cases' && cases.filter(item => item.status !== 'closed').length > 0 && <i className="nav-count">{cases.filter(item => item.status !== 'closed').length}</i>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="help-card"><CircleHelp size={18} /><strong>Need a hand?</strong><span>Explore the support workspace.</span></div></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="crumb"><span>Workspace</span><span className="slash">/</span><b>{pageLabel(page, user.role)}</b></div><div className="top-actions"><span className="date-label">{new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span><div className="profile-menu-wrap" ref={profileMenuRef}><button className="top-profile-button" aria-label="Open profile menu" aria-haspopup="menu" aria-expanded={profileMenuOpen} onClick={() => setProfileMenuOpen(open => !open)}><span className="avatar avatar-small">{initials(user.name)}</span><span className="top-profile-name">{user.name}</span><ChevronDown size={14} /></button>{profileMenuOpen && <div className="profile-dropdown" role="menu"><div className="profile-dropdown-heading"><b>{user.name}</b><small>{user.email} · {user.role}</small></div><button role="menuitem" onClick={openProfileEditor}><Pencil size={15} /> Edit profile</button><button role="menuitem" onClick={logout}><LogOut size={15} /> Sign out</button></div>}</div></div></header>
      <div className="page-content">
        <div className="synthetic-banner"><Shield size={16} /><span>All student records and demonstrations use synthetic data. Predictions are not validated for real students.</span></div>
        {error && <div className="alert alert-error" role="alert"><AlertTriangle size={17} />{error}<button onClick={() => setError('')}><X size={15} /></button></div>}
        {notice && <div className="alert alert-success" role="status">{notice}<button onClick={() => setNotice('')}><X size={15} /></button></div>}
        {page === 'Overview' && <Overview user={user} students={students} predictions={predictions} cases={cases} report={report} progress={progress} navigate={setPage} onDownload={downloadProgressReport} downloading={reportDownloading} />}
        {page === 'Students' && <Students students={filteredStudents} user={user} search={search} setSearch={setSearch} form={studentForm} setForm={setStudentForm} submit={submitStudent} generate={generateSampleStudents} remove={removeStudent} updateStudent={updateStudent} importStudents={importStudents} exportStudents={exportStudents} busy={busy} />}
        {page === 'Dropout Prediction' && <Prediction students={students} selected={selectedStudent} setSelected={setSelectedStudent} features={features} setFeatures={setFeatures} submit={predict} result={riskResult} history={predictions} busy={busy} />}
        {page === 'Risk Analysis' && <RiskAnalysis students={students} predictions={predictions} summary={riskSummary} />}
        {page === 'Counselling Cases' && <Counselling cases={cases} students={students} user={user} form={caseForm} setForm={setCaseForm} submit={createCase} onRefresh={() => refresh(user)} onError={setError} onNotice={setNotice} />}
        {page === 'Progress & Reports' && <ProgressReports students={students} selected={progressStudentId} setSelected={setSelectedStudent} progress={progress} form={progressForm} setForm={setProgressForm} submit={addProgress} report={report} user={user} onDownload={downloadProgressReport} downloading={reportDownloading} />}
        {page === 'Model Evaluation' && <ModelEvaluation data={evaluation} load={() => api('/model-evaluation').then(setEvaluation).catch(reason => setError(reason.message))} />}
        {page === 'User Access' && <UserAccess users={users} students={students} currentUser={user} onError={setError} onNotice={setNotice} onUsers={setUsers} />}
      </div>
    </main>
    {profileDialogOpen && <div className="dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setProfileDialogOpen(false); }}><section className="profile-dialog" role="dialog" aria-modal="true" aria-labelledby="profile-dialog-title"><div className="dialog-heading"><div><div className="eyebrow">ACCOUNT SETTINGS</div><h2 id="profile-dialog-title">Edit profile</h2></div><button className="icon-button" aria-label="Close profile editor" onClick={() => setProfileDialogOpen(false)}><X size={18} /></button></div><form onSubmit={saveProfile}><Field label="Name" value={profileDraft.name} onChange={value => setProfileDraft({ ...profileDraft, name: value })} required minLength={2} maxLength={80} /><Field label="Email address" type="email" value={profileDraft.email} onChange={value => setProfileDraft({ ...profileDraft, email: value })} required /><p className="field-hint">Your account role can only be changed by an Admin.</p><div className="dialog-actions"><button type="button" className="button secondary" onClick={() => setProfileDialogOpen(false)}>Cancel</button><button className="button primary" disabled={profileSaving}>{profileSaving ? 'Saving…' : 'Save profile'}</button></div></form></section></div>}
  </div>;
}

function AuthScreen({ login, setLogin, form, setForm, submit, busy, error, notice }) {
  return <div className="auth-layout"><div className="auth-aside"><div className="brand"><div className="brand-mark"><GraduationCap size={21} /></div><span>EduSupport <b>AI</b></span></div><div className="auth-message"><div className="eyebrow">A SUPPORTIVE LEARNING COMMUNITY</div><h1>Every student deserves a path forward.</h1><p>A thoughtful workspace for educators to identify where support can make a difference.</p><div className="auth-quote">“Progress is built on understanding, not assumptions.”<small>Designed for student wellbeing</small></div></div><div className="auth-legal">Synthetic demonstration data only · Built for educational support</div></div><div className="auth-panel"><form className="auth-form" onSubmit={submit}><div className="eyebrow">{login ? 'WELCOME BACK' : 'GET STARTED'}</div><h2>{login ? 'Sign in to your workspace' : 'Create your student account'}</h2><p className="muted">{login ? 'Enter your account details to continue.' : 'Public registration is available for students only.'}</p>{!login && <Field label="Full name" value={form.name} onChange={value => setForm({ ...form, name: value })} required />}<Field label="Email address" type="email" value={form.email} onChange={value => setForm({ ...form, email: value })} required /><Field label="Password" type="password" value={form.password} onChange={value => setForm({ ...form, password: value })} required minLength={12} /><p className="field-hint">Use at least 12 characters.</p>{error && <p className="form-error">{error}</p>}{notice && <p className="form-success">{notice}</p>}<button className="button primary full" disabled={busy}>{busy ? 'Please wait…' : login ? 'Sign in' : 'Create student account'}</button><p className="auth-switch">{login ? 'New to EduSupport?' : 'Already have an account?'} <button type="button" onClick={() => setLogin(!login)}>{login ? 'Create student account' : 'Sign in'}</button></p></form></div></div>;
}

function Field({ label: name, value, onChange, type = 'text', required, minLength, ...rest }) {
  return <label className="field"><span>{name}</span><input type={type} value={value} required={required} minLength={minLength} onChange={event => onChange(event.target.value)} {...rest} /></label>;
}

function PageTitle({ eyebrow, title, description, action }) {
  return <div className="page-title-row"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p className="muted">{description}</p></div>{action}</div>;
}

function latestPredictions(predictions) {
  const latest = new Map();
  for (const prediction of predictions) {
    const previous = latest.get(prediction.studentId);
    if (!previous || new Date(prediction.createdAt) > new Date(previous.createdAt)) latest.set(prediction.studentId, prediction);
  }
  return [...latest.values()];
}

function MetricCard({ label: title, value, detail, icon: Icon, tone = 'blue' }) {
  return <div className="metric-card"><div className={`metric-icon ${tone}`}><Icon size={19} /></div><div className="metric-label">{title}</div><div className="metric-value">{value}</div><div className="metric-detail">{detail}</div></div>;
}

function Overview({ user, students, predictions, cases, report, progress, navigate, onDownload, downloading }) {
  if (user.role === 'Student') {
    const student = students.find(item => item.ownerId === user.id) || students[0];
    const latestProgress = [...progress].sort((left, right) => new Date(right.occurredAt) - new Date(left.occurredAt)).slice(0, 3);
    const openCases = cases.filter(item => item.status !== 'closed');
    return <><PageTitle eyebrow="YOUR STUDENT SPACE" title={`Welcome, ${user.name.split(' ')[0]}`} description="Your profile, saved progress updates, and support information in one place." action={<button className="button secondary" onClick={() => navigate('Students')}><Pencil size={15} /> My profile</button>} />
      <div className="student-home-grid">
        <section className="card student-profile-card"><div className="student-home-heading"><div className="avatar student-home-avatar">{initials(user.name)}</div><div><div className="eyebrow">MY PROFILE</div><h2>{student?.name || user.name}</h2><p>{student?.email || user.email}</p></div></div><div className="student-profile-facts"><span><small>Grade</small><b>{student?.grade == null ? 'Not recorded' : `${student.grade}%`}</b></span><span><small>Attendance</small><b>{student?.attendance == null ? 'Not recorded' : `${student.attendance}%`}</b></span><span><small>Engagement</small><b>{student?.engagement == null ? 'Not recorded' : `${student.engagement}/10`}</b></span></div><p className="student-profile-hint">Update your name and email from the profile menu in the top-right corner.</p></section>
        <section className="card student-support-card"><div className="card-heading"><div><div className="eyebrow">SUPPORT</div><h3>My support</h3></div><button className="text-button" onClick={() => navigate('Counselling Cases')}>View details →</button></div>{openCases.length ? <div className="student-support-list">{openCases.slice(0, 3).map(item => <div className="student-support-item" key={item.id}><span className="support-status-dot" /><span><b>{item.summary}</b><small>Opened {new Date(item.createdAt).toLocaleDateString()}</small></span><span className={`badge badge-${item.priority}`}>{item.status}</span></div>)}</div> : <Empty icon={HeartHandshake} title="No open support activities" text="If support is arranged, its status will appear here." />}</section>
        <section className="card student-progress-card"><div className="card-heading"><div><div className="eyebrow">SAVED UPDATES</div><h3>Recent progress</h3><p>Only observations recorded by your support team are shown.</p></div><button className="text-button" onClick={() => navigate('Progress & Reports')}>All progress →</button></div>{latestProgress.length ? <div className="timeline student-timeline">{latestProgress.map(item => <article className="timeline-item" key={item.id}><i /><time>{new Date(item.occurredAt).toLocaleDateString()}</time>{item.milestone && <b>{item.milestone}</b>}<p>{item.observation}</p></article>)}</div> : <Empty icon={BookOpenCheck} title="No progress updates yet" text="Your timeline will show updates when they are recorded. No history is generated automatically." />}<button className="button secondary student-report-button" disabled={downloading || !student} onClick={onDownload}><ArrowDownToLine size={15} />{downloading ? 'Preparing report…' : 'Download my progress report'}</button></section>
      </div><p className="student-data-note"><Shield size={15} /> Your workspace uses synthetic demonstration data. Any model evaluation is not validated on real student data.</p></>;
  }
  const riskCount = latestPredictions(predictions).filter(item => item.risk === 'high').length;
  const quickPage = { Admin: 'Students', Faculty: 'Dropout Prediction', Counsellor: 'Risk Analysis', Student: 'Students' }[user.role];
  const quickLabel = { Admin: 'Add student', Faculty: 'New prediction', Counsellor: 'Review risk', Student: 'My profile' }[user.role];
  return <><PageTitle eyebrow="YOUR SUPPORT SNAPSHOT" title={`Good to see you, ${user.name.split(' ')[0]}`} description="Here’s what’s happening across your support workspace." action={<button className="button primary" onClick={() => navigate(quickPage)}><Plus size={16} />{quickLabel}</button>} /><div className="metrics-grid"><MetricCard label="Students" value={user.role === 'Admin' ? students.length : report?.studentCount ?? students.length} detail="Visible to your account" icon={Users} /><MetricCard label="Predictions recorded" value={predictions.length} detail="Saved in this workspace" icon={Activity} tone="teal" /><MetricCard label="High risk flags" value={riskCount} detail="From latest predictions" icon={AlertTriangle} tone="amber" /><MetricCard label="Open support cases" value={cases.filter(item => item.status !== 'closed').length} detail="Across accessible cases" icon={HeartHandshake} tone="violet" /></div><div className="content-grid"><section className="card chart-card"><div className="card-heading"><div><h3>Prediction history</h3><p>Recorded predictions, grouped by date</p></div><button className="text-button" onClick={() => navigate('Risk Analysis')}>View risk analysis →</button></div>{predictions.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height={250}><AreaChart data={aggregateByDate(predictions)} margin={{ top: 10, right: 12, bottom: 0, left: -18 }}><defs><linearGradient id="fillRisk" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#3789e8" stopOpacity={0.21} /><stop offset="100%" stopColor="#3789e8" stopOpacity={0} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ecf0f6" /><XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: '#8893a7', fontSize: 11 }} /><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#8893a7', fontSize: 11 }} /><Tooltip /><Area type="monotone" dataKey="count" stroke="#3984df" strokeWidth={2.5} fill="url(#fillRisk)" /></AreaChart></ResponsiveContainer></div> : <Empty icon={BarChart3} title="No prediction history yet" text="Once predictions are recorded, they’ll appear here." />}</section><section className="card quick-card"><div className="card-heading"><div><h3>Quick actions</h3><p>Jump into your everyday workflow</p></div></div><QuickAction icon={Users} label="Browse students" detail={`${students.length} accessible records`} onClick={() => navigate('Students')} /><QuickAction icon={HeartHandshake} label="Counselling cases" detail={`${cases.length} saved cases`} onClick={() => navigate('Counselling Cases')} /><QuickAction icon={BookOpenCheck} label="Progress & reports" detail="View recorded observations" onClick={() => navigate('Progress & Reports')} /><div className="disclaimer-small"><Shield size={15} />Synthetic demonstrations only</div></section></div></>;
}

function aggregateByDate(items) {
  const grouped = new Map();
  for (const item of items) {
    const date = item.createdAt ? new Date(item.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Unknown';
    grouped.set(date, (grouped.get(date) || 0) + 1);
  }
  return [...grouped].map(([date, count]) => ({ date, count }));
}

function QuickAction({ icon: Icon, label: title, detail, onClick }) {
  return <button className="quick-action" onClick={onClick}><div className="quick-icon"><Icon size={17} /></div><span><b>{title}</b><small>{detail}</small></span><span className="quick-arrow">→</span></button>;
}

function Empty({ icon: Icon, title, text }) {
  return <div className="empty-state"><div className="empty-icon"><Icon size={21} /></div><h4>{title}</h4><p>{text}</p></div>;
}

function Students({ students, user, search, setSearch, form, setForm, submit, generate, remove, updateStudent, importStudents, exportStudents, busy }) {
  if (user.role === 'Student') {
    const student = students.find(item => item.ownerId === user.id) || students[0];
    return <><PageTitle eyebrow="YOUR ACCOUNT" title="My profile" description="Review the synthetic student profile connected to your account." action={<span className="profile-edit-hint">Edit your name or email from the top-right profile menu.</span>} />{student ? <section className="card student-record-card"><div className="student-home-heading"><div className="avatar student-home-avatar">{initials(student.name)}</div><div><div className="eyebrow">SYNTHETIC STUDENT PROFILE</div><h2>{student.name}</h2><p>{student.email || user.email}</p></div></div><div className="student-profile-facts"><span><small>Grade</small><b>{student.grade == null ? 'Not recorded' : `${student.grade}%`}</b></span><span><small>Attendance</small><b>{student.attendance == null ? 'Not recorded' : `${student.attendance}%`}</b></span><span><small>Engagement</small><b>{student.engagement == null ? 'Not recorded' : `${student.engagement}/10`}</b></span></div><div className="student-record-meta"><span>Profile ID</span><code>{student.id}</code><span>Data type</span><b>Synthetic demonstration record</b></div></section> : <Empty icon={Users} title="Student profile unavailable" text="Your account does not currently have a linked student profile. Contact an administrator for help." />}</>;
  }
  const canCreate = user.role === 'Admin';
  const canExport = ['Admin', 'Faculty'].includes(user.role);
  const [editing, setEditing] = useState('');
  const [editForm, setEditForm] = useState({});
  return <><PageTitle eyebrow="STUDENT DIRECTORY" title="Students" description="Search and manage synthetic student records." action={<div className="title-actions">{user.role === 'Admin' && <button className="button secondary" onClick={generate}><Sparkles size={15} /> Generate sample roster</button>}{user.role === 'Admin' && <label className="button secondary file-button"><Plus size={15} /> Import CSV<input type="file" accept=".csv,text/csv" onChange={event => { importStudents(event.target.files?.[0]); event.target.value = ''; }} /></label>}{canExport && <button className="button secondary" onClick={exportStudents}><ArrowDownToLine size={15} /> Export CSV</button>}</div>} />
    {canCreate && <form className="card compact-form student-create" onSubmit={submit}><h3>Add a student</h3><div className="inline-fields"><Field label="Student name" value={form.name} onChange={value => setForm({ ...form, name: value })} required /><Field label="Email (optional)" type="email" value={form.email} onChange={value => setForm({ ...form, email: value })} /><Field label="Grade (0–100)" type="number" min="0" max="100" value={form.grade} onChange={value => setForm({ ...form, grade: value })} required /><Field label="Attendance (0–100)" type="number" min="0" max="100" value={form.attendance} onChange={value => setForm({ ...form, attendance: value })} required /><Field label="Engagement (0–10)" type="number" min="0" max="10" step="0.1" value={form.engagement} onChange={value => setForm({ ...form, engagement: value })} required /></div><button className="button primary" disabled={busy}><Plus size={15} /> Add synthetic student</button></form>}
    <section className="card table-card"><div className="table-toolbar"><div><h3>Student records <span className="count-pill">{students.length}</span></h3><p>Only synthetic demonstration records are supported.</p></div><label className="search-box"><Search size={16} /><input placeholder="Search students…" value={search} onChange={event => setSearch(event.target.value)} /></label></div><div className="table-scroll"><table><thead><tr><th>STUDENT</th><th>GRADE</th><th>ATTENDANCE</th><th>ENGAGEMENT</th><th>DATA TYPE</th><th>ACTIONS</th></tr></thead><tbody>{students.map(student => <tr key={student.id}><td><div className="student-cell"><div className="avatar table-avatar">{initials(student.name)}</div><div><b>{student.name}</b><small>{student.email || student.id.slice(0, 12)}</small></div></div></td><td>{student.grade == null ? '—' : `${student.grade}%`}</td><td>{student.attendance == null ? '—' : `${student.attendance}%`}</td><td>{student.engagement == null ? '—' : `${student.engagement}/10`}</td><td><span className="badge badge-blue">Synthetic</span></td><td>{(user.role === 'Admin' || (user.role === 'Student' && student.ownerId === user.id)) && <button className="icon-button" aria-label={`Edit ${student.name}`} onClick={() => { setEditing(student.id); setEditForm(user.role === 'Admin' ? { name: student.name, email: student.email || '', grade: student.grade ?? '', attendance: student.attendance ?? '', engagement: student.engagement ?? '' } : { name: student.name, email: student.email || '' }); }}>Edit</button>}{user.role === 'Admin' && <button className="icon-button danger-text" aria-label={`Delete ${student.name}`} onClick={() => remove(student)}>Delete</button>}</td></tr>)}</tbody></table></div>{editing && <form className="compact-form edit-form" onSubmit={event => { event.preventDefault(); const changes = { name: editForm.name, email: editForm.email }; for (const key of ['grade', 'attendance', 'engagement']) if (editForm[key] !== undefined && editForm[key] !== '') changes[key] = Number(editForm[key]); updateStudent(editing, changes); setEditing(''); }}><h3>Edit synthetic student</h3><div className="inline-fields">{Object.keys(editForm).map(key => <Field key={key} label={key[0].toUpperCase() + key.slice(1)} type={['grade', 'attendance', 'engagement'].includes(key) ? 'number' : key === 'email' ? 'email' : 'text'} min="0" max={key === 'engagement' ? '10' : key === 'name' || key === 'email' ? undefined : '100'} value={editForm[key]} onChange={value => setEditForm({ ...editForm, [key]: value })} required={key === 'name'} />)}</div><button className="button primary">Save changes</button><button type="button" className="button secondary cancel-button" onClick={() => setEditing('')}>Cancel</button></form>}{students.length === 0 && <Empty icon={Users} title="No student records found" text={search ? 'Try a different name or email.' : 'Student records will appear here when available.'} />}</section></>;
}

function Prediction({ students, selected, setSelected, features, setFeatures, submit, result, history, busy }) {
  return <><PageTitle eyebrow="EARLY SUPPORT INDICATORS" title="Dropout prediction" description="Explore a synthetic model estimate for a selected student. This is not a diagnosis." /><div className="prediction-layout"><form className="card prediction-form" onSubmit={submit}><div className="card-heading"><div><h3>Prediction inputs</h3><p>Enter permitted synthetic academic indicators.</p></div><span className="step-pill">MODEL INPUT</span></div><label className="field"><span>Student</span><select value={selected} onChange={event => setSelected(event.target.value)} required><option value="">Select a student</option>{students.map(student => <option key={student.id} value={student.id}>{student.name}</option>)}</select></label><div className="input-grid"><Field label="Attendance (%)" type="number" min="0" max="100" value={features.attendance} onChange={value => setFeatures({ ...features, attendance: value })} required /><Field label="Grade (%)" type="number" min="0" max="100" value={features.grade} onChange={value => setFeatures({ ...features, grade: value })} required /><Field label="Engagement (0–10)" type="number" min="0" max="10" step="0.1" value={features.engagement} onChange={value => setFeatures({ ...features, engagement: value })} required /></div><div className="prediction-note"><Shield size={16} /><span>All three values are required. Only synthetic inputs are processed.</span></div><button className="button primary full" disabled={busy || !students.length}><Sparkles size={16} />{busy ? 'Calculating…' : 'Generate prediction'}</button></form><section className="card result-card">{result ? <><div className="result-top"><div><div className="eyebrow">ESTIMATED RISK CATEGORY</div><h2 className={`risk-${result.risk}`}>{result.risk} risk</h2></div><div className={`risk-score risk-${result.risk}`}>{number(result.probability * 100, 0)}<small>%</small></div></div><p className="muted">Probability from {result.model?.replaceAll('_', ' ')}. This score is not proof of a student outcome.</p><div className="factor-list"><b>Model-wide influential factors</b>{result.factors?.map(item => <div className="factor" key={item.feature}><span>{item.feature}</span><div className="factor-track"><i style={{ width: `${Math.max(6, item.importance * 100)}%` }} /></div><small>{number(item.importance, 2)}</small></div>)}</div><p className="limitation">{result.limitations}</p><strong className="evaluation-label">{result.evaluationLabel}</strong></> : <Empty icon={Sparkles} title="Your result will appear here" text="Choose a student and enter the required inputs to calculate a synthetic estimate." />}</section></div><section className="card table-card history-card"><div className="table-toolbar"><div><h3>Prediction history</h3><p>Actual predictions saved by your account</p></div><span className="count-pill">{history.length}</span></div>{history.length ? <div className="table-scroll"><table><thead><tr><th>DATE</th><th>RISK</th><th>PROBABILITY</th><th>MODEL</th></tr></thead><tbody>{history.map(item => <tr key={item.id}><td>{new Date(item.createdAt).toLocaleString()}</td><td><span className={`badge badge-${item.risk}`}>{item.risk}</span></td><td>{number(item.probability * 100, 1)}%</td><td>{item.model?.replaceAll('_', ' ')}</td></tr>)}</tbody></table></div> : <Empty icon={Activity} title="No saved predictions yet" text="New predictions will be added here when submitted." />}</section></>;
}

function RiskAnalysis({ students, predictions, summary }) {
  const latest = new Map(latestPredictions(predictions).map(item => [item.studentId, item]));
  const byId = new Map(students.map(item => [item.id, item]));
  return <><PageTitle eyebrow="PATTERNS FOR SUPPORT" title="Risk analysis" description="Review latest synthetic estimates for students you are assigned to. A model score never proves an outcome." /><div className="metrics-grid risk-metrics"><MetricCard label="Students with estimates" value={summary?.studentsWithPredictions ?? latest.size} detail="Latest prediction per student" icon={Users} /><MetricCard label="Higher estimate" value={summary?.byRisk?.high ?? [...latest.values()].filter(item => item.risk === 'high').length} detail="Consider human review" icon={AlertTriangle} tone="amber" /><MetricCard label="Moderate estimate" value={summary?.byRisk?.medium ?? [...latest.values()].filter(item => item.risk === 'medium').length} detail="Synthetic model output" icon={Activity} tone="teal" /></div><section className="card table-card"><div className="table-toolbar"><div><h3>Latest recorded estimates</h3><p>Only students with saved predictions are shown.</p></div></div>{latest.size ? <div className="table-scroll"><table><thead><tr><th>STUDENT</th><th>RISK CATEGORY</th><th>PROBABILITY</th><th>RECORDED</th><th>MODEL</th></tr></thead><tbody>{[...latest.values()].map(item => <tr key={item.id}><td>{byId.get(item.studentId)?.name || 'Assigned student'}</td><td><span className={`badge badge-${item.risk}`}>{item.risk}</span></td><td>{number(item.probability * 100, 1)}%</td><td>{new Date(item.createdAt).toLocaleString()}</td><td>{item.model?.replaceAll('_', ' ')}</td></tr>)}</tbody></table></div> : <Empty icon={Activity} title="No risk estimates to review" text="No saved predictions are available for your assigned students." />}</section><p className="evaluation-label disclaimer-line">{label}</p></>;
}

function Counselling({ cases, students, user, form, setForm, submit, onRefresh, onError, onNotice }) {
  const canCreate = ['Admin', 'Faculty', 'Counsellor'].includes(user.role);
  const [openCase, setOpenCase] = useState('');
  const [interventions, setInterventions] = useState([]);
  const [interventionForm, setInterventionForm] = useState({ note: '', followUpAt: '' });
  const [localError, setLocalError] = useState('');
  const [counsellors, setCounsellors] = useState([]);
  useEffect(() => {
    if (user.role === 'Admin') api('/admin/users').then(data => setCounsellors((data.users || []).filter(account => account.role === 'Counsellor'))).catch(reason => setLocalError(reason.message));
  }, [user.role]);
  async function showInterventions(caseId) {
    setLocalError('');
    try {
      setInterventions((await api(`/counselling-cases/${caseId}/interventions`)).interventions || []);
      setOpenCase(caseId);
    } catch (reason) { setLocalError(reason.message); }
  }
  async function addIntervention(event, caseId) {
    event.preventDefault();
    try {
      const payload = { ...interventionForm, followUpAt: interventionForm.followUpAt ? new Date(interventionForm.followUpAt).toISOString() : null };
      await api(`/counselling-cases/${caseId}/interventions`, { method: 'POST', body: json(payload) });
      setInterventionForm({ note: '', followUpAt: '' });
      await showInterventions(caseId);
    } catch (reason) { setLocalError(reason.message); }
  }
  async function changeStatus(caseId, status) {
    try {
      await api(`/counselling-cases/${caseId}`, { method: 'PATCH', body: json({ status }) });
      await onRefresh();
      onNotice('Counselling case status updated.');
    } catch (reason) { onError(reason.message); }
  }
  return <>
    <PageTitle eyebrow="STUDENT SUPPORT" title="Counselling cases" description="Track assigned support cases and dated intervention activity." />
    {canCreate && <form className="card compact-form case-form" onSubmit={submit}>
      <h3>Create a counselling case</h3>
      <div className="case-form-grid">
        <label className="field"><span>Student</span><select value={form.studentId} onChange={event => setForm({ ...form, studentId: event.target.value })} required><option value="">Select a student</option>{students.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
        <label className="field"><span>Priority</span><select value={form.priority} onChange={event => setForm({ ...form, priority: event.target.value })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></label>
        <Field label="Case summary (no sensitive details)" value={form.summary} onChange={value => setForm({ ...form, summary: value })} required minLength={4} />
      </div>
      {user.role === 'Admin' && <label className="field counselor-field"><span>Assign counsellor (optional)</span><select value={form.counsellorId || ''} onChange={event => setForm({ ...form, counsellorId: event.target.value })}><option value="">Unassigned</option>{counsellors.map(account => <option value={account.id} key={account.id}>{account.name}</option>)}</select></label>}
      <button className="button primary"><Plus size={15} /> Create case</button>
    </form>}
    <section className="card table-card">
      <div className="table-toolbar"><div><h3>Accessible support cases <span className="count-pill">{cases.length}</span></h3><p>Private intervention records are available only to Admins and assigned Counsellors.</p></div></div>
      {localError && <p className="form-error">{localError}</p>}
      {cases.length ? <div className="case-list">{cases.map(item => <article className="case-item" key={item.id}>
        <div className="case-item-head"><div><b>{item.summary}</b><small>{students.find(student => student.id === item.studentId)?.name || 'Assigned student'} · opened {new Date(item.createdAt).toLocaleDateString()}</small></div><span className={`badge badge-${item.priority === 'high' ? 'high' : 'blue'}`}>{item.priority}</span></div>
        <div className="case-controls"><span className="status-dot">{item.status}</span>{['Admin', 'Counsellor'].includes(user.role) && item.status === 'open' && <button className="button secondary" onClick={() => changeStatus(item.id, 'in-progress')}>Start case</button>}{['Admin', 'Counsellor'].includes(user.role) && item.status !== 'closed' && <button className="button secondary" onClick={() => changeStatus(item.id, 'closed')}>Close case</button>}{['Admin', 'Counsellor'].includes(user.role) && <button className="button secondary" onClick={() => openCase === item.id ? setOpenCase('') : showInterventions(item.id)}>Interventions & follow-ups</button>}</div>
        {openCase === item.id && <div className="intervention-panel">{interventions.length ? interventions.map(record => <div className="intervention-entry" key={record.id}><time>{new Date(record.createdAt).toLocaleString()}</time><p>{record.note}</p>{record.followUpAt && <small>Follow-up: {new Date(record.followUpAt).toLocaleString()} {Date.parse(record.followUpAt) < Date.now() ? '· overdue' : ''}</small>}</div>) : <p className="muted">No intervention or follow-up records yet.</p>}{['Admin', 'Counsellor'].includes(user.role) && item.status !== 'closed' && <form className="intervention-form" onSubmit={event => addIntervention(event, item.id)}><Field label="Session note / intervention" value={interventionForm.note} onChange={value => setInterventionForm({ ...interventionForm, note: value })} required minLength={2} /><Field label="Follow-up date (optional)" type="datetime-local" value={interventionForm.followUpAt} onChange={value => setInterventionForm({ ...interventionForm, followUpAt: value })} /><button className="button primary">Save intervention</button></form>}</div>}
      </article>)}</div> : <Empty icon={HeartHandshake} title="No counselling cases yet" text="Cases assigned to your account will appear here." />}
    </section>
    <section className="card support-note"><Shield size={18} /><span><b>Confidential support</b><small>Intervention notes and follow-up records are restricted to Admins and assigned Counsellors.</small></span></section>
  </>;
}

function ProgressReports({ students, selected, setSelected, progress, form, setForm, submit, report, user, onDownload, downloading }) {
  const studentId = selected || students[0]?.id || '';
  const studentView = user.role === 'Student';
  return <><PageTitle eyebrow={studentView ? 'YOUR SAVED RECORDS' : 'MEASURABLE SUPPORT'} title={studentView ? 'My progress' : 'Progress & reports'} description={studentView ? 'Review the progress observations saved for your profile and download a copy.' : 'Progress timelines show only observations actually recorded by authorized staff.'} action={studentView && <button className="button primary" disabled={downloading || !studentId} onClick={onDownload}><ArrowDownToLine size={15} />{downloading ? 'Preparing…' : 'Download report'}</button>} />{['Admin', 'Faculty'].includes(user.role) && <div className="metrics-grid report-metrics"><MetricCard label="Accessible students" value={report?.studentCount ?? '—'} detail="From saved student records" icon={Users} /><MetricCard label="Recorded predictions" value={report?.predictionCount ?? '—'} detail="Saved model requests" icon={Activity} tone="teal" /><MetricCard label="Progress observations" value={report?.progressCount ?? '—'} detail="Actual dated records" icon={BookOpenCheck} tone="violet" /></div>}<section className="card progress-card"><div className="card-heading"><div><h3>{studentView ? 'My progress timeline' : 'Student progress timeline'}</h3><p>{studentView ? 'Only saved observations for your profile are displayed.' : 'No artificial chart history is generated.'}</p></div>{!studentView && <label className="field inline-select"><span>Student</span><select value={studentId} onChange={event => setSelected(event.target.value)}><option value="">Select a student</option>{students.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}</div>{!studentView && ['Admin', 'Faculty', 'Counsellor'].includes(user.role) && studentId && <form className="progress-form" onSubmit={submit}><Field label="Progress observation" value={form.observation} onChange={value => setForm({ ...form, observation: value })} required /><Field label="Milestone (optional)" value={form.milestone} onChange={value => setForm({ ...form, milestone: value })} /><button className="button primary"><Plus size={15} /> Record update</button></form>}{progress.length ? <div className="timeline">{progress.map(item => <article className="timeline-item" key={item.id}><i /><time>{new Date(item.occurredAt).toLocaleString()}</time>{item.milestone && <b>{item.milestone}</b>}<p>{item.observation}</p></article>)}</div> : <Empty icon={BookOpenCheck} title="No progress observations recorded" text="This timeline will show saved observations as they are added—no history is filled in automatically." />}</section><section className="card report-disclaimer"><Shield size={17} /><div><b>{studentView ? 'Your report contains only your saved records' : 'Reports contain recorded data only'}</b><p>{studentView ? 'The CSV includes your synthetic profile and actual dated progress observations; it does not add prediction or counselling history.' : 'Aggregate values are computed from saved JSON records. No history, outcome, or intervention effect is fabricated.'}</p></div></section></>;
}

function ModelEvaluation({ data, load }) {
  return <><PageTitle eyebrow="SYNTHETIC BENCHMARK" title="Model evaluation" description="Held-out test metrics from reproducible, generated experiment data." action={!data && <button className="button primary" onClick={load}><BarChart3 size={16} /> Run evaluation</button>} /><div className="synthetic-banner prominent"><AlertTriangle size={17} /><b>{data?.evaluationLabel || label}</b></div>{data ? <><section className="card evaluation-method"><div className="card-heading"><div><h3>Evaluation methodology</h3><p>{data.methodology}</p></div></div><div className="split-pills"><span>Seed <b>{data.seed}</b></span><span>Train <b>{data.splits.train}</b></span><span>Validation <b>{data.splits.validation}</b></span><span>Held-out test <b>{data.splits.test}</b></span><span>Selected by validation F1 <b>{data.selectedByValidationF1.replaceAll('_', ' ')}</b></span></div></section><div className="evaluation-grid">{Object.entries(data.models).map(([name, metrics]) => <section className="card model-card" key={name}><div className="model-heading"><div className="metric-icon blue"><BarChart3 size={18} /></div><div><div className="eyebrow">HELD-OUT TEST RESULTS</div><h3>{name.replaceAll('_', ' ')}</h3></div></div><div className="model-metrics">{[['Precision', metrics.precision], ['Recall', metrics.recall], ['F1 score', metrics.f1], ['ROC-AUC', metrics.rocAuc]].map(([key, value]) => <div key={key}><span>{key}</span><b>{number(value, 4)}</b></div>)}</div><div className="confusion"><b>Confusion matrix</b><small>Rows: actual [no, yes]; columns: predicted [no, yes]</small><code>{JSON.stringify(metrics.confusionMatrix)}</code></div><strong className="evaluation-label">{label}</strong></section>)}</div></> : <section className="card"><Empty icon={BarChart3} title="Evaluation has not been loaded" text="Load the actual held-out synthetic test metrics from the ML service." /></section>}</>;
}

function UserAccess({ users, students, currentUser, onError, onNotice, onUsers }) {
  const [assignments, setAssignments] = useState({});
  useEffect(() => {
    setAssignments(Object.fromEntries(users.map(user => [user.id, user.assignedStudents || []])));
  }, [users]);
  async function changeRole(userId, role) {
    try {
      await api(`/admin/users/${userId}/role`, { method: 'PATCH', body: json({ role }) });
      const result = await api('/admin/users');
      onUsers(result.users || []);
      onNotice('Account role updated.');
    } catch (reason) { onError(reason.message); }
  }
  async function saveAssignments(userId) {
    try {
      await api(`/admin/users/${userId}/assignments`, { method: 'PATCH', body: json({ studentIds: assignments[userId] || [] }) });
      const result = await api('/admin/users');
      onUsers(result.users || []);
      onNotice('Student assignments saved.');
    } catch (reason) { onError(reason.message); }
  }
  return <><PageTitle eyebrow="ADMINISTRATION" title="User access" description="Assign staff roles and limit access to the students they support." /><section className="card table-card"><div className="table-toolbar"><div><h3>Accounts <span className="count-pill">{users.length}</span></h3><p>Admin accounts are provisioned from server environment configuration.</p></div></div>{users.length ? <div className="table-scroll"><table><thead><tr><th>ACCOUNT</th><th>ROLE</th><th>ASSIGNED STUDENTS</th><th></th></tr></thead><tbody>{users.map(account => <tr key={account.id}><td><div className="student-cell"><div className="avatar table-avatar">{initials(account.name)}</div><div><b>{account.name}</b><small>{account.email}</small></div></div></td><td>{account.role === 'Admin' ? <span className="badge badge-blue">Admin</span> : <select className="role-select" value={account.role} onChange={event => changeRole(account.id, event.target.value)} disabled={account.id === currentUser.id}><option>Student</option><option>Faculty</option><option>Counsellor</option></select>}</td><td>{['Faculty', 'Counsellor'].includes(account.role) ? <select className="assignment-select" multiple aria-label={`Students assigned to ${account.name}`} value={assignments[account.id] || []} onChange={event => setAssignments({ ...assignments, [account.id]: [...event.target.selectedOptions].map(option => option.value) })}>{students.map(student => <option key={student.id} value={student.id}>{student.name}</option>)}</select> : <span className="muted">—</span>}</td><td>{['Faculty', 'Counsellor'].includes(account.role) && <button className="button secondary" onClick={() => saveAssignments(account.id)}>Save assignments</button>}</td></tr>)}</tbody></table></div> : <Empty icon={Shield} title="No accounts available" text="Accounts will appear here after registration or Admin provisioning." />}</section></>;
}
