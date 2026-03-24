import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  RefreshCw, Zap, CheckCircle, XCircle, Edit3, ExternalLink,
  ChevronRight, Clock, Radio, Send, AlertTriangle, Calendar,
  TrendingUp, BarChart2, Cpu, Activity, Newspaper, Star,
  ArrowRight, Timer, Circle, ArrowUp
} from 'lucide-react';
import api, {
  getAutoPostsStatus, approvePipelinePost, rejectPipelinePost, resetToDraft,
  resolveImageUrl, updateDashboardPost,
} from '../lib/api';
import PostEditModal from '../components/PostEditModal';

const TEAL = '#004e41';
const DARK = '#002e28';
const GOLD = '#d1ae4a';
const CHARCOAL = '#1a2332';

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
    days: Math.floor(secs / 86400),
  };
}

function timeAgo(iso) {
  if (!iso) return '';
  const d = Math.floor((Date.now() - new Date(iso)) / 1000);
  if (d < 60) return `${d}s ago`;
  if (d < 3600) return `${Math.floor(d / 60)}m ago`;
  if (d < 86400) return `${Math.floor(d / 3600)}h ago`;
  return `${Math.floor(d / 86400)}d ago`;
}

function fmtDateTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-AE', {
    timeZone: 'Asia/Dubai',
    month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
    hour12: false,
  }) + ' Dubai';
}

// ── Countdown card ─────────────────────────────────────────────────────────────
function CountdownCard({ title, subtitle, cd, color, icon: Icon, active }) {
  const isGold  = color === 'gold';
  const bg = isGold
    ? `linear-gradient(135deg, #3d2a00, #5a3e00, #7a5500)`
    : `linear-gradient(135deg, ${DARK}, ${TEAL}, #005a4a)`;

  return (
    <div className="rounded-2xl p-5 flex flex-col gap-4 relative overflow-hidden" style={{ background: bg }}>
      {/* Grid overlay */}
      <div className="absolute inset-0 opacity-[0.04]"
        style={{ backgroundImage: 'repeating-linear-gradient(0deg,#fff 0,#fff 1px,transparent 1px,transparent 32px),repeating-linear-gradient(90deg,#fff 0,#fff 1px,transparent 1px,transparent 32px)' }} />

      <div className="relative flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          {active && (
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75"
                style={{ background: isGold ? GOLD : '#4ade80' }} />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5"
                style={{ background: isGold ? GOLD : '#4ade80' }} />
            </span>
          )}
          <h3 className="text-[11px] font-black uppercase tracking-widest"
            style={{ color: isGold ? GOLD : 'rgba(255,255,255,0.6)' }}>
            {title}
          </h3>
        </div>
        <Icon size={18} style={{ color: isGold ? GOLD : 'rgba(255,255,255,0.3)' }} />
      </div>

      {cd.total > 0 ? (
        <div className="relative flex items-end gap-2">
          {cd.days > 0 && (
            <>
              <div className="flex flex-col items-center">
                <span className="text-5xl font-black tabular-nums leading-none"
                  style={{ color: isGold ? GOLD : 'white', fontFamily: 'ui-monospace,monospace' }}>
                  {String(cd.days).padStart(2,'0')}
                </span>
                <span className="text-[9px] uppercase tracking-widest mt-1"
                  style={{ color: 'rgba(255,255,255,0.4)' }}>days</span>
              </div>
              <span className="text-4xl font-black mb-1.5" style={{ color: isGold ? GOLD : 'rgba(255,255,255,0.4)' }}>:</span>
            </>
          )}
          {[
            { v: cd.h, l: 'hrs' },
            { v: cd.m, l: 'min' },
            { v: cd.s, l: 'sec' },
          ].map(({ v, l }, i) => (
            <React.Fragment key={l}>
              {i > 0 && (
                <span className="text-4xl font-black mb-1.5"
                  style={{ color: isGold ? `${GOLD}80` : 'rgba(255,255,255,0.3)' }}>:</span>
              )}
              <div className="flex flex-col items-center">
                <span className="text-5xl font-black tabular-nums leading-none"
                  style={{ color: isGold ? GOLD : 'white', fontFamily: 'ui-monospace,monospace' }}>
                  {v}
                </span>
                <span className="text-[9px] uppercase tracking-widest mt-1"
                  style={{ color: 'rgba(255,255,255,0.4)' }}>{l}</span>
              </div>
            </React.Fragment>
          ))}
        </div>
      ) : (
        <div className="relative">
          <p className="text-3xl font-black text-white/30">—</p>
        </div>
      )}

      <p className="relative text-[11px] leading-relaxed" style={{ color: 'rgba(255,255,255,0.5)' }}>
        {subtitle}
      </p>
    </div>
  );
}

