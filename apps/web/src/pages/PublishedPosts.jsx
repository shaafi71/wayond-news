import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import {
  Globe, RefreshCw, BarChart2, Trash2, Eye, ExternalLink,
  ChevronDown, ChevronUp, Heart, MessageCircle, Share2,
  Repeat2, Bookmark, MousePointerClick, TrendingUp, Users,
  Zap, Layers, ArrowLeft, CheckCircle, AlertCircle, Clock,
  Radio, Send
} from 'lucide-react'
import {
  getPublishedPosts, getPostInsights, deleteFromPlatform,
  deletePublishedPost, resolveImageUrl
} from '../lib/api'
import PostEditModal from '../components/PostEditModal'

const TEAL = '#004e41'
const DARK = '#002e28'
const GOLD = '#d1ae4a'

const PLAT = {
  facebook:  { label: 'Facebook',  color: '#1877f2', bg: '#e8f0fd', icon: '🔵' },
  instagram: { label: 'Instagram', color: '#c13584', bg: '#fce4ec', icon: '📷' },
  twitter:   { label: 'X',         color: '#111',    bg: '#f0f0f0', icon: '𝕏'  },
  linkedin:  { label: 'LinkedIn',  color: '#0a66c2', bg: '#e8f2fb', icon: '💼' },
  whatsapp:  { label: 'WhatsApp',  color: '#25d366', bg: '#e6faf0', icon: '💬' },
}

function fmt(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-AE', {
    timeZone: 'Asia/Dubai', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }) + ' GST'
}
function ago(iso) {
  if (!iso) return ''
  const s = Math.floor((Date.now() - new Date(iso)) / 1000)
  if (s < 60)   return `${s}s ago`
  if (s < 3600) return `${Math.floor(s/60)}m ago`
  if (s < 86400)return `${Math.floor(s/3600)}h ago`
  return `${Math.floor(s/86400)}d ago`
}

/* ─── Metric chip ─────────────────────────────────────────────────────────── */
function Chip({ icon: Icon, label, value, color }) {
  return (
    <div className="flex flex-col items-center gap-0.5 min-w-[52px]">
      <Icon size={13} color={color || '#9ca3af'} />
      <span className="text-[15px] font-black tabular-nums leading-none"
        style={{ color: color || TEAL }}>{value ?? '—'}</span>
      <span className="text-[9px] uppercase tracking-wider text-gray-400">{label}</span>
    </div>
  )
}

