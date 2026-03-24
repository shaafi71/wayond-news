import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  RefreshCw, Zap, CheckCircle, XCircle, Clock, TrendingUp,
  ArrowRight, BarChart2, FileText, Search, SlidersHorizontal,
  AlertTriangle, ExternalLink, Sparkles, Calendar, Edit3,
  Activity, Newspaper, ChevronRight, Timer, Cpu, Radio
} from 'lucide-react';
import {
  getDashboardStats, getDashboardPosts, runFullPipeline,
  getAutoPostsStatus, approvePipelinePost, rejectPipelinePost,
  resolveImageUrl, updateDashboardPost,
} from '../lib/api';
import PostEditModal from '../components/PostEditModal';

const TEAL = '#004e41';
const DARK = '#002e28';
const GOLD = '#d1ae4a';

// ── Countdown hook ────────────────────────────────────────────────────────────
function useCountdown(targetISO) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    if (!targetISO) return;
    const tick = () => setSecs(Math.max(0, Math.floor((new Date(targetISO) - Date.now()) / 1000)));
    tick();
    const iv = setInterval(tick, 1000);
    return () => clearInterval(iv);
  }, [targetISO]);
  return {
    h: String(Math.floor(secs / 3600)).padStart(2, '0'),
    m: String(Math.floor((secs % 3600) / 60)).padStart(2, '0'),
    s: String(secs % 60).padStart(2, '0'),
    total: secs,
  };
}

// ── Time ago ──────────────────────────────────────────────────────────────────
function timeAgo(iso) {
  if (!iso) return '';
  const d = Math.floor((Date.now() - new Date(iso)) / 1000);
  if (d < 60)  return `${d}s ago`;
  if (d < 3600) return `${Math.floor(d / 60)}m ago`;
  if (d < 86400) return `${Math.floor(d / 3600)}h ago`;
  return `${Math.floor(d / 86400)}d ago`;
}

// ── Countdown digits ──────────────────────────────────────────────────────────
function CountdownUnit({ value, label }) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-3xl font-black tabular-nums leading-none" style={{ color: GOLD, fontFamily: 'ui-monospace, monospace' }}>
        {value}
      </span>
      <span className="text-[9px] uppercase tracking-widest mt-1" style={{ color: 'rgba(255,255,255,0.45)' }}>{label}</span>
    </div>
  );
}
function Colon() {
  return <span className="text-2xl font-black leading-none mb-1" style={{ color: GOLD, opacity: 0.6 }}>:</span>;
}