// ── Review progress bar ───────────────────────────────────────────────────────
function ReviewProgress({ batch, cd }) {
  const totalSecs = 50 * 60;
  const pct = Math.max(0, Math.min(100, (cd.total / totalSecs) * 100));
  const urgent = cd.total < 600; // < 10 mins

  return (
    <div className={`rounded-2xl border p-4 ${urgent ? 'border-red-200 bg-red-50' : 'border-amber-200 bg-amber-50'}`}>
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex items-center gap-2">
          <AlertTriangle size={14} className={urgent ? 'text-red-500' : 'text-amber-500'} />
          <span className={`text-[13px] font-bold ${urgent ? 'text-red-700' : 'text-amber-700'}`}>
            Review window{urgent ? ' — URGENT' : ''}
          </span>
        </div>
        <span className={`text-[14px] font-black tabular-nums ${urgent ? 'text-red-600' : 'text-amber-600'}`}
          style={{ fontFamily: 'ui-monospace,monospace' }}>
          {cd.m}:{cd.s}
        </span>
      </div>
      <div className="h-2 rounded-full bg-white/60 overflow-hidden">
        <div className="h-full rounded-full transition-all duration-1000"
          style={{
            width: `${pct}%`,
            background: urgent
              ? 'linear-gradient(90deg,#ef4444,#f97316)'
              : `linear-gradient(90deg,${GOLD},#f59e0b)`,
          }} />
      </div>
      <p className={`text-[11px] mt-2 ${urgent ? 'text-red-500' : 'text-amber-600'}`}>
        Auto-selects <strong>Rank #1</strong> post if no approval before window closes
        {batch.posts?.[0]?.posting_time && ` · Posts at ${fmtDateTime(batch.posts[0].posting_time)}`}
      </p>
    </div>
  );
}