/* ─── Insights panel ──────────────────────────────────────────────────────── */
function InsightsPanel({ postId, cached, cachedAt }) {
  const [data,    setData]    = useState(cached || null)
  const [loading, setLoading] = useState(false)
  const [at,      setAt]      = useState(cachedAt || null)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const r = await getPostInsights(postId)
      setData(r.data.insights)
      setAt(r.data.fetched_at)
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }, [postId])

  useEffect(() => { if (!cached) refresh() }, [])

  const renderPlat = (plat, metrics) => {
    const cfg = PLAT[plat] || { label: plat, color: '#888', bg: '#f9f9f9', icon: '🌐' }
    return (
      <div key={plat} className="rounded-xl border overflow-hidden mb-2.5"
        style={{ borderColor: `${cfg.color}30` }}>
        <div className="flex items-center gap-2 px-3 py-2 border-b"
          style={{ background: `${cfg.color}12`, borderColor: `${cfg.color}20` }}>
          <span className="text-[11px] font-black uppercase tracking-wider"
            style={{ color: cfg.color }}>{cfg.icon} {cfg.label}</span>
        </div>
        {metrics.error ? (
          <div className="px-3 py-2 text-[11px] text-red-400 flex items-center gap-1.5">
            <AlertCircle size={11} /> {metrics.error}
          </div>
        ) : (
          <div className="flex flex-wrap gap-3 px-3 py-3">
            {metrics.impressions != null && <Chip icon={TrendingUp}   label="Impr."    value={metrics.impressions?.toLocaleString()} />}
            {metrics.reach       != null && <Chip icon={Users}        label="Reach"    value={metrics.reach?.toLocaleString()} />}
            {metrics.likes       != null && <Chip icon={Heart}        label="Likes"    value={metrics.likes}       color="#e1306c" />}
            {metrics.comments    != null && <Chip icon={MessageCircle}label="Cmts"     value={metrics.comments}    color="#1877f2" />}
            {metrics.shares      != null && <Chip icon={Share2}       label="Shares"   value={metrics.shares} />}
            {metrics.saved       != null && <Chip icon={Bookmark}     label="Saved"    value={metrics.saved}       color={GOLD} />}
            {metrics.clicks      != null && <Chip icon={MousePointerClick} label="Clicks" value={metrics.clicks} />}
            {metrics.retweets    != null && <Chip icon={Repeat2}      label="RT"       value={metrics.retweets}    color="#1da1f2" />}
            {metrics.replies     != null && <Chip icon={MessageCircle}label="Replies"  value={metrics.replies} />}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="border-t border-gray-100 pt-4 mt-1">
      <div className="flex items-center justify-between mb-3">
        <span className="text-[11px] font-black uppercase tracking-wider text-gray-700 flex items-center gap-1.5">
          <BarChart2 size={13} color={TEAL} /> Engagement Insights
        </span>
        <button onClick={refresh} disabled={loading}
          className="flex items-center gap-1 text-[10px] font-semibold text-gray-400 hover:text-gray-700 transition">
          <RefreshCw size={10} className={loading ? 'animate-spin' : ''} />
          {loading ? 'Fetching…' : at ? `${ago(at)}` : 'Load'}
        </button>
      </div>

      {loading && !data && (
        <div className="space-y-2">
          {[1,2].map(i => <div key={i} className="h-16 bg-gray-100 rounded-xl animate-pulse" />)}
        </div>
      )}

      {data && Object.keys(data).length > 0
        ? Object.entries(data).map(([plat, m]) => renderPlat(plat, m))
        : !loading && (
          <div className="text-center py-4 text-[11px] text-gray-400 italic">
            No insights yet — it may take a few hours after publishing
          </div>
        )}
    </div>
  )
}

/* ─── Platform delete strip ───────────────────────────────────────────────── */
function PlatformDeleteStrip({ post, deletedPlatforms, onDeleted }) {
  const [busy,    setBusy]    = useState({})
  const [errors,  setErrors]  = useState({})

  // Normalise platform_post_ids — API may return nested {feed:"id"} or flat "id" (old format)
  const rawIds = post.platform_post_ids || {}
  const SUPPORTED = ["facebook", "instagram", "twitter"]

  const normalise = (val) => {
    if (!val) return {}
    if (typeof val === "string") return { feed: val }   // old flat format
    if (typeof val === "object") return val              // new nested format
    return {}
  }

  // Build list of {plat, ctype, pid} buttons to show
  const buttons = []
  for (const plat of SUPPORTED) {
    if (!rawIds[plat]) continue
    const cfg     = PLAT[plat] || { label: plat, color: "#888", bg: "#f9f9f9" }
    const platIds = normalise(rawIds[plat])   // always { contentType: id }

    for (const [ctype, pid] of Object.entries(platIds)) {
      if (!pid || typeof pid !== "string") continue

      // Instagram stories: API has no delete endpoint — they auto-expire
      if (plat === "instagram" && ctype === "story") {
        buttons.push({ plat, ctype, pid, cfg, noDelete: true,
          label: `IG Story (auto-expires 24h)`,
          tooltip: "Instagram\'s API does not support deleting Stories. They disappear automatically 24 hours after posting — this is an Instagram platform limitation, not a permissions issue." })
        continue
      }

      // All others (including Facebook story) are deletable
      const ctypeLabel = { feed: "Post", story: "Story", carousel: "Carousel" }[ctype] || ctype
      const label = ctype === "feed"
        ? `Delete from ${cfg.label}`
        : `Delete ${cfg.label} ${ctypeLabel}`
      buttons.push({ plat, ctype, pid, cfg, label })
    }
  }

  if (!buttons.length) return (
    <p className="text-[11px] text-gray-400 italic py-1">
      No platform IDs stored — post was published before ID tracking was added.
    </p>
  )

  const handle = async (plat, ctype, pid, label) => {
    if (!window.confirm(`${label}?\nThis cannot be undone on the platform.`)) return
    const key = `${plat}_${ctype}`
    setBusy(b => ({ ...b, [key]: true }))
    setErrors(e => ({ ...e, [key]: null }))
    try {
      const r = await deleteFromPlatform(post._id, plat, ctype)
      if (r.data?.deleted) {
        onDeleted(d => ({ ...d, [key]: true }))
      } else {
        setErrors(e => ({ ...e, [key]: r.data?.error || r.data?.note || "Failed" }))
      }
    } catch (e) {
      const msg = e.response?.data?.detail || e.message || "Request failed"
      setErrors(er => ({ ...er, [key]: msg }))
    } finally {
      setBusy(b => ({ ...b, [key]: false }))
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        {buttons.map(({ plat, ctype, pid, cfg, label, noDelete, tooltip }) => {
          const key   = `${plat}_${ctype}`
          const isDel = deletedPlatforms[key] || post.deleted_platforms?.[key]
          const err   = errors[key]

          if (noDelete) return (
            <div key={key} className="flex flex-col gap-0.5">
              <span
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-gray-200 text-gray-400 bg-gray-50 cursor-help"
                title={tooltip}>
                <Clock size={10} /> {label}
                <span className="text-[9px] ml-0.5 underline decoration-dotted">why?</span>
              </span>
            </div>
          )

          return (
            <button key={key}
              onClick={() => !isDel && handle(plat, ctype, pid, label)}
              disabled={busy[key] || isDel}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition"
              style={{
                borderColor: isDel ? "#e5e7eb" : cfg.color,
                color:       isDel ? "#9ca3af" : cfg.color,
                background:  isDel ? "#f9fafb" : cfg.bg,
                cursor:      isDel ? "not-allowed" : "pointer",
              }}>
              {busy[key]
                ? <RefreshCw size={10} className="animate-spin" />
                : isDel ? <CheckCircle size={10} /> : <Trash2 size={10} />}
              {isDel ? label.replace("Delete", "Deleted") : label}
            </button>
          )
        })}
      </div>

      {/* Inline error messages */}
      {Object.entries(errors).filter(([, v]) => v).map(([key, msg]) => (
        <div key={key} className="flex items-start gap-1.5 text-[11px] text-red-500 bg-red-50 px-2.5 py-1.5 rounded-lg border border-red-100">
          <AlertCircle size={11} className="mt-0.5 shrink-0" />
          <span>{msg}</span>
        </div>
      ))}
    </div>
  )
}

/* ─── Single post card ────────────────────────────────────────────────────── */
function PostCard({ post, highlight, onEdit, onRemove }) {
  const [open,        setOpen]        = useState(highlight)
  const [showInsights,setShowInsights]= useState(false)
  const [deletedPlatforms, setDeletedPlatforms] = useState({})  // persists across panel open/close
  const cardRef = useRef(null)
  const img = resolveImageUrl(post.image_url)

  useEffect(() => {
    if (highlight && cardRef.current) {
      setTimeout(() => cardRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200)
    }
  }, [highlight])

  // Collect unique platforms that were successfully published
  const publishedPlats = [...new Set(
    Object.entries(post.publish_results || {})
      .filter(([, r]) => r?.success)
      .map(([k]) => k.split('_')[0])
  )]

  return (
    <div ref={cardRef} id={`post-${post._id}`}
      className={`bg-white rounded-2xl border transition-all overflow-hidden ${
        highlight
          ? 'ring-2 border-[#004e41]'
          : 'border-gray-200 hover:border-gray-300 hover:shadow-md'
      }`}
      style={highlight ? { '--tw-ring-color': TEAL } : {}}>

      {/* ── Main row ── */}
      <div className="flex gap-3 p-4">
        {/* Thumbnail */}
        <div className="shrink-0 w-[72px] h-[88px] rounded-xl overflow-hidden bg-gray-100">
          {img
            ? <img src={img} alt="" className="w-full h-full object-cover" />
            : <div className="w-full h-full"
                style={{ background: `linear-gradient(135deg,${DARK},${TEAL})` }} />}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-black text-gray-900 line-clamp-2 leading-snug">
            {post.headline || post.title || 'Untitled'}
          </p>
          <p className="text-[10px] text-gray-400 mt-0.5">
            {post.source_name} · {fmt(post.published_at)}
          </p>

          {/* Platform pills */}
          <div className="flex flex-wrap gap-1 mt-1.5">
            {publishedPlats.map(p => {
              const cfg = PLAT[p] || { label: p, color: '#888', bg: '#f0f0f0', icon: '🌐' }
              const isDel = post.platforms?.[p]?.deleted_from_platform
              return (
                <span key={p}
                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold border ${isDel ? 'opacity-40' : ''}`}
                  style={{ borderColor: `${cfg.color}40`, color: cfg.color, background: cfg.bg }}>
                  {cfg.icon} {cfg.label}{isDel ? ' ✕' : ''}
                </span>
              )
            })}
          </div>

          {/* Score + source link */}
          <div className="flex items-center gap-2 mt-1.5">
            {post.confidence_score != null && (
              <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full"
                style={{ background: `${GOLD}22`, color: '#92740e' }}>
                Score {post.confidence_score}
              </span>
            )}
            {post.source_url && (
              <a href={post.source_url} target="_blank" rel="noopener noreferrer"
                className="text-[10px] text-gray-400 hover:text-gray-600 flex items-center gap-0.5 transition">
                <ExternalLink size={9} /> Source
              </a>
            )}
          </div>
        </div>

        {/* Action column */}
        <div className="flex flex-col gap-1.5 shrink-0">
          <button onClick={() => onEdit(post)}
            className="flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-gray-200 text-gray-600 hover:bg-gray-50 transition">
            <Eye size={11} /> View
          </button>
          <button onClick={() => setShowInsights(s => !s)}
            className="flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition"
            style={{
              borderColor: TEAL, color: TEAL,
              background: showInsights ? `${TEAL}12` : 'white'
            }}>
            <BarChart2 size={11} /> Stats
          </button>
          <button onClick={() => onRemove(post._id)}
            className="flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-red-100 text-red-400 hover:bg-red-50 transition">
            <Trash2 size={11} /> Remove
          </button>
        </div>
      </div>

      {/* ── Expandable controls ── */}
      <button onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-2 border-t border-gray-50 text-[11px] font-semibold text-gray-400 hover:text-gray-600 hover:bg-gray-50 transition">
        <span>{open ? 'Hide platform controls' : 'Platform controls'}</span>
        {open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-3">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">
              Delete from platform
            </p>
            <PlatformDeleteStrip post={post} deletedPlatforms={deletedPlatforms} onDeleted={setDeletedPlatforms} />
          </div>
          {post.caption && (
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">Caption</p>
              <p className="text-[12px] text-gray-600 leading-relaxed line-clamp-3">{post.caption}</p>
            </div>
          )}
        </div>
      )}

      {/* ── Insights ── */}
      {showInsights && (
        <div className="px-4 pb-4">
          <InsightsPanel
            postId={post._id}
            cached={post.cached_insights}
            cachedAt={post.insights_fetched_at}
          />
        </div>
      )}
    </div>
  )
}

/* ─── Auto batch card ─────────────────────────────────────────────────────── */
function BatchCard({ batch, highlightId, onEdit, onRemove }) {
  const hasHighlight = batch.posts.some(p => p._id === highlightId)
  const [open, setOpen] = useState(hasHighlight)

  const allPlats = [...new Set(
    batch.posts.flatMap(p =>
      Object.entries(p.publish_results || {})
        .filter(([,r]) => r?.success).map(([k]) => k.split('_')[0])
    )
  )]

  return (
    <div className="rounded-2xl border border-gray-200 overflow-hidden bg-white">
      <button onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-5 py-4 hover:bg-gray-50 transition text-left">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: `${TEAL}15` }}>
            <Zap size={16} color={TEAL} />
          </div>
          <div>
            <p className="text-[13px] font-black text-gray-900">
              Batch{' '}
              <span className="font-mono text-gray-400 text-[11px]">{batch.run_id}</span>
            </p>
            <p className="text-[11px] text-gray-400">
              {batch.post_count} post{batch.post_count !== 1 ? 's' : ''} · {ago(batch.published_at)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex gap-1">
            {allPlats.map(p => (
              <span key={p} title={(PLAT[p]||{}).label || p}
                className="text-base">{(PLAT[p]||{}).icon || p}</span>
            ))}
          </div>
          {open ? <ChevronUp size={15} className="text-gray-400" />
                : <ChevronDown size={15} className="text-gray-400" />}
        </div>
      </button>

      {open && (
        <div className="border-t border-gray-100 p-4 space-y-3">
          {batch.posts.map(post => (
            <PostCard key={post._id} post={post}
              highlight={post._id === highlightId}
              onEdit={onEdit} onRemove={onRemove} />
          ))}
        </div>
      )}
    </div>
  )
}

/* ─── Empty state ─────────────────────────────────────────────────────────── */
function Empty({ icon: Icon, label }) {
  return (
    <div className="bg-white rounded-2xl border-2 border-dashed border-gray-200 p-16 text-center">
      <Icon size={40} className="mx-auto mb-3 text-gray-200" />
      <p className="text-[14px] font-bold text-gray-400">{label}</p>
    </div>
  )
}

/* ─── Main page ───────────────────────────────────────────────────────────── */
export default function PublishedPosts() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const highlightId = searchParams.get('highlight') || ''

  const [data,      setData]      = useState(null)
  const [loading,   setLoading]   = useState(true)
  const [tab,       setTab]       = useState('auto')
  const [editPost,  setEditPost]  = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await getPublishedPosts(150)
      setData(r.data)
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  // Auto-refresh every 60s
  useEffect(() => {
    const iv = setInterval(load, 60000)
    return () => clearInterval(iv)
  }, [load])

  // If we arrive with a highlight, switch to the right tab
  useEffect(() => {
    if (!highlightId || !data) return
    const inAuto = data.auto_batches.some(b => b.posts.some(p => p._id === highlightId))
    setTab(inAuto ? 'auto' : 'manual')
  }, [highlightId, data])

  const handleRemove = async (id) => {
    if (!window.confirm(
      'Remove this post from the dashboard?\n\nThis does NOT delete it from social platforms — use the platform controls inside the card for that.'
    )) return
    try {
      await deletePublishedPost(id)
      await load()
    } catch (e) { alert(e.response?.data?.detail || e.message) }
  }

  const batches      = data?.auto_batches || []
  const manual       = data?.manual       || []
  const totalAuto    = batches.reduce((s, b) => s + b.post_count, 0)
  const totalManual  = manual.length
  const totalAll     = data?.total || 0

  return (
    <div className="flex-1 flex flex-col overflow-hidden" style={{ background: '#f4f6f5' }}>

      {/* ── Header ── */}
      <div className="relative overflow-hidden px-6 py-5 shrink-0"
        style={{ background: `linear-gradient(135deg, ${DARK} 0%, ${TEAL} 55%, #005a4a 100%)` }}>
        <div className="absolute inset-0 opacity-[0.04]"
          style={{ backgroundImage: 'repeating-linear-gradient(0deg,#fff 0,#fff 1px,transparent 1px,transparent 32px),repeating-linear-gradient(90deg,#fff 0,#fff 1px,transparent 1px,transparent 32px)' }} />

        <div className="relative flex items-center justify-between mb-4">
          <div>
            <h1 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
              <Globe size={18} color={GOLD} /> Published Posts
            </h1>
            <p className="text-[12px] mt-0.5" style={{ color: 'rgba(255,255,255,0.5)' }}>
              Monitor, manage and delete posts across all platforms
            </p>
          </div>
          <div className="flex items-center gap-2">
            {highlightId && (
              <button onClick={() => navigate('/posts?filter=posted')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-semibold text-white/70 hover:text-white border border-white/15 hover:border-white/30 transition"
                style={{ background: 'rgba(255,255,255,0.07)' }}>
                <ArrowLeft size={12} /> Back to Posts
              </button>
            )}
            <button onClick={load}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-semibold text-white/60 hover:text-white border border-white/10 hover:border-white/25 transition"
              style={{ background: 'rgba(255,255,255,0.07)' }}>
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>
        </div>

        {/* Stats strip */}
        {data && (
          <div className="relative flex items-center gap-6">
            {[
              { label: 'Total Published', v: totalAll },
              { label: 'Auto Pipeline',   v: totalAuto },
              { label: 'Manual',          v: totalManual },
              { label: 'Batches',         v: batches.length },
            ].map(({ label, v }) => (
              <div key={label} className="text-center">
                <p className="text-2xl font-black text-white tabular-nums leading-none">{v}</p>
                <p className="text-[9px] uppercase tracking-widest mt-0.5"
                  style={{ color: 'rgba(255,255,255,0.4)' }}>{label}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Tabs ── */}
      <div className="flex gap-1.5 px-6 py-3 bg-white border-b border-gray-200 shrink-0">
        {[
          { id: 'auto',   icon: Zap,    label: 'Auto Pipeline', count: totalAuto },
          { id: 'manual', icon: Layers, label: 'Manual Posts',  count: totalManual },
        ].map(({ id, icon: Icon, label, count }) => (
          <button key={id} onClick={() => setTab(id)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-[13px] font-semibold transition"
            style={tab === id
              ? { background: TEAL, color: 'white' }
              : { color: '#4b5563' }}>
            <Icon size={14} />
            {label}
            <span className={`text-[11px] px-1.5 py-0.5 rounded-full font-bold ${
              tab === id ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'
            }`}>{count}</span>
          </button>
        ))}
      </div>

      {/* ── Content ── */}
      <div className="flex-1 overflow-auto p-6">
        {loading ? (
          <div className="space-y-4">
            {[1,2,3].map(i => (
              <div key={i} className="h-28 bg-white rounded-2xl border border-gray-200 animate-pulse" />
            ))}
          </div>
        ) : tab === 'auto' ? (
          batches.length === 0
            ? <Empty icon={Zap} label="No auto pipeline posts published yet" />
            : (
              <div className="space-y-4">
                {batches.map(b => (
                  <BatchCard key={b.run_id} batch={b}
                    highlightId={highlightId}
                    onEdit={setEditPost}
                    onRemove={handleRemove} />
                ))}
              </div>
            )
        ) : (
          manual.length === 0
            ? <Empty icon={Layers} label="No manually published posts yet" />
            : (
              <div className="space-y-3">
                {manual.map(p => (
                  <PostCard key={p._id} post={p}
                    highlight={p._id === highlightId}
                    onEdit={setEditPost}
                    onRemove={handleRemove} />
                ))}
              </div>
            )
        )}
      </div>

      {editPost && (
        <PostEditModal
          post={editPost}
          onClose={() => setEditPost(null)}
          onSave={() => { setEditPost(null); load() }}
        />
      )}
    </div>
  )
}