// ── Pending post card ─────────────────────────────────────────────────────────
function PendingCard({ post, onApprove, onReject, onEdit, busy }) {
  const img = resolveImageUrl(post.image_url);
  const score = post.confidence_score ?? post.relevance_score ?? null;
  const isPipeline = !!post.pipeline_run_id;

  return (
    <div className="flex gap-3.5 bg-white rounded-2xl border border-gray-100 p-3 hover:border-gray-200 hover:shadow-lg transition-all duration-200 group">
      {/* Image */}
      <div className="relative shrink-0 w-[72px] h-[90px] rounded-xl overflow-hidden bg-gray-100">
        {img
          ? <img src={img} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
          : <div className="w-full h-full flex items-center justify-center" style={{ background: `linear-gradient(135deg, ${DARK}, ${TEAL})` }}>
              <Newspaper size={22} className="text-white/30" />
            </div>
        }
        {isPipeline && post.pipeline_rank === 1 && (
          <span className="absolute top-1 left-1 text-[8px] font-black px-1.5 py-0.5 rounded-md" style={{ background: GOLD, color: DARK }}>
            #1
          </span>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-semibold text-gray-900 line-clamp-2 leading-snug">
          {post.headline || post.title}
        </p>
        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
          <span className="text-[11px] text-gray-400">{post.source_name || 'News'}</span>
          {score !== null && (
            <span className="text-[11px] font-bold" style={{ color: GOLD }}>{score}</span>
          )}
          {isPipeline && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold text-white/90"
              style={{ background: TEAL }}>AUTO</span>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-1.5 shrink-0 justify-center">
        <button
          onClick={onApprove}
          disabled={!!busy}
          className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold text-white transition disabled:opacity-50"
          style={{ background: TEAL }}
        >
          {busy === 'approve' ? <RefreshCw size={10} className="animate-spin" /> : <CheckCircle size={10} />}
          Approve
        </button>
        <button
          onClick={onReject}
          disabled={!!busy}
          className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-red-200 text-red-500 hover:bg-red-50 transition disabled:opacity-50"
        >
          {busy === 'reject' ? <RefreshCw size={10} className="animate-spin" /> : <XCircle size={10} />}
          Reject
        </button>
        <button
          onClick={onEdit}
          className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold border border-gray-200 text-gray-500 hover:bg-gray-50 transition"
        >
          <Edit3 size={10} /> Edit
        </button>
      </div>
    </div>
  );
}

// ── Main Dashboard ─────────────────────────────────────────────────────────────
export default function Dashboard() {
  const navigate = useNavigate();
  const [autoStatus, setAutoStatus]   = useState(null);
  const [pendingPosts, setPendingPosts] = useState([]);
  const [stats, setStats]             = useState(null);
  const [loading, setLoading]         = useState(true);
  const [generating, setGenerating]   = useState(false);
  const [editPost, setEditPost]       = useState(null);
  const [busyMap, setBusyMap]         = useState({});

  const countdown    = useCountdown(autoStatus?.next_run_at);
  const reviewCd     = useCountdown(autoStatus?.current_batch?.review_expires_at);

  const loadData = useCallback(async () => {
    try {
      const [statusRes, postsRes, statsRes] = await Promise.all([
        getAutoPostsStatus(),
        getDashboardPosts({ status: 'draft', limit: 9 }),
        getDashboardStats(),
      ]);
      setAutoStatus(statusRes.data);
      setPendingPosts(postsRes.data.posts || []);
      setStats(statsRes.data);
    } catch (e) {
      console.error('Dashboard load failed:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const handleGenerate = async () => {
    setGenerating(true);
    try { await runFullPipeline(); await loadData(); } catch (e) { console.error(e); }
    setGenerating(false);
  };

  const handleAction = async (postId, action) => {
    setBusyMap(b => ({ ...b, [postId]: action }));
    try {
      if (action === 'approve') await approvePipelinePost(postId);
      else await rejectPipelinePost(postId);
      setPendingPosts(p => p.filter(x => x._id !== postId));
      setAutoStatus(prev => prev ? { ...prev, pending_review: Math.max(0, (prev.pending_review || 0) - 1) } : prev);
    } catch (e) { console.error(e); }
    finally { setBusyMap(b => ({ ...b, [postId]: null })); }
  };

  const trending  = autoStatus?.trending_news   || [];
  const health    = autoStatus?.pipeline_health  || {};
  const history   = autoStatus?.cycle_history    || [];
  const batch     = autoStatus?.current_batch;
  const reviewActive = batch && !batch.review_expired && batch.review_remaining_secs > 0;
  const schedHours = autoStatus?.schedule_hours_dubai || [9, 12, 16, 19];

  const shortcuts = [
    { label: 'All Posts',   icon: FileText,          path: '/posts',        count: stats?.total },
    { label: 'News Search', icon: Search,             path: '/news-search',  count: null },
    { label: 'News Filter', icon: SlidersHorizontal,  path: '/news-filter',  count: null },
    { label: 'Auto Posts',  icon: Radio,              path: '/auto-posts',   count: autoStatus?.pending_review || null },
  ];

  return (
    <div className="flex-1 overflow-auto" style={{ background: '#f4f6f5' }}>

      {/* ── HERO HEADER ──────────────────────────────────────────────────────── */}
      <div style={{ background: `linear-gradient(135deg, ${DARK} 0%, ${TEAL} 60%, #005a4a 100%)` }}
        className="relative overflow-hidden">
        {/* Subtle grid pattern */}
        <div className="absolute inset-0 opacity-[0.04]"
          style={{ backgroundImage: 'repeating-linear-gradient(0deg,#fff 0,#fff 1px,transparent 1px,transparent 40px),repeating-linear-gradient(90deg,#fff 0,#fff 1px,transparent 1px,transparent 40px)' }} />

        <div className="relative px-6 py-5">
          {/* Top row */}
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-xl font-black text-white tracking-tight">Content Studio</h1>
              <div className="flex items-center gap-3 mt-2 flex-wrap">
                {stats && [
                  { label: 'drafts',   v: stats.draft,     c: 'text-amber-300' },
                  { label: 'approved', v: stats.approved,  c: 'text-emerald-300' },
                  { label: 'posted',   v: stats.posted,    c: 'text-sky-300' },
                  { label: 'scheduled',v: stats.scheduled, c: 'text-purple-300' },
                ].map(({ label, v, c }) => (
                  <span key={label} className={`text-[12px] font-semibold ${c}`}>
                    {v} <span className="text-white/40 font-normal">{label}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Countdown block */}
            <div className="flex items-center gap-5">
              <div className="flex flex-col items-end gap-1">
                <div className="flex items-center gap-1.5">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75" style={{ background: '#4ade80' }}></span>
                    <span className="relative inline-flex rounded-full h-2 w-2" style={{ background: '#4ade80' }}></span>
                  </span>
                  <span className="text-[11px] font-semibold text-white/60 uppercase tracking-wider">
                    Next run — {schedHours.map(h => `${h}:00`).join(', ')} Dubai
                  </span>
                </div>
                <div className="flex items-end gap-2">
                  <CountdownUnit value={countdown.h} label="hrs" />
                  <Colon />
                  <CountdownUnit value={countdown.m} label="min" />
                  <Colon />
                  <CountdownUnit value={countdown.s} label="sec" />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  onClick={handleGenerate}
                  disabled={generating}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-[12px] font-bold text-white border border-white/20 hover:border-white/40 transition disabled:opacity-60"
                  style={{ background: 'rgba(255,255,255,0.1)', backdropFilter: 'blur(8px)' }}
                >
                  {generating ? <RefreshCw size={13} className="animate-spin" /> : <Zap size={13} />}
                  {generating ? 'Running…' : 'Run Now'}
                </button>
                <button onClick={loadData}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-[11px] text-white/60 hover:text-white/80 border border-white/10 hover:border-white/20 transition"
                  style={{ background: 'rgba(255,255,255,0.05)' }}>
                  <RefreshCw size={11} className={loading ? 'animate-spin' : ''} /> Refresh
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── REVIEW ALERT BANNER ──────────────────────────────────────────────── */}
      {reviewActive && (
        <div className="mx-6 mt-4 rounded-2xl border border-amber-200 px-5 py-3.5 flex items-center gap-3"
          style={{ background: 'linear-gradient(135deg, #fffbeb, #fef3c7)' }}>
          <AlertTriangle size={16} className="text-amber-500 shrink-0" />
          <div className="flex-1 min-w-0">
            <span className="text-[13px] font-bold text-amber-800">
              Batch review closes in{' '}
              <span className="font-black tabular-nums">{reviewCd.m}:{reviewCd.s}</span>
            </span>
            <span className="text-[12px] text-amber-600 ml-2">
              — {batch.posts?.length || 0} auto-generated posts need your decision
            </span>
          </div>
          <button onClick={() => navigate('/auto-posts')}
            className="shrink-0 flex items-center gap-1 text-[11px] font-bold text-amber-700 hover:text-amber-900 transition">
            Review <ChevronRight size={13} />
          </button>
        </div>
      )}

      {/* ── MAIN BODY ────────────────────────────────────────────────────────── */}
      <div className="flex gap-5 p-6 items-start">

        {/* ── LEFT: PENDING POSTS ──────────────────────────────────────────── */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <h2 className="text-[15px] font-black text-gray-900">Pending Review</h2>
              {pendingPosts.length > 0 && (
                <span className="text-[11px] font-black px-2 py-0.5 rounded-full text-white"
                  style={{ background: TEAL }}>{pendingPosts.length}</span>
              )}
            </div>
            <button onClick={() => navigate('/posts')}
              className="text-[12px] font-semibold flex items-center gap-1 hover:opacity-70 transition"
              style={{ color: TEAL }}>
              All posts <ArrowRight size={12} />
            </button>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map(i => (
                <div key={i} className="bg-white rounded-2xl border border-gray-100 h-[108px] animate-pulse" />
              ))}
            </div>
          ) : pendingPosts.length === 0 ? (
            <div className="bg-white rounded-2xl border-2 border-dashed border-gray-200 p-12 text-center">
              <CheckCircle size={40} className="mx-auto mb-3 text-emerald-300" />
              <p className="text-[14px] font-semibold text-gray-500">All caught up!</p>
              <p className="text-[12px] text-gray-400 mt-1">No posts waiting for review.</p>
              <button onClick={handleGenerate} disabled={generating}
                className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-[12px] font-bold text-white disabled:opacity-60 transition"
                style={{ background: TEAL }}>
                <Zap size={13} /> {generating ? 'Running pipeline…' : 'Generate New Posts'}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {pendingPosts.map(post => (
                <PendingCard
                  key={post._id}
                  post={post}
                  busy={busyMap[post._id]}
                  onApprove={() => handleAction(post._id, 'approve')}
                  onReject={() => handleAction(post._id, 'reject')}
                  onEdit={() => setEditPost(post)}
                />
              ))}
              {pendingPosts.length >= 9 && (
                <button onClick={() => navigate('/posts')}
                  className="w-full py-3 rounded-2xl text-[12px] font-semibold border-2 border-dashed border-gray-200 text-gray-400 hover:border-gray-300 hover:text-gray-600 transition">
                  View all pending posts →
                </button>
              )}
            </div>
          )}
        </div>

        {/* ── RIGHT SIDEBAR ───────────────────────────────────────────────── */}
        <div className="w-[320px] shrink-0 space-y-4">

          {/* Shortcuts */}
          <div className="bg-white rounded-2xl border border-gray-100 p-4">
            <h3 className="text-[12px] font-black uppercase tracking-wider text-gray-400 mb-3">Quick Access</h3>
            <div className="grid grid-cols-2 gap-2">
              {shortcuts.map(({ label, icon: Icon, path, count }) => (
                <button key={path} onClick={() => navigate(path)}
                  className="group relative flex flex-col items-start gap-1.5 p-3 rounded-xl border border-gray-100 hover:border-gray-200 hover:shadow-sm transition-all text-left"
                  style={{ background: '#fafafa' }}>
                  <Icon size={16} style={{ color: TEAL }} />
                  <span className="text-[12px] font-semibold text-gray-700">{label}</span>
                  {count != null && count > 0 && (
                    <span className="absolute top-2 right-2 text-[10px] font-black w-5 h-5 rounded-full flex items-center justify-center text-white"
                      style={{ background: GOLD, color: DARK }}>{count}</span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Trending news */}
          <div className="bg-white rounded-2xl border border-gray-100 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[12px] font-black uppercase tracking-wider text-gray-400">Trending Today</h3>
              <button onClick={() => navigate('/news-search')}
                className="text-[11px] font-semibold flex items-center gap-0.5 hover:opacity-70 transition"
                style={{ color: TEAL }}>
                More <ArrowRight size={11} />
              </button>
            </div>
            {trending.length === 0 ? (
              <p className="text-[12px] text-gray-400 text-center py-4">No trending articles yet</p>
            ) : (
              <div className="space-y-3">
                {trending.slice(0, 5).map((a, i) => (
                  <div key={i} className="group flex items-start gap-2.5">
                    <span className="text-[11px] font-black tabular-nums mt-0.5 w-4 text-right shrink-0" style={{ color: GOLD }}>
                      {i + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[12px] font-semibold text-gray-800 line-clamp-2 leading-snug group-hover:text-gray-900 transition">
                        {a.title}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[10px] text-gray-400">{a.source}</span>
                        {a.overall_score > 0 && (
                          <span className="text-[10px] font-bold" style={{ color: GOLD }}>{a.overall_score}</span>
                        )}
                        <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-semibold
                          ${a.sentiment === 'positive' ? 'bg-emerald-100 text-emerald-600'
                          : a.sentiment === 'negative' ? 'bg-red-100 text-red-600'
                          : 'bg-gray-100 text-gray-500'}`}>
                          {a.sentiment}
                        </span>
                      </div>
                      {/* Score bar */}
                      <div className="mt-1 h-0.5 rounded-full bg-gray-100 overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-700"
                          style={{ width: `${Math.min(100, a.overall_score || 0)}%`, background: GOLD }} />
                      </div>
                    </div>
                    {a.url && (
                      <a href={a.url} target="_blank" rel="noopener noreferrer"
                        className="shrink-0 text-gray-300 hover:text-gray-500 transition mt-0.5">
                        <ExternalLink size={10} />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pipeline health */}
          <div className="rounded-2xl border border-gray-100 p-4" style={{ background: `linear-gradient(135deg, ${DARK}, ${TEAL})` }}>
            <h3 className="text-[12px] font-black uppercase tracking-wider mb-3" style={{ color: 'rgba(255,255,255,0.5)' }}>
              Pipeline Health
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: 'Scored',   v: health.scored   || 0 },
                { label: 'Approved', v: health.approved  || 0 },
                { label: 'Pass Rate',v: `${health.pass_rate || 0}%` },
              ].map(({ label, v }) => (
                <div key={label} className="text-center">
                  <p className="text-2xl font-black tabular-nums text-white leading-none">{v}</p>
                  <p className="text-[9px] uppercase tracking-wider mt-1" style={{ color: 'rgba(255,255,255,0.45)' }}>{label}</p>
                </div>
              ))}
            </div>
            {health.posts_today > 0 && (
              <p className="text-[11px] mt-3 pt-3 border-t border-white/10 text-center" style={{ color: 'rgba(255,255,255,0.5)' }}>
                <span className="font-bold text-white">{health.posts_today}</span> posts created today
              </p>
            )}
          </div>

          {/* Cycle history / Activity */}
          {history.length > 0 && (
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <h3 className="text-[12px] font-black uppercase tracking-wider text-gray-400 mb-3">Recent Cycles</h3>
              <div className="space-y-2.5">
                {history.slice(0, 5).map((r, i) => (
                  <div key={r.run_id} className="flex items-center gap-2.5">
                    <div className="relative shrink-0">
                      <div className={`w-2 h-2 rounded-full ${r.posted > 0 ? '' : r.scheduled > 0 ? '' : 'bg-gray-300'}`}
                        style={{ background: r.posted > 0 ? '#4ade80' : r.scheduled > 0 ? GOLD : undefined }} />
                      {i < history.length - 1 && (
                        <div className="absolute top-2.5 left-[3px] w-px h-4 bg-gray-100" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-gray-700">
                          Run {r.run_id?.slice(-4)}
                        </span>
                        <span className="text-[10px] text-gray-400">{timeAgo(r.created_at)}</span>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[10px] text-gray-400">{r.total} posts</span>
                        {r.posted > 0   && <span className="text-[10px] font-semibold text-emerald-500">✓ {r.posted} posted</span>}
                        {r.scheduled > 0 && <span className="text-[10px] font-semibold text-amber-500">⏰ {r.scheduled} scheduled</span>}
                        {r.draft > 0    && <span className="text-[10px] text-gray-400">{r.draft} draft</span>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>

      {/* ── EDIT MODAL ───────────────────────────────────────────────────────── */}
      {editPost && (
        <PostEditModal
          post={editPost}
          onClose={() => setEditPost(null)}
          onSave={() => { setEditPost(null); loadData(); }}
        />
      )}
    </div>
  );
}