// ── Top pick card ─────────────────────────────────────────────────────────────
function TopPickCard({ post, onApprove, onReject, onEdit, busy }) {
  const img = resolveImageUrl(post.image_url);
  return (
    <div className="rounded-2xl overflow-hidden border-2 shadow-xl"
      style={{ borderColor: GOLD, boxShadow: `0 0 40px ${GOLD}22` }}>
      {/* Badge */}
      <div className="px-4 py-2 flex items-center justify-between"
        style={{ background: `linear-gradient(90deg,${DARK},${TEAL})` }}>
        <div className="flex items-center gap-2">
          <Star size={13} style={{ color: GOLD }} fill={GOLD} />
          <span className="text-[11px] font-black uppercase tracking-widest text-white">Auto-Pick — Rank #1</span>
        </div>
        {post.confidence_score != null && (
          <span className="text-[11px] font-black" style={{ color: GOLD }}>Score: {post.confidence_score}</span>
        )}
      </div>

      <div className="bg-white">
        <div className="flex gap-4 p-4">
          {/* Image */}
          <div className="shrink-0 w-28 h-36 rounded-xl overflow-hidden bg-gray-100">
            {img
              ? <img src={img} alt="" className="w-full h-full object-cover" />
              : <div className="w-full h-full flex items-center justify-center"
                  style={{ background: `linear-gradient(135deg,${DARK},${TEAL})` }}>
                  <Newspaper size={28} className="text-white/30" />
                </div>
            }
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <h3 className="text-[15px] font-black text-gray-900 leading-snug">{post.headline}</h3>
            {post.source_name && (
              <div className="flex items-center gap-2 mt-1.5">
                <span className="text-[12px] text-gray-500">Source: <strong>{post.source_name}</strong></span>
                {post.source_url && (
                  <a href={post.source_url} target="_blank" rel="noopener noreferrer"
                    className="text-gray-300 hover:text-gray-500 transition">
                    <ExternalLink size={11} />
                  </a>
                )}
              </div>
            )}
            {post.caption && (
              <p className="text-[12px] text-gray-500 mt-2 line-clamp-2 leading-relaxed">{post.caption}</p>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="px-4 pb-4 flex items-center gap-2.5">
          <button onClick={onApprove} disabled={!!busy}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-[13px] font-bold text-white transition disabled:opacity-50"
            style={{ background: TEAL }}>
            {busy === 'approve' ? <RefreshCw size={13} className="animate-spin" /> : <CheckCircle size={13} />}
            Approve & Schedule
          </button>
          <button onClick={onReject} disabled={!!busy}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-semibold border-2 border-red-200 text-red-500 hover:bg-red-50 transition disabled:opacity-50">
            {busy === 'reject' ? <RefreshCw size={13} className="animate-spin" /> : <XCircle size={13} />}
            Reject
          </button>
          <button onClick={onEdit}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-semibold border-2 border-gray-200 text-gray-600 hover:bg-gray-50 transition">
            <Edit3 size={13} /> Edit
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Alternative card ──────────────────────────────────────────────────────────
function AlternativeCard({ post, rank, onSwap, onApprove, busy, windowActive }) {
  const img = resolveImageUrl(post.image_url);
  const isSelected = post.manually_approved;
  return (
    <div className="bg-white rounded-2xl overflow-hidden transition-all"
      style={{
        border: isSelected ? `2px solid ${TEAL}` : '1px solid #e5e7eb',
        boxShadow: isSelected ? `0 0 0 3px ${TEAL}18` : undefined,
      }}>
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100"
        style={{ background: isSelected ? `${TEAL}08` : '#fafafa' }}>
        <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">
          Option #{rank}
        </span>
        {isSelected && (
          <span className="flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full"
            style={{ background: `${TEAL}15`, color: TEAL }}>
            ✓ Selected — will be scheduled
          </span>
        )}
      </div>
      <div className="p-3 flex gap-3">
        <div className="shrink-0 w-14 h-[72px] rounded-lg overflow-hidden bg-gray-100">
          {img
            ? <img src={img} alt="" className="w-full h-full object-cover" />
            : <div className="w-full h-full" style={{ background: `linear-gradient(135deg,${DARK},${TEAL})` }} />
          }
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[12px] font-semibold text-gray-800 line-clamp-2 leading-snug">{post.headline}</p>
          <p className="text-[10px] text-gray-400 mt-0.5">{post.source_name}</p>
          {post.confidence_score != null && (
            <p className="text-[10px] font-bold mt-0.5" style={{ color: GOLD }}>Score: {post.confidence_score}</p>
          )}
        </div>
      </div>
      <div className="px-3 pb-3 flex flex-col gap-1.5">
        {isSelected ? (
          <div className="w-full py-1.5 rounded-lg text-[11px] font-bold text-center"
            style={{ background: `${TEAL}12`, color: TEAL, border: `1.5px solid ${TEAL}40` }}>
            ✓ Will be posted at scheduled time
          </div>
        ) : windowActive ? (
          <>
            {/* Promote to Rank #1 — swaps ranks, stays in review window */}
            <button onClick={onSwap} disabled={!!busy}
              className="w-full py-1.5 rounded-lg text-[11px] font-bold border-2 transition disabled:opacity-50 hover:shadow-sm flex items-center justify-center gap-1"
              style={{ borderColor: TEAL, color: TEAL }}>
              {busy === 'swap'
                ? <RefreshCw size={11} className="animate-spin" />
                : <ArrowUp size={11} />}
              Promote to Rank #1
            </button>
            {/* Approve directly — skips rank swap, schedules immediately */}
            <button onClick={onApprove} disabled={!!busy}
              className="w-full py-1.5 rounded-lg text-[11px] font-bold border transition disabled:opacity-50 hover:shadow-sm flex items-center justify-center gap-1 text-gray-500 border-gray-200 hover:bg-gray-50">
              {busy === 'approve'
                ? <RefreshCw size={11} className="animate-spin" />
                : <CheckCircle size={11} />}
              Approve & Schedule
            </button>
          </>
        ) : (
          <div className="w-full py-1.5 rounded-lg text-[11px] text-center text-gray-400 border border-dashed border-gray-200">
            Review window closed
          </div>
        )}
      </div>
    </div>
  );
}

// ── Cycle history ─────────────────────────────────────────────────────────────
function CycleHistory({ history }) {
  if (!history.length) return null;
  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-5">
      <h3 className="text-[13px] font-black text-gray-800 mb-4 flex items-center gap-2">
        <Activity size={14} style={{ color: TEAL }} /> Cycle History
      </h3>
      <div className="space-y-3">
        {history.map((r, i) => {
          const statusColor = r.posted > 0 ? '#4ade80' : r.scheduled > 0 ? GOLD : '#d1d5db';
          return (
            <div key={r.run_id} className="flex items-start gap-3">
              <div className="relative shrink-0 pt-0.5">
                <div className="w-3 h-3 rounded-full border-2 border-white shadow-sm"
                  style={{ background: statusColor }} />
                {i < history.length - 1 && (
                  <div className="absolute top-4 left-[5px] w-px bg-gray-100" style={{ height: '36px' }} />
                )}
              </div>
              <div className="flex-1 pb-3 border-b border-gray-50 last:border-0">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-bold text-gray-700">
                    Run {r.run_id?.slice(-4) || '—'}</span>
                  <span className="text-[10px] text-gray-400">{timeAgo(r.created_at)}</span>
                </div>
                <div className="flex items-center gap-3 mt-1">
                  <span className="text-[11px] text-gray-500">{r.total} posts generated</span>
                  {r.posted > 0    && <span className="text-[11px] font-semibold text-emerald-500">✓ {r.posted} posted</span>}
                  {r.scheduled > 0 && <span className="text-[11px] font-semibold text-amber-500">⏰ {r.scheduled} scheduled</span>}
                  {r.draft > 0     && <span className="text-[11px] text-gray-400">{r.draft} draft</span>}
                  {r.rejected > 0  && <span className="text-[11px] text-red-400">{r.rejected} rejected</span>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Main AutoPosts page ────────────────────────────────────────────────────────
export default function AutoPosts() {
  const navigate = useNavigate();
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [editPost, setEditPost] = useState(null);
  const [busyMap, setBusyMap] = useState({});

  const nextRunCd  = useCountdown(data?.next_run_at);
  const nextLiveCd = useCountdown(data?.next_live?.scheduled_at);
  const reviewCd   = useCountdown(data?.current_batch?.review_expires_at);

  const loadData = useCallback(async () => {
    try {
      const res = await getAutoPostsStatus();
      setData(res.data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  // Auto-refresh every 30s
  useEffect(() => {
    const iv = setInterval(loadData, 30000);
    return () => clearInterval(iv);
  }, [loadData]);

  const handleAction = async (postId, action, rejectOthers = false) => {
    setBusyMap(b => ({ ...b, [postId]: action }));
    try {
      if (action === 'approve') {
        // Immediately schedule the post at its posting_time (no waiting for celery beat)
        await approvePipelinePost(postId);
        // When swapping an alternative in, reset others to plain draft
        if (rejectOthers && data?.current_batch?.posts) {
          const others = data.current_batch.posts.filter(p => p._id !== postId);
          await Promise.all(others.map(p => resetToDraft(p._id)));
        }
        // Navigate to scheduled tab so user can see the post is queued
        navigate('/posts?filter=scheduled');
        return;
      } else {
        await rejectPipelinePost(postId);
      }
      await loadData();
    } catch (e) {
      console.error(e);
      await loadData();
    }
    finally { setBusyMap(b => ({ ...b, [postId]: null })); }
  };

  // Swap a rank-2/3 post to rank 1 without approving — stays in review window.
  // auto_schedule_posts will then auto-select the new rank-1 if no approval comes.
  const handleSwap = async (postId) => {
    setBusyMap(b => ({ ...b, [postId]: 'swap' }));
    try {
      await api.post(`/api/posts/posts/${postId}/promote`);
      await loadData();
    } catch (e) {
      console.error('Swap failed:', e);
      await loadData();
    } finally {
      setBusyMap(b => ({ ...b, [postId]: null }));
    }
  };

  const batch   = data?.current_batch;
  const batchActive = batch && !batch.review_expired && batch.review_remaining_secs > 0;
  const topPick = batch?.posts?.[0];
  const alts    = batch?.posts?.slice(1) || [];
  const schedHours = data?.schedule_hours_dubai || [9, 12, 19];
  const trending = data?.trending_news || [];
  const health   = data?.pipeline_health || {};

  return (
    <div className="flex-1 overflow-auto" style={{ background: '#f4f6f5' }}>

      {/* ── HEADER ───────────────────────────────────────────────────────────── */}
      <div style={{ background: `linear-gradient(135deg, ${DARK} 0%, ${TEAL} 60%, #005a4a 100%)` }}
        className="relative overflow-hidden px-6 py-5">
        <div className="absolute inset-0 opacity-[0.04]"
          style={{ backgroundImage: 'repeating-linear-gradient(0deg,#fff 0,#fff 1px,transparent 1px,transparent 32px),repeating-linear-gradient(90deg,#fff 0,#fff 1px,transparent 1px,transparent 32px)' }} />
        <div className="relative flex items-center justify-between">
          <div>
            <h1 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
              <Radio size={18} style={{ color: GOLD }} /> Auto Posts
            </h1>
            <p className="text-[12px] mt-0.5" style={{ color: 'rgba(255,255,255,0.5)' }}>
              Pipeline runs at {schedHours.map(h => `${h}:00`).join(', ')} Dubai · 50-min review window
            </p>
          </div>
          <button onClick={loadData}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-semibold text-white/60 hover:text-white border border-white/10 hover:border-white/25 transition"
            style={{ background: 'rgba(255,255,255,0.07)' }}>
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      <div className="p-6 space-y-5">

        {/* ── DUAL COUNTDOWN ──────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-4">
          <CountdownCard
            title="Next Pipeline Run"
            subtitle={`Runs at ${schedHours.map(h => `${h}:00`).join(', ')} Dubai — fetches & generates posts`}
            cd={nextRunCd}
            color="teal"
            icon={Cpu}
            active
          />
          <CountdownCard
            title="Next Post Going Live"
            subtitle={data?.next_live
              ? `"${(data.next_live.headline || '').slice(0, 60)}${data.next_live.headline?.length > 60 ? '…' : ''}" · ${fmtDateTime(data?.next_live?.scheduled_at)}`
              : 'No post currently scheduled for publishing'}
            cd={nextLiveCd}
            color={data?.next_live ? 'gold' : 'teal'}
            icon={Send}
            active={!!data?.next_live}
          />
        </div>

        {/* ── ACTIVE BATCH ─────────────────────────────────────────────────────── */}
        {loading && (
          <div className="bg-white rounded-2xl border border-gray-100 h-48 animate-pulse" />
        )}

        {!loading && batchActive && topPick && (
          <div className="space-y-4">
            <ReviewProgress batch={batch} cd={reviewCd} />

            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-black text-gray-900 flex items-center gap-2">
                <Timer size={15} style={{ color: TEAL }} />
                Batch <span className="text-gray-400 font-mono text-[13px]">{batch.run_id}</span>
              </h2>
              <span className="text-[11px] font-semibold text-gray-400">
                {batch.posts?.length || 0} posts generated
              </span>
            </div>

            {/* Top pick */}
            <TopPickCard
              post={topPick}
              busy={busyMap[topPick._id]}
              onApprove={() => handleAction(topPick._id, 'approve')}
              onReject={() => handleAction(topPick._id, 'reject')}
              onEdit={() => setEditPost(topPick)}
            />

            {/* Alternatives */}
            {alts.length > 0 && (
              <div>
                <p className="text-[11px] font-black uppercase tracking-widest text-gray-400 mb-2.5">
                  Alternatives
                </p>
                <div className="grid grid-cols-2 gap-3">
                  {alts.map((alt, i) => (
                    <AlternativeCard
                      key={alt._id}
                      post={alt}
                      rank={i + 2}
                      busy={busyMap[alt._id]}
                      windowActive={batchActive}
                      onSwap={() => handleSwap(alt._id)}
                      onApprove={() => handleAction(alt._id, 'approve', true)}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {!loading && !batchActive && (
          <div className="bg-white rounded-2xl border-2 border-dashed border-gray-200 p-10 text-center">
            <Clock size={36} className="mx-auto mb-3 text-gray-200" />
            <p className="text-[14px] font-bold text-gray-500">No active review batch</p>
            <p className="text-[12px] text-gray-400 mt-1">
              {batch?.review_expired
                ? 'Review window expired — batch was auto-processed'
                : 'Next batch generated at the next pipeline run'}
            </p>
          </div>
        )}

        {/* ── NEXT POST GOING LIVE PREVIEW ──────────────────────────────────── */}
        {data?.next_live && (
          <div
            className="rounded-2xl border border-gray-100 overflow-hidden bg-white cursor-pointer hover:shadow-md transition-shadow"
            onClick={() => navigate(`/posts?filter=scheduled&highlight=${data.next_live._id}`)}
            title="View in Scheduled posts"
          >
            <div className="px-4 py-2.5 flex items-center gap-2 border-b border-gray-100"
              style={{ background: '#fafafa' }}>
              <Send size={13} style={{ color: TEAL }} />
              <span className="text-[12px] font-black text-gray-700 uppercase tracking-wider">
                Scheduled to go live
              </span>
              <span className="ml-auto text-[11px] font-semibold" style={{ color: TEAL }}>
                {fmtDateTime(data.next_live.scheduled_at)}
              </span>
            </div>
            <div className="p-4 flex items-center gap-3">
              {data.next_live.image_url && (
                <div className="shrink-0 w-14 h-[70px] rounded-lg overflow-hidden bg-gray-100">
                  <img src={resolveImageUrl(data.next_live.image_url)} alt=""
                    className="w-full h-full object-cover" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-bold text-gray-900">{data.next_live.headline}</p>
                {data.next_live.source_name && (
                  <p className="text-[11px] text-gray-400 mt-0.5">{data.next_live.source_name}</p>
                )}
              </div>
              <div className="ml-auto flex flex-col items-end gap-1.5">
                <div className="flex flex-col items-end gap-0.5">
                  <span className="text-[20px] font-black tabular-nums" style={{ color: GOLD, fontFamily: 'ui-monospace,monospace' }}>
                    {nextLiveCd.total > 0 ? `${nextLiveCd.h}:${nextLiveCd.m}:${nextLiveCd.s}` : 'Now'}
                  </span>
                  <span className="text-[9px] uppercase tracking-widest text-gray-400">until live</span>
                </div>
                <div
                  className="flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-lg border transition hover:shadow-sm"
                  style={{ borderColor: TEAL, color: TEAL, background: `${TEAL}08` }}>
                  <ExternalLink size={9} /> View post
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── TRENDING NEWS ────────────────────────────────────────────────── */}
        {trending.length > 0 && (
          <div className="bg-white rounded-2xl border border-gray-100 p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[13px] font-black text-gray-800 flex items-center gap-2">
                <TrendingUp size={14} style={{ color: TEAL }} /> Top Scoring Articles
              </h3>
              <button onClick={() => navigate('/news-search')}
                className="text-[11px] font-semibold flex items-center gap-1 hover:opacity-70 transition"
                style={{ color: TEAL }}>
                News Feed <ArrowRight size={11} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {trending.map((a, i) => (
                <div key={i} className="flex items-start gap-2.5 p-3 rounded-xl bg-gray-50 hover:bg-gray-100 transition group">
                  <span className="text-[11px] font-black tabular-nums mt-0.5 shrink-0" style={{ color: GOLD }}>
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[12px] font-semibold text-gray-800 line-clamp-2 leading-snug">{a.title}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[10px] text-gray-400">{a.source}</span>
                      {a.overall_score > 0 && (
                        <span className="text-[10px] font-black" style={{ color: GOLD }}>{a.overall_score}</span>
                      )}
                    </div>
                    <div className="mt-1.5 h-1 rounded-full bg-gray-200 overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${Math.min(100, a.overall_score || 0)}%`, background: GOLD }} />
                    </div>
                  </div>
                  {a.url && (
                    <a href={a.url} target="_blank" rel="noopener noreferrer"
                      className="shrink-0 text-gray-300 hover:text-gray-500 transition group-hover:text-gray-400 mt-0.5">
                      <ExternalLink size={11} />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── PIPELINE HEALTH ──────────────────────────────────────────────── */}
        <div className="rounded-2xl p-5 relative overflow-hidden"
          style={{ background: `linear-gradient(135deg, ${DARK}, ${TEAL})` }}>
          <div className="absolute inset-0 opacity-[0.04]"
            style={{ backgroundImage: 'repeating-linear-gradient(0deg,#fff 0,#fff 1px,transparent 1px,transparent 32px),repeating-linear-gradient(90deg,#fff 0,#fff 1px,transparent 1px,transparent 32px)' }} />
          <div className="relative">
            <h3 className="text-[11px] font-black uppercase tracking-widest mb-4"
              style={{ color: 'rgba(255,255,255,0.45)' }}>
              Pipeline Health
            </h3>
            <div className="grid grid-cols-4 gap-4">
              {[
                { label: 'Scored',     v: health.scored    || 0 },
                { label: 'Approved',   v: health.approved  || 0 },
                { label: 'Pass Rate',  v: `${health.pass_rate || 0}%` },
                { label: 'Posts Today',v: health.posts_today || 0 },
              ].map(({ label, v }) => (
                <div key={label} className="text-center">
                  <p className="text-3xl font-black tabular-nums text-white leading-none">{v}</p>
                  <p className="text-[9px] uppercase tracking-widest mt-1.5"
                    style={{ color: 'rgba(255,255,255,0.4)' }}>{label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── CYCLE HISTORY ────────────────────────────────────────────────── */}
        <CycleHistory history={data?.cycle_history || []} />

      </div>

      {/* ── EDIT MODAL ──────────────────────────────────────────────────────── */}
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
