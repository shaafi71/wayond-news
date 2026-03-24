import React, { useState, useEffect } from 'react';
import {
  X, Save, CheckCircle, XCircle, RefreshCw, ExternalLink,
  Edit3, Image as ImageIcon, Type, Hash, Sparkles, Layers,
  BookOpen, Layout, ChevronLeft, ChevronRight, Zap,
  AlertCircle, Check, Star, Clock, Send, Calendar,
} from 'lucide-react';
import {
  updateDashboardPost, regenerateImage, regenerateCaption,
  regenerateHashtags, resolveImageUrl, getTemplates, rerenderWithTemplate, rerenderHeadline,
  uploadPostImageFile, usePostImageUrl, getDashboardPost,
  getPostPlatforms, updatePostPlatform, approvePlatform,
  generateStory, generateCarousel, generateAllFormats, generatePlatforms,
  publishPostNow, schedulePost, unschedulePost, scheduleSinglePlatform, publishSinglePlatform,
} from '../lib/api';

const TEAL = '#004e41';
const GOLD = '#d1ae4a';

const PLATFORMS = {
  instagram: { label: 'Instagram', icon: '📷', maxChars: 2200, maxHashtags: 20, hasHashtags: true,  border: 'border-pink-300',  bg: 'bg-pink-50',   pill: 'bg-gradient-to-r from-purple-500 to-pink-500 text-white' },
  facebook:  { label: 'Facebook',  icon: '🔵', maxChars: 600,  maxHashtags: 8,  hasHashtags: true,  border: 'border-blue-300',  bg: 'bg-blue-50',   pill: 'bg-blue-600 text-white' },
  twitter:   { label: 'X / Twitter',icon: '𝕏', maxChars: 280,  maxHashtags: 3,  hasHashtags: true,  border: 'border-gray-300',  bg: 'bg-gray-50',   pill: 'bg-gray-900 text-white' },
  whatsapp:  { label: 'WhatsApp',  icon: '💬', maxChars: 300,  maxHashtags: 0,  hasHashtags: false, border: 'border-green-300', bg: 'bg-green-50',  pill: 'bg-green-600 text-white' },
  threads:   { label: 'Threads',   icon: '🧵', maxChars: 500,  maxHashtags: 5,  hasHashtags: true,  border: 'border-gray-300',  bg: 'bg-gray-50',   pill: 'bg-gray-800 text-white' },
  linkedin:  { label: 'LinkedIn',  icon: '💼', maxChars: 3000, maxHashtags: 5,  hasHashtags: true,  border: 'border-blue-400',  bg: 'bg-blue-50',   pill: 'bg-blue-700 text-white' },
};

function charColor(len, max) {
  const pct = len / max;
  if (pct > 0.95) return 'text-red-500';
  if (pct > 0.80) return 'text-amber-500';
  return 'text-gray-400';
}

function Spinner({ size = 14 }) {
  return <RefreshCw size={size} className="animate-spin" />;
}

function FormatBadge({ done, label }) {
  return done
    ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700"><Check size={10}/>{label}</span>
    : <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-400">{label}</span>;
}

export default function PostEditModal({ post: initialPost, onClose, onSave }) {
  const postId = initialPost._id;

  // Tabs
  const [activeTab, setActiveTab]           = useState('content');
  const [activePlatform, setActivePlatform] = useState('instagram');

  // Feed content
  const [caption, setCaption]   = useState(initialPost.caption || '');
  const [hashtags, setHashtags] = useState(initialPost.hashtags?.join(' ') || '');
  const [status, setStatus]     = useState(initialPost.status || 'draft');

  // Platform content
  const [platformData, setPlatformData]     = useState({});
  const [platformsLoaded, setPlatformsLoaded] = useState(false);

  // Format state
  const [fmtGenerated, setFmtGenerated] = useState(
    initialPost.formats_generated || { feed: true, story: false, carousel: false }
  );
  const [storyUrl, setStoryUrl]         = useState(initialPost.story_image_url || null);
  const [slides, setSlides]             = useState(initialPost.carousel_slides || []);
  const [activeSlide, setActiveSlide]   = useState(0);
  const [recommendAll, setRecommendAll] = useState(false);
  const [storyImgError, setStoryImgError] = useState(false);
  const [carouselImgErrors, setCarouselImgErrors] = useState({});
  const [generatingPlatforms, setGeneratingPlatforms] = useState(false);
  const [storyStatus, setStoryStatus] = useState(initialPost.story_status || 'draft');
  const [carouselStatus, setCarouselStatus] = useState(initialPost.carousel_status || 'draft');
  const [carouselMode, setCarouselMode] = useState('ai');        // 'ai' | 'manual'
  const [carouselNumSlides, setCarouselNumSlides] = useState(5); // used when mode='manual'

  // Image panel (feed)
  const [currentImageUrl, setCurrentImageUrl] = useState(initialPost.image_url);
  const [showImageGen, setShowImageGen]       = useState(false);
  const [showImageInput, setShowImageInput]   = useState(false);
  const [imageInputMode, setImageInputMode]   = useState('file');
  const [uploadFile, setUploadFile]           = useState(null);
  const [uploadUrl, setUploadUrl]             = useState('');
  const [customPrompt, setCustomPrompt]       = useState(initialPost.ai_prompt || '');
  const [imageStyle, setImageStyle]           = useState('luxury');

  // Templates
  const [templates, setTemplates]               = useState([]);
  const [selectedTemplate, setSelectedTemplate] = useState(initialPost.template_id || '');

  // Headline editor
  const [showHeadlineEditor, setShowHeadlineEditor] = useState(false);
  const [customHeadline, setCustomHeadline]         = useState(initialPost.headline || initialPost.title || '');
  const [headlineBgFile, setHeadlineBgFile]         = useState(null);
  const headlineBgRef = React.useRef(null);

  // Loading
  const [saving, setSaving]           = useState(false);
  const [regenerating, setRegenerating] = useState('');
  const [uploading, setUploading]     = useState(false);
  const [generatingFmt, setGeneratingFmt] = useState('');

  // Publishing
  const [showPublishPanel, setShowPublishPanel] = useState(false);
  const [showSchedulePanel, setShowSchedulePanel] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [publishResult, setPublishResult] = useState(null); // [{label, ok, msg}]

  // Per-item publish selections — Instagram has Feed/Story/Carousel sub-options
  const [publishItems, setPublishItems] = useState({
    whatsapp:  { enabled: false },
    facebook:  { feed: { enabled: false }, story: { enabled: false } },
    twitter:   { enabled: false },
    linkedin:  { enabled: false },
    instagram: { feed: { enabled: false }, story: { enabled: false }, carousel: { enabled: false } },
  });

  // Per-platform schedule items: each has { enabled, date, time }
  // Instagram has sub-items: feed, story, carousel
  const _blankSlot = () => ({ enabled: false, date: '', time: '' });
  const [scheduleItems, setScheduleItems] = useState({
    whatsapp:  _blankSlot(),
    facebook:  { feed: _blankSlot(), story: _blankSlot() },
    twitter:   _blankSlot(),
    instagram: { feed: _blankSlot(), story: _blankSlot(), carousel: _blankSlot() },
    linkedin:  _blankSlot(),
  });
  const [scheduleResult, setScheduleResult] = useState(null); // { platform, ok, msg }[]

  // ── Approve Schedule Popup ─────────────────────────────────────────────────
  const [showApprovePopup, setShowApprovePopup] = useState(false);
  const [approveDateTime, setApproveDateTime] = useState({ date: '', time: '' });
  const [approvePlatforms, setApprovePlatforms] = useState({
    facebook: true, instagram: true, twitter: true, linkedin: true, whatsapp: false,
  });

  // Load on mount
  useEffect(() => {
    getTemplates().then(r => setTemplates(r.data)).catch(() => {});
    getPostPlatforms(postId)
      .then(r => {
        const d = r.data;
        setPlatformData(d.platforms || {});
        setFmtGenerated(d.formats_generated || { feed: true, story: false, carousel: false });
        setStoryUrl(d.story_image_url || null);
        setSlides(d.carousel_slides || []);
        setRecommendAll(!!d.recommend_generate_all);
        setStoryStatus(d.story_status || 'draft');
        setCarouselStatus(d.carousel_status || 'draft');
      })
      .catch(() => {})
      .finally(() => setPlatformsLoaded(true));
  }, [postId]);

  // ── Feed handlers ──────────────────────────────────────────────────────────
  const handleSave = async () => {
    setSaving(true);
    try {
      const arr = hashtags.split(/[\s,]+/).map(t => t.replace('#','').trim()).filter(Boolean);
      await updateDashboardPost(postId, { caption, hashtags: arr, status });
      onSave();
    } catch { alert('Failed to save'); }
    setSaving(false);
  };

  const handleApprove = () => {
    // Compute default scheduled time:
    // auto-generated posts: created_at + 3h, manual posts: now + 1h
    const createdAt = initialPost.created_at ? new Date(initialPost.created_at) : new Date();
    // Auto posts have scheduled_at set by pipeline; manual posts don't
    const isAuto = !initialPost.manually_created && !!initialPost.scheduled_at;

    let dateStr = '', timeStr = '';
    if (isAuto) {
      const defaultDt = new Date(createdAt.getTime() + 3 * 60 * 60 * 1000);
      const pad = n => String(n).padStart(2, '0');
      dateStr = `${defaultDt.getFullYear()}-${pad(defaultDt.getMonth()+1)}-${pad(defaultDt.getDate())}`;
      timeStr = `${pad(defaultDt.getHours())}:${pad(defaultDt.getMinutes())}`;
    }

    setApproveDateTime({ date: dateStr, time: timeStr });
    setShowApprovePopup(true);
  };

  const handleApproveConfirm = async () => {
    try {
      const scheduledAt = new Date(`${approveDateTime.date}T${approveDateTime.time}:00`).toISOString();
      const platforms = Object.entries(approvePlatforms)
        .filter(([, v]) => v).map(([k]) => k);
      await updateDashboardPost(postId, {
        status: 'approved',
        manually_approved: true,   // signals auto_schedule_posts to schedule this one
        approved_at: new Date().toISOString(),
        scheduled_at: scheduledAt,
        scheduled_platforms: platforms,
      });
      setShowApprovePopup(false);
      onSave();
    } catch { alert('Failed to approve'); }
  };
  const handleReject = async () => {
    if (!confirm('Reject this post?')) return;
    try { await updateDashboardPost(postId, { status: 'rejected' }); onSave(); } catch {}
  };

  const handleRegenCaption = async () => {
    setRegenerating('caption');
    try { const r = await regenerateCaption(postId, {}); if (r.data.caption) setCaption(r.data.caption); }
    catch { alert('Failed'); }
    setRegenerating('');
  };
  const handleRegenHashtags = async () => {
    setRegenerating('hashtags');
    try { const r = await regenerateHashtags(postId); if (r.data.hashtags) setHashtags(r.data.hashtags.join(' ')); }
    catch { alert('Failed'); }
    setRegenerating('');
  };
  const handleRegenImage = async () => {
    if (!customPrompt.trim()) { alert('Enter a prompt'); return; }
    setRegenerating('image');
    try {
      const r = await regenerateImage(postId, { custom_prompt: customPrompt, style: imageStyle, platform: 'instagram_square' });
      if (r.data.image_url) setCurrentImageUrl(r.data.image_url);
    } catch { alert('Image generation failed'); }
    setRegenerating('');
  };
  const refreshImages = async () => {
    try { const f = await getDashboardPost(postId); if (f.data?.image_url) setCurrentImageUrl(f.data.image_url); } catch {}
  };
  const handleUploadFile = async () => {
    if (!uploadFile) { alert('Choose a file first'); return; }
    setUploading(true);
    try { await uploadPostImageFile(postId, uploadFile, {}); await refreshImages(); setUploadFile(null); }
    catch (e) { alert(e?.response?.data?.detail || 'Upload failed'); }
    setUploading(false);
  };
  const handleUseUrl = async () => {
    if (!uploadUrl.trim()) { alert('Paste a URL'); return; }
    setUploading(true);
    try { await usePostImageUrl(postId, uploadUrl.trim(), {}); await refreshImages(); }
    catch (e) { alert(e?.response?.data?.detail || 'Failed'); }
    setUploading(false);
  };

  const handleRerenderHeadline = async () => {
    if (!customHeadline.trim()) { alert('Enter a headline'); return; }
    setRegenerating('headline');
    try {
      const r = await rerenderHeadline(postId, customHeadline.trim(), headlineBgFile || null);
      if (r.data.image_url) {
        setCurrentImageUrl(r.data.image_url);
        setShowHeadlineEditor(false);
      }
    } catch (e) { alert(e?.response?.data?.detail || 'Re-render failed'); }
    setRegenerating('');
  };

  // ── Platform handlers ──────────────────────────────────────────────────────
  const updatePlatformField = (pl, field, val) =>
    setPlatformData(prev => ({ ...prev, [pl]: { ...prev[pl], [field]: val } }));

  const handlePlatformSave = async (pl) => {
    const pd = platformData[pl] || {};
    try { await updatePostPlatform(postId, pl, { caption: pd.caption, hashtags: pd.hashtags }); }
    catch { alert(`Failed to save ${pl}`); }
  };
  const handlePlatformApprove = async (pl) => {
    try {
      await approvePlatform(postId, pl);
      setPlatformData(prev => ({ ...prev, [pl]: { ...prev[pl], status: 'approved' } }));
      setStatus('approved');
    } catch { alert(`Failed to approve ${pl}`); }
  };

  // ── Format generation handlers ─────────────────────────────────────────────
  const handleGenerateStory = async () => {
    setGeneratingFmt('story');
    try {
      const r = await generateStory(postId);
      setStoryUrl(r.data.story_image_url);
      setStoryImgError(false);
      setFmtGenerated(p => ({ ...p, story: true }));
    } catch (e) { alert(e?.response?.data?.detail || 'Story generation failed'); }
    setGeneratingFmt('');
  };
  const handleGenerateCarousel = async () => {
    setGeneratingFmt('carousel');
    try {
      const numSlides = carouselMode === 'manual' ? carouselNumSlides : null;
      const r = await generateCarousel(postId, numSlides);
      setSlides(r.data.carousel_slides || []);
      setFmtGenerated(p => ({ ...p, carousel: true }));
    } catch (e) { alert(e?.response?.data?.detail || 'Carousel generation failed'); }
    setGeneratingFmt('');
  };
  const handleGenerateAll = async () => {
    setGeneratingFmt('all');
    try {
      const r = await generateAllFormats(postId);
      if (r.data.story_image_url) setStoryUrl(r.data.story_image_url);
      if (r.data.carousel_slides?.length) setSlides(r.data.carousel_slides);
      setFmtGenerated(p => ({ ...p, story: true, carousel: true }));
    } catch (e) { alert(e?.response?.data?.detail || 'Generate all failed'); }
    setGeneratingFmt('');
  };

  const isGenerating = !!generatingFmt;
  const feedImageUrl = resolveImageUrl(currentImageUrl);

  // ── Publishing handlers ──────────────────────────────────────────────────
  // ── Publish Now handlers ─────────────────────────────────────────────────
  const togglePublishItem = (pl) =>
    setPublishItems(prev => ({ ...prev, [pl]: { ...prev[pl], enabled: !prev[pl].enabled } }));
  const togglePublishIgFormat = (fmt) =>
    setPublishItems(prev => ({
      ...prev,
      instagram: { ...prev.instagram, [fmt]: { ...prev.instagram[fmt], enabled: !prev.instagram[fmt].enabled } },
    }));
  const togglePublishFbFormat = (fmt) =>
    setPublishItems(prev => ({
      ...prev,
      facebook: { ...prev.facebook, [fmt]: { ...prev.facebook[fmt], enabled: !prev.facebook[fmt].enabled } },
    }));

  // Count total enabled publish items
  const publishCount = ['whatsapp','twitter','linkedin'].filter(p => publishItems[p].enabled).length
    + ['feed','story'].filter(f => publishItems.facebook[f].enabled).length
    + ['feed','story','carousel'].filter(f => publishItems.instagram[f].enabled).length;

  const handlePublishNow = async () => {
    if (publishCount === 0) { alert('Select at least one platform or format'); return; }
    if (!confirm(`Post now to ${publishCount} item${publishCount > 1 ? 's' : ''}?`)) return;
    setPublishing(true);
    setPublishResult(null);
    const results = [];
    try {
      // Flat platforms (whatsapp, twitter, linkedin)
      for (const pl of ['whatsapp', 'twitter', 'linkedin']) {
        if (!publishItems[pl].enabled) continue;
        try {
          const resp = await publishSinglePlatform(postId, pl, 'feed');
          const ok = resp?.data?.success === true && resp?.data?.result?.success === true;
          if (!ok) throw new Error(resp?.data?.result?.error || resp?.data?.error || 'Publish failed');
          results.push({ label: pl, ok: true });
        } catch (e) {
          results.push({ label: pl, ok: false, msg: e?.response?.data?.detail || 'Failed' });
        }
      }
      // Facebook — Feed and Story independently
      for (const fmt of ['feed', 'story']) {
        if (!publishItems.facebook[fmt].enabled) continue;
        if (fmt === 'story' && !fmtGenerated.story) {
          results.push({ label: 'Facebook story', ok: false, msg: 'Story image not generated' });
          continue;
        }
        try {
          const resp = await publishSinglePlatform(postId, 'facebook', fmt);
          const ok = resp?.data?.success === true && resp?.data?.result?.success === true;
          if (!ok) throw new Error(resp?.data?.result?.error || resp?.data?.error || 'Publish failed');
          results.push({ label: `Facebook ${fmt}`, ok: true });
        } catch (e) {
          results.push({ label: `Facebook ${fmt}`, ok: false, msg: e?.response?.data?.detail || 'Failed' });
        }
      }
      // Instagram sub-formats
      for (const fmt of ['feed', 'story', 'carousel']) {
        if (!publishItems.instagram[fmt].enabled) continue;

        // optional skip rules
        if (fmt === 'story' && !fmtGenerated.story) {
          results.push({ label: `Instagram ${fmt}`, ok: false, msg: 'Story not generated' });
          continue;
        }
        if (fmt === 'carousel' && !fmtGenerated.carousel) {
          results.push({ label: `Instagram ${fmt}`, ok: false, msg: 'Carousel not generated' });
          continue;
        }

        try {
          const resp = await publishSinglePlatform(postId, 'instagram', fmt);

          const ok =
            resp?.data?.success === true &&
            resp?.data?.result?.success === true;

          if (!ok) {
            const err =
              resp?.data?.result?.error ||
              resp?.data?.error ||
              'Publish failed';
            throw new Error(err);
          }

          results.push({ label: `Instagram ${fmt}`, ok: true });
        } catch (e) {
          results.push({
            label: `Instagram ${fmt}`,
            ok: false,
            msg: e?.response?.data?.detail || e?.message || 'Failed',
          });
        }
      }
      setPublishResult(results);
      const allOk = results.every(r => r.ok);
      if (allOk) {
        setStatus('posted');
        setShowPublishPanel(false);
        alert('✅ Published successfully!');
        onSave();
      } else {
        alert('⚠️ Some items failed. Check results below.');
      }
    } catch (e) {
      alert(e?.response?.data?.detail || 'Publishing failed');
    }
    setPublishing(false);
  };
  const toggleSchedulePlatform = (pl) =>
    setScheduleItems(prev => ({ ...prev, [pl]: { ...prev[pl], enabled: !prev[pl].enabled } }));
  const toggleScheduleIgFormat = (fmt) =>
    setScheduleItems(prev => ({
      ...prev,
      instagram: { ...prev.instagram, [fmt]: { ...prev.instagram[fmt], enabled: !prev.instagram[fmt].enabled } },
    }));
  const toggleScheduleFbFormat = (fmt) =>
    setScheduleItems(prev => ({
      ...prev,
      facebook: { ...prev.facebook, [fmt]: { ...prev.facebook[fmt], enabled: !prev.facebook[fmt].enabled } },
    }));
  const setSlot = (platform, field, val) =>
    setScheduleItems(prev => ({ ...prev, [platform]: { ...prev[platform], [field]: val } }));
  const setIgSlot = (fmt, field, val) =>
    setScheduleItems(prev => ({
      ...prev,
      instagram: { ...prev.instagram, [fmt]: { ...prev.instagram[fmt], [field]: val } },
    }));
  const setFbSlot = (fmt, field, val) =>
    setScheduleItems(prev => ({
      ...prev,
      facebook: { ...prev.facebook, [fmt]: { ...prev.facebook[fmt], [field]: val } },
    }));


  const handleSchedule = async () => {
    const now = new Date();
    // Build list of items to schedule
    const items = []; // { platform, contentType, scheduledAt }

    const validateSlot = (slot, label) => {
      if (!slot.enabled) return null;
      if (!slot.date || !slot.time) { alert(`Set a date and time for ${label}`); return false; }
      const dt = new Date(`${slot.date}T${slot.time}:00`);
      if (dt <= now) { alert(`${label} schedule time must be in the future`); return false; }
      return dt.toISOString();
    };

    for (const p of ['whatsapp', 'twitter', 'linkedin']) {
      const slot = scheduleItems[p];
      const iso = validateSlot(slot, p);
      if (iso === false) return;
      if (iso) items.push({ platform: p, contentType: 'feed', scheduledAt: iso });
    }
    // Facebook Feed and Story
    for (const fmt of ['feed', 'story']) {
      const slot = scheduleItems.facebook[fmt];
      const label = `Facebook ${fmt}`;
      if (fmt === 'story' && !fmtGenerated.story) continue;
      const iso = validateSlot(slot, label);
      if (iso === false) return;
      if (iso) items.push({ platform: 'facebook', contentType: fmt, scheduledAt: iso });
    }

    // Instagram sub-formats
    for (const fmt of ['feed', 'story', 'carousel']) {
      const slot = scheduleItems.instagram[fmt];
      const label = `Instagram ${fmt}`;
      if (fmt === 'story' && !fmtGenerated.story) continue; // skip if not generated
      if (fmt === 'carousel' && !fmtGenerated.carousel) continue;
      const iso = validateSlot(slot, label);
      if (iso === false) return;
      if (iso) items.push({ platform: 'instagram', contentType: fmt, scheduledAt: iso });
    }

    if (!items.length) { alert('Enable at least one platform to schedule'); return; }

    setScheduling(true);
    const results = [];
    try {
      for (const item of items) {
        try {
          await scheduleSinglePlatform(postId, item.platform, item.contentType, item.scheduledAt);
          results.push({ label: `${item.platform} ${item.contentType}`, ok: true });
        } catch (e) {
          results.push({ label: `${item.platform} ${item.contentType}`, ok: false, msg: e?.response?.data?.detail || 'Failed' });
        }
      }
      setScheduleResult(results);
      const allOk = results.every(r => r.ok);
      if (allOk) {
        setStatus('scheduled');
        alert(`✅ Scheduled ${results.length} item${results.length > 1 ? 's' : ''} successfully`);
        setShowSchedulePanel(false);
        onSave();
      } else {
        alert('⚠️ Some items failed to schedule. Check results below.');
      }
    } catch (e) {
      alert(e?.response?.data?.detail || 'Scheduling failed');
    }
    setScheduling(false);
  };

  const handleUnschedule = async () => {
    if (!confirm('Cancel this scheduled post?')) return;
    try {
      await unschedulePost(postId);
      setStatus('approved');
      alert('Schedule cancelled');
      onSave();
    } catch (e) {
      alert(e?.response?.data?.detail || 'Failed to unschedule');
    }
  };

  // ── Story / Carousel status handlers ────────────────────────────────────
  const handleStorySave = async () => {
    setSaving(true);
    try {
      await updateDashboardPost(postId, { story_status: storyStatus });
    } catch { alert('Failed to save story'); }
    setSaving(false);
  };
  const handleStoryApprove = async () => {
    try {
      await updateDashboardPost(postId, { story_status: 'approved' });
      setStoryStatus('approved');
      setStatus('approved');
    } catch { alert('Failed to approve story'); }
  };
  const handleCarouselSave = async () => {
    setSaving(true);
    try {
      await updateDashboardPost(postId, { carousel_status: carouselStatus });
    } catch { alert('Failed to save carousel'); }
    setSaving(false);
  };
  const handleCarouselApprove = async () => {
    try {
      await updateDashboardPost(postId, { carousel_status: 'approved' });
      setCarouselStatus('approved');
      setStatus('approved');
    } catch { alert('Failed to approve carousel'); }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // LEFT PANEL — switches based on active tab
  // ─────────────────────────────────────────────────────────────────────────
  const LeftPanel = () => {
    if (activeTab === 'story') return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2"><Layout size={14}/> Story Preview</h3>
          <FormatBadge done={fmtGenerated.story} label="9:16"/>
        </div>
        {/* 9:16 frame */}
        <div className="mx-auto" style={{ maxWidth: 260 }}>
          <div className="rounded-2xl overflow-hidden border-2 border-gray-200 shadow-lg relative" style={{ aspectRatio: '9/16' }}>
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2"
              style={{ background: `linear-gradient(155deg,${TEAL},${GOLD})` }}>
              <Layout size={30} className="text-white/50"/>
              <span className="text-white/60 text-xs">{storyUrl ? (storyImgError ? 'Preview unavailable' : 'Loading…') : 'Not generated'}</span>
            </div>
            {storyUrl && !storyImgError && (
              <img src={resolveImageUrl(storyUrl)} alt="Story"
                className="absolute inset-0 w-full h-full object-cover"
                onError={() => setStoryImgError(true)}/>
            )}
          </div>
        </div>
        <button onClick={handleGenerateStory} disabled={isGenerating}
          className="w-full py-2.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 transition disabled:opacity-50"
          style={{ background: fmtGenerated.story ? '#059669' : TEAL }}>
          {generatingFmt === 'story' ? <><Spinner/> Generating…</> : fmtGenerated.story ? <><Check size={14}/> Regenerate Story</> : <><Zap size={14}/> Generate Story</>}
        </button>
      </div>
    );

    if (activeTab === 'carousel') {
      const slide = slides[activeSlide];
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2"><Layers size={14}/> Slides</h3>
            <FormatBadge done={fmtGenerated.carousel} label="3 slides"/>
          </div>
          {/* Main slide */}
          <div className="rounded-xl overflow-hidden border-2 border-gray-200 shadow-md relative" style={{ aspectRatio: '4/5' }}>
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2"
              style={{ background: `linear-gradient(155deg,${TEAL},${GOLD})` }}>
              <Layers size={28} className="text-white/50"/>
              <span className="text-white/60 text-xs">{slides.length ? (carouselImgErrors[activeSlide] ? 'Preview unavailable' : `Slide ${activeSlide+1}`) : 'Not generated'}</span>
            </div>
            {slide?.final_image_url && !carouselImgErrors[activeSlide] && (
              <img src={resolveImageUrl(slide.final_image_url)} alt={`Slide ${activeSlide+1}`}
                className="absolute inset-0 w-full h-full object-cover"
                onError={() => setCarouselImgErrors(p => ({ ...p, [activeSlide]: true }))}/>
            )}
          </div>
          {/* Thumbnail strip */}
          <div className="flex gap-1.5">
            {[0,1,2].map(i => {
              const s = slides[i];
              return (
                <button key={i} onClick={() => setActiveSlide(i)}
                  className={`flex-1 rounded-lg overflow-hidden border-2 transition ${i === activeSlide ? 'border-[#004e41]' : 'border-gray-200'}`}
                  style={{ aspectRatio: '4/5' }}>
                  {s?.final_image_url
                    ? <img src={resolveImageUrl(s.final_image_url)} className="w-full h-full object-cover" alt="" onError={e => { e.target.style.display='none'; }}/>
                    : <div className="w-full h-full flex items-center justify-center bg-gray-100">
                        <span className="text-gray-400 text-xs">{i+1}</span>
                      </div>
                  }
                </button>
              );
            })}
          </div>
          {/* Slide label */}
          {slide && (
            <div className="bg-gray-50 rounded-lg p-2.5 border border-gray-100">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{slide.angle_label}</p>
              <p className="text-xs font-bold text-gray-800 mt-0.5">{slide.headline}</p>
            </div>
          )}
          {/* Carousel slide count mode */}
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 space-y-2">
            <p className="text-xs font-semibold text-gray-600">Slide count</p>
            <div className="flex gap-2">
              <button onClick={() => setCarouselMode('ai')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition ${carouselMode === 'ai' ? 'text-white border-transparent shadow' : 'bg-white border-gray-200 text-gray-500'}`}
                style={carouselMode === 'ai' ? { background: TEAL } : {}}>
                ✨ AI decides
              </button>
              <button onClick={() => setCarouselMode('manual')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition ${carouselMode === 'manual' ? 'text-white border-transparent shadow' : 'bg-white border-gray-200 text-gray-500'}`}
                style={carouselMode === 'manual' ? { background: TEAL } : {}}>
                Manual
              </button>
            </div>
            {carouselMode === 'ai' && (
              <p className="text-xs text-gray-400">AI will choose 3–8 slides based on article richness.</p>
            )}
            {carouselMode === 'manual' && (
              <div className="flex items-center gap-3">
                <label className="text-xs text-gray-500 shrink-0">Number of slides:</label>
                <input
                  type="number" min={2} max={10} value={carouselNumSlides}
                  onChange={e => setCarouselNumSlides(Math.max(2, Math.min(10, parseInt(e.target.value) || 3)))}
                  className="w-16 border border-gray-300 rounded-lg px-2 py-1 text-sm text-center focus:ring-2 focus:ring-blue-300"
                />
                <span className="text-xs text-gray-400">(2–10)</span>
              </div>
            )}
          </div>
          <button onClick={handleGenerateCarousel} disabled={isGenerating}
            className="w-full py-2.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 transition disabled:opacity-50"
            style={{ background: fmtGenerated.carousel ? '#059669' : TEAL }}>
            {generatingFmt === 'carousel'
              ? <><Spinner/> Generating slides…</>
              : fmtGenerated.carousel
                ? <><Check size={14}/> Regenerate Carousel</>
                : <><Layers size={14}/> Generate Carousel</>}
          </button>
        </div>
      );
    }

    // Feed (default for both 'content' and 'platforms' tabs)
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2"><ImageIcon size={14}/> Post Image</h3>
          <button onClick={() => setShowImageGen(!showImageGen)}
            className="text-sm font-medium flex items-center gap-1" style={{ color: TEAL }}>
            <Sparkles size={13}/>{showImageGen ? 'Hide' : 'Regenerate'}
          </button>
        </div>
        <div className="rounded-xl overflow-hidden border-2 border-gray-200 shadow-sm relative" style={{ aspectRatio: '4/5' }}>
          <div className="absolute inset-0 flex items-center justify-center"
            style={{ background: `linear-gradient(135deg,${TEAL},${GOLD})` }}>
            <span className="text-white text-sm">{feedImageUrl ? 'Loading…' : 'No image yet'}</span>
          </div>
          {feedImageUrl && (
            <img src={feedImageUrl} alt={initialPost.title}
              className="absolute inset-0 w-full h-full object-cover"
              onError={e => { e.target.style.display='none'; }}/>
          )}
        </div>

        {/* AI regen panel */}
        {showImageGen && (
          <div className="bg-gray-50 rounded-xl p-3 border border-gray-200 space-y-2">
            <textarea value={customPrompt} onChange={e => setCustomPrompt(e.target.value)}
              placeholder="Describe the image…" rows={3}
              className="w-full border border-gray-300 rounded-lg p-2.5 text-sm resize-none focus:ring-2 focus:ring-[#004e41]/30"/>
            <div className="flex gap-2">
              <select value={imageStyle} onChange={e => setImageStyle(e.target.value)}
                className="flex-1 border border-gray-300 rounded-lg p-2 text-sm">
                {['luxury','modern','minimal','editorial'].map(s =>
                  <option key={s} value={s}>{s[0].toUpperCase()+s.slice(1)}</option>
                )}
              </select>
              <button onClick={handleRegenImage} disabled={!!regenerating}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
                style={{ background: TEAL }}>
                {regenerating === 'image' ? <><Spinner size={12}/> Generating…</> : <><Sparkles size={12}/> Generate</>}
              </button>
            </div>
          </div>
        )}

        {/* Upload / URL */}
        <div className="bg-gray-50 rounded-xl p-3 border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-semibold text-gray-700">Replace Background</span>
            <button onClick={() => setShowImageInput(!showImageInput)}
              className="text-sm font-medium" style={{ color: TEAL }}>
              {showImageInput ? 'Hide' : 'Upload / URL'}
            </button>
          </div>
          {showImageInput && (
            <div className="space-y-2">
              <div className="flex gap-1.5">
                {['file','url'].map(m => (
                  <button key={m} onClick={() => setImageInputMode(m)}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium border transition
                      ${imageInputMode===m ? 'bg-white border-[#004e41] text-[#004e41]' : 'bg-gray-100 border-gray-200 text-gray-600'}`}>
                    {m === 'file' ? 'Upload File' : 'Use URL'}
                  </button>
                ))}
              </div>
              {imageInputMode === 'file'
                ? <>
                    <input type="file" accept="image/*" onChange={e => setUploadFile(e.target.files?.[0]||null)} className="block w-full text-sm"/>
                    <button onClick={handleUploadFile} disabled={uploading}
                      className="w-full py-2 rounded-lg text-sm font-semibold text-white flex items-center justify-center gap-1.5 disabled:opacity-50"
                      style={{ background: TEAL }}>
                      {uploading ? <><Spinner size={12}/> Uploading…</> : <><ImageIcon size={12}/> Upload & Regenerate</>}
                    </button>
                  </>
                : <>
                    <input value={uploadUrl} onChange={e => setUploadUrl(e.target.value)}
                      placeholder="https://…" className="w-full border border-gray-300 rounded-lg p-2 text-sm"/>
                    <button onClick={handleUseUrl} disabled={uploading}
                      className="w-full py-2 rounded-lg text-sm font-semibold text-white flex items-center justify-center gap-1.5 disabled:opacity-50"
                      style={{ background: TEAL }}>
                      {uploading ? <><Spinner size={12}/> Processing…</> : <><ExternalLink size={12}/> Download & Use</>}
                    </button>
                  </>
              }
            </div>
          )}
        </div>

        {/* Template */}
        {templates.length > 0 && (
          <div className="bg-purple-50 rounded-xl p-3 border border-purple-200">
            <p className="text-sm font-semibold text-purple-800 mb-1.5 flex items-center gap-1">
              <Type size={13}/> Template <span className="font-normal text-purple-600">— {initialPost.template_id || 'auto'}</span>
            </p>
            <div className="flex gap-1.5">
              <select value={selectedTemplate} onChange={e => setSelectedTemplate(e.target.value)}
                className="flex-1 border border-purple-300 rounded-lg p-2 text-sm bg-white">
                <option value="">Auto-select</option>
                {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <button
                onClick={async () => {
                  if (!selectedTemplate) { alert('Select a template'); return; }
                  setRegenerating('template');
                  try {
                    const r = await rerenderWithTemplate(postId, selectedTemplate, null);
                    if (r.data.image_url) setCurrentImageUrl(r.data.image_url);
                  } catch { alert('Re-render failed'); }
                  setRegenerating('');
                }}
                disabled={!!regenerating}
                className="px-3 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm font-semibold flex items-center gap-1.5 disabled:opacity-50 transition">
                {regenerating === 'template' ? <Spinner size={11}/> : <Sparkles size={11}/>} Apply
              </button>
            </div>
          </div>
        )}

        {/* Headline Editor */}
        <div className="bg-amber-50 rounded-xl p-3 border border-amber-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-semibold text-amber-800 flex items-center gap-1.5">
              <Type size={13}/> Edit Headline
            </span>
            <button onClick={() => setShowHeadlineEditor(!showHeadlineEditor)}
              className="text-sm font-medium" style={{ color: TEAL }}>
              {showHeadlineEditor ? 'Hide' : 'Edit'}
            </button>
          </div>
          {!showHeadlineEditor && (
            <p className="text-xs text-amber-700 leading-relaxed line-clamp-2">{customHeadline || 'No headline set'}</p>
          )}
          {showHeadlineEditor && (
            <div className="space-y-2">
              <div className="relative">
                <textarea
                  value={customHeadline}
                  onChange={e => setCustomHeadline(e.target.value.slice(0, 100))}
                  rows={3}
                  maxLength={100}
                  placeholder="Enter your headline text…"
                  className={`w-full border rounded-lg p-2.5 text-sm resize-none focus:ring-2 focus:ring-amber-400/40 bg-white pr-16 ${customHeadline.length >= 90 ? 'border-red-400' : 'border-amber-300'}`}
                />
                <span className={`absolute bottom-2 right-2.5 text-xs font-mono pointer-events-none ${customHeadline.length >= 90 ? 'text-red-500 font-bold' : customHeadline.length >= 75 ? 'text-amber-500' : 'text-gray-400'}`}>
                  {customHeadline.length}/100
                </span>
              </div>
              {customHeadline.length >= 90 && (
                <p className="text-xs text-red-500 flex items-center gap-1">
                  <AlertCircle size={11}/> Approaching limit — text may wrap on the image
                </p>
              )}
              <button
                onClick={handleRerenderHeadline}
                disabled={!!regenerating || !customHeadline.trim()}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-50 transition"
                style={{ background: TEAL }}>
                {regenerating === 'headline'
                  ? <><Spinner size={13}/> Applying…</>
                  : <><Sparkles size={13}/> Apply to Image</>}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  // ─────────────────────────────────────────────────────────────────────────
  // RIGHT PANEL
  // ─────────────────────────────────────────────────────────────────────────
  const RightPanel = () => {
    // Platforms tab
    if (activeTab === 'platforms') {
      if (!platformsLoaded) return (
        <div className="flex items-center justify-center h-48 gap-2 text-gray-400 text-sm">
          <Spinner/> Loading platform content…
        </div>
      );
      if (!Object.keys(platformData).length) return (
        <div className="flex flex-col items-center justify-center gap-4 text-center p-6 h-64">
          <AlertCircle size={36} className="text-amber-400"/>
          <div>
            <p className="font-semibold text-gray-700 text-sm">No platform content yet</p>
            <p className="text-xs text-gray-500 mt-1">Posts created manually don't have per-platform captions. Generate them now.</p>
          </div>
          <button
            onClick={async () => {
              setGeneratingPlatforms(true);
              try {
                const r = await generatePlatforms(postId);
                setPlatformData(r.data.platforms || {});
              } catch (e) { alert(e?.response?.data?.detail || 'Generation failed'); }
              setGeneratingPlatforms(false);
            }}
            disabled={generatingPlatforms}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white transition disabled:opacity-50 shadow"
            style={{ background: TEAL }}>
            {generatingPlatforms ? <><Spinner/> Generating…</> : <><Sparkles size={14}/> Generate Platform Content</>}
          </button>
        </div>
      );
      const pd   = platformData[activePlatform] || {};
      const spec = PLATFORMS[activePlatform];
      const cap  = pd.caption || '';
      const tags = pd.hashtags || [];
      const isApproved = pd.status === 'approved';
      return (
        <div className="space-y-4">
          {/* Platform sub-tabs */}
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(PLATFORMS).map(([key, sp]) => {
              const isActive = activePlatform === key;
              const approved = platformData[key]?.status === 'approved';
              return (
                <button key={key} onClick={() => setActivePlatform(key)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all
                    ${isActive ? `${sp.pill} border-transparent shadow-md` : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300'}`}>
                  {sp.icon} {sp.label}
                  {approved && <Check size={10} className={isActive ? 'text-white/80' : 'text-emerald-500'}/>}
                </button>
              );
            })}
          </div>

          {/* Caption */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-gray-700 flex items-center gap-1"><Edit3 size={12}/> Caption</label>
              <span className={`text-xs font-mono ${charColor(cap.length, spec.maxChars)}`}>{cap.length}/{spec.maxChars}</span>
            </div>
            <textarea
              value={cap}
              onChange={e => updatePlatformField(activePlatform, 'caption', e.target.value)}
              rows={activePlatform === 'instagram' ? 8 : 5}
              maxLength={spec.maxChars + 50}
              className={`w-full px-3 py-2.5 border rounded-xl text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#004e41]/30 transition ${spec.border}`}
              placeholder={`Write your ${spec.label} caption…`}
            />
            {cap.length > spec.maxChars * 0.95 && (
              <p className="text-xs text-red-500 mt-1 flex items-center gap-1"><AlertCircle size={11}/> Approaching limit</p>
            )}
          </div>

          {/* Hashtags */}
          {spec.hasHashtags && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-gray-700 flex items-center gap-1"><Hash size={12}/> Hashtags</label>
                <span className={`text-xs font-mono ${tags.length > spec.maxHashtags ? 'text-red-500' : 'text-gray-400'}`}>
                  {tags.length}/{spec.maxHashtags}
                </span>
              </div>
              <textarea
                value={tags.join(' ')}
                onChange={e => {
                  const arr = e.target.value.split(/[\s,]+/).map(t => t.replace('#','').trim()).filter(Boolean);
                  updatePlatformField(activePlatform, 'hashtags', arr);
                }}
                rows={2}
                className={`w-full px-3 py-2 border rounded-xl text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#004e41]/30 transition ${spec.border}`}
                placeholder="DubaiRealEstate PropertyInvestment…"
              />
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-2">
                  {tags.slice(0,8).map(t => <span key={t} className={`px-2 py-0.5 rounded-full text-xs ${spec.bg} text-gray-700`}>#{t}</span>)}
                  {tags.length > 8 && <span className="text-xs text-gray-400">+{tags.length-8} more</span>}
                </div>
              )}
            </div>
          )}
          {!spec.hasHashtags && (
            <div className={`${spec.bg} rounded-xl p-3 border ${spec.border}`}>
              <p className="text-xs text-gray-600">💬 WhatsApp broadcasts don't use hashtags — keep it warm and direct.</p>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center gap-2 pt-1">
            <span className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium
              ${isApproved ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
              {isApproved ? <CheckCircle size={11}/> : <Clock size={11}/>}
              {isApproved ? 'Approved' : 'Draft'}
            </span>
            <button onClick={() => handlePlatformSave(activePlatform)}
              className="px-3 py-1 rounded-lg text-xs font-semibold text-white flex items-center gap-1 transition"
              style={{ background: TEAL }}>
              <Save size={11}/> Save
            </button>
            {!isApproved && (
              <button onClick={() => handlePlatformApprove(activePlatform)}
                className="px-3 py-1 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1 transition">
                <CheckCircle size={11}/> Approve
              </button>
            )}
          </div>
        </div>
      );
    }

    // Story tab right
    if (activeTab === 'story') return (
      <div className="space-y-4">
        <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
          <h3 className="text-sm font-semibold text-gray-800 mb-1 flex items-center gap-2"><Layout size={14}/> Instagram & WhatsApp Story</h3>
          <p className="text-xs text-gray-500 leading-relaxed">
            9:16 vertical format (1080×1920). Full-screen immersive layout optimised for Stories on both Instagram and WhatsApp.
          </p>
        </div>
        {storyUrl
          ? <p className="text-xs text-emerald-600 flex items-center gap-1.5">
              <Check size={12}/> Story generated.{' '}
              <a href={resolveImageUrl(storyUrl)} target="_blank" rel="noreferrer" className="underline">View full size</a>
            </p>
          : <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-700 flex items-start gap-2">
              <AlertCircle size={13} className="mt-0.5 shrink-0"/>
              Story not yet generated. Click Generate Story on the left.
            </div>
        }
        {platformData.whatsapp?.caption && (
          <div className="bg-green-50 rounded-xl p-3 border border-green-200">
            <p className="text-xs font-semibold text-green-800 mb-1">WhatsApp caption preview</p>
            <p className="text-xs text-green-700 leading-relaxed">{platformData.whatsapp.caption}</p>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 text-xs text-gray-500">
          <div className="bg-gray-50 rounded-lg p-3 border border-gray-100"><span className="font-bold text-gray-700 block">1080 × 1920</span>Canvas size</div>
          <div className="bg-gray-50 rounded-lg p-3 border border-gray-100"><span className="font-bold text-gray-700 block">9 : 16</span>Aspect ratio</div>
        </div>

        {/* Story actions */}
        {fmtGenerated.story && (
          <div className="flex items-center gap-2 pt-1 border-t border-gray-100">
            <span className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-sm font-medium
              ${storyStatus === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
              {storyStatus === 'approved' ? <CheckCircle size={12}/> : <Clock size={12}/>}
              {storyStatus === 'approved' ? 'Approved' : 'Draft'}
            </span>
            <button onClick={handleStorySave} disabled={saving}
              className="px-3 py-1.5 rounded-lg text-sm font-semibold text-white flex items-center gap-1.5 transition"
              style={{ background: TEAL }}>
              <Save size={12}/> Save
            </button>
            {storyStatus !== 'approved' && (
              <button onClick={handleStoryApprove}
                className="px-3 py-1.5 rounded-lg text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5 transition">
                <CheckCircle size={12}/> Approve
              </button>
            )}
          </div>
        )}
      </div>
    );

    // Carousel tab right
    if (activeTab === 'carousel') {
      const slide = slides[activeSlide];
      return (
        <div className="space-y-4">
          <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
            <h3 className="text-sm font-semibold text-gray-800 mb-1 flex items-center gap-2"><Layers size={14}/> Instagram Carousel</h3>
            <p className="text-xs text-gray-500 leading-relaxed">3 slides at 4:5. Three content angles: Hook → Context → Opportunity.</p>
          </div>
          {slides.length > 0 ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <button onClick={() => setActiveSlide(i => Math.max(0,i-1))} disabled={activeSlide===0}
                  className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-30 hover:bg-gray-50 transition">
                  <ChevronLeft size={13}/>
                </button>
                <span className="flex-1 text-xs font-medium text-center text-gray-600">
                  Slide {activeSlide+1} / {slides.length} — <span className="capitalize">{slide?.angle_label}</span>
                </span>
                <button onClick={() => setActiveSlide(i => Math.min(slides.length-1,i+1))} disabled={activeSlide===slides.length-1}
                  className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-30 hover:bg-gray-50 transition">
                  <ChevronRight size={13}/>
                </button>
              </div>
              {slide && (
                <div className="bg-white rounded-xl p-3 border border-gray-200 space-y-1.5">
                  <p className="text-xs font-bold text-gray-800 uppercase tracking-wide">{slide.headline}</p>
                  <p className="text-xs text-gray-600 leading-relaxed">{slide.slide_caption}</p>
                  {slide.final_image_url && (
                    <a href={resolveImageUrl(slide.final_image_url)} target="_blank" rel="noreferrer"
                      className="text-xs flex items-center gap-1 hover:underline pt-1" style={{ color: TEAL }}>
                      <ExternalLink size={11}/> View slide {activeSlide+1}
                    </a>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-700 flex items-start gap-2">
              <AlertCircle size={13} className="mt-0.5 shrink-0"/>
              Carousel not generated. Click Generate Carousel on the left.
            </div>
          )}
          <div className="grid grid-cols-2 gap-3 text-xs text-gray-500">
            <div className="bg-gray-50 rounded-lg p-3 border border-gray-100"><span className="font-bold text-gray-700 block">1080 × 1350</span>Per slide</div>
            <div className="bg-gray-50 rounded-lg p-3 border border-gray-100"><span className="font-bold text-gray-700 block">3 slides</span>Per carousel</div>
          </div>
          {platformData.instagram?.caption && (
            <div className="rounded-xl p-3 border border-pink-200 bg-pink-50">
              <p className="text-xs font-semibold text-pink-800 mb-1">Instagram caption (used for the carousel post)</p>
              <p className="text-xs text-pink-700 leading-relaxed line-clamp-4">{platformData.instagram.caption}</p>
            </div>
          )}

          {/* Carousel actions */}
          {fmtGenerated.carousel && (
            <div className="flex items-center gap-2 pt-1 border-t border-gray-100">
              <span className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-sm font-medium
                ${carouselStatus === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                {carouselStatus === 'approved' ? <CheckCircle size={12}/> : <Clock size={12}/>}
                {carouselStatus === 'approved' ? 'Approved' : 'Draft'}
              </span>
              <button onClick={handleCarouselSave} disabled={saving}
                className="px-3 py-1.5 rounded-lg text-sm font-semibold text-white flex items-center gap-1.5 transition"
                style={{ background: TEAL }}>
                <Save size={12}/> Save
              </button>
              {carouselStatus !== 'approved' && (
                <button onClick={handleCarouselApprove}
                  className="px-3 py-1.5 rounded-lg text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1.5 transition">
                  <CheckCircle size={12}/> Approve
                </button>
              )}
            </div>
          )}
        </div>
      );
    }

    // Content tab (default)
    return (
      <div className="space-y-4">
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-sm font-semibold text-gray-900 flex items-center gap-2"><Edit3 size={14}/> Caption</label>
            <button onClick={handleRegenCaption} disabled={!!regenerating}
              className="text-sm flex items-center gap-1 font-medium disabled:opacity-40" style={{ color: TEAL }}>
              <RefreshCw size={12} className={regenerating==='caption' ? 'animate-spin' : ''}/> Regenerate
            </button>
          </div>
          <textarea value={caption} onChange={e => setCaption(e.target.value)} rows={7}
            className="w-full px-4 py-3 border border-gray-300 rounded-xl text-sm resize-none focus:ring-2 focus:ring-[#004e41]/30"
            placeholder="Write your caption…"/>
          <p className="text-xs text-gray-400 mt-1">{caption.length} characters</p>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-sm font-semibold text-gray-900 flex items-center gap-2"><Hash size={14}/> Hashtags</label>
            <button onClick={handleRegenHashtags} disabled={!!regenerating}
              className="text-sm flex items-center gap-1 font-medium disabled:opacity-40" style={{ color: TEAL }}>
              <RefreshCw size={12} className={regenerating==='hashtags' ? 'animate-spin' : ''}/> Regenerate
            </button>
          </div>
          <textarea value={hashtags} onChange={e => setHashtags(e.target.value)} rows={3}
            className="w-full px-4 py-3 border border-gray-300 rounded-xl text-sm resize-none focus:ring-2 focus:ring-[#004e41]/30"
            placeholder="DubaiRealEstate LuxuryProperty…"/>
          <p className="text-xs text-gray-400 mt-1">{hashtags.split(/[\s,]+/).filter(Boolean).length} hashtags</p>
        </div>

        <div>
          <label className="block text-sm font-semibold text-gray-900 mb-2">Status</label>
          <select value={status} onChange={e => setStatus(e.target.value)}
            className="w-full border border-gray-300 rounded-xl p-2.5 text-sm focus:ring-2 focus:ring-[#004e41]/30">
            {['draft','approved','rejected','scheduled','posted'].map(s =>
              <option key={s} value={s}>{s[0].toUpperCase()+s.slice(1)}</option>
            )}
          </select>
        </div>

        <div className="bg-blue-50 rounded-xl p-4 border border-blue-100">
          <h3 className="text-sm font-semibold text-blue-900 mb-2 flex items-center gap-2"><ExternalLink size={13}/> Source</h3>
          <div className="text-sm text-blue-800 space-y-1">
            <p><strong>Source:</strong> {initialPost.source_name || 'N/A'}</p>
            <p><strong>Confidence:</strong> {initialPost.confidence_score != null ? `${initialPost.confidence_score}/100` : 'N/A'}</p>
            <p><strong>Relevance:</strong>  {initialPost.relevance_score  != null ? `${initialPost.relevance_score}/100`  : 'N/A'}</p>
          </div>
          {initialPost.source_url && (
            <a href={initialPost.source_url} target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline font-medium mt-2">
              <ExternalLink size={13}/> Read Article
            </a>
          )}
        </div>
      </div>
    );
  };

  // ─────────────────────────────────────────────────────────────────────────
  // TABS CONFIG
  // ─────────────────────────────────────────────────────────────────────────
  const TABS = [
    { id: 'content',   label: 'Content',   icon: <Edit3 size={13}/> },
    { id: 'platforms', label: 'Platforms', icon: <BookOpen size={13}/>, badge: platformsLoaded ? Object.keys(platformData).length : null },
    { id: 'story',     label: 'Story',     icon: <Layout size={13}/>,  badge: fmtGenerated.story  ? '✓' : null },
    { id: 'carousel',  label: 'Carousel',  icon: <Layers size={13}/>,  badge: fmtGenerated.carousel ? '✓' : null },
  ];

  const allDone = fmtGenerated.story && fmtGenerated.carousel;

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <>
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl w-full max-w-6xl shadow-2xl flex flex-col overflow-hidden" style={{ maxHeight: '92vh' }}>

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0" style={{ background: TEAL }}>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-white">Edit Post</h2>
            <p className="text-xs text-white/50 mt-0.5 truncate">{initialPost.headline || initialPost.title}</p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {/* Auto / Manual origin badge */}
            {initialPost.manually_created ? (
              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-400/20 text-blue-200">
                ✏️ Manual
              </span>
            ) : initialPost.pipeline_run_id ? (
              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-400/20 text-amber-200">
                🤖 Auto
              </span>
            ) : null}
            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold
              ${initialPost.status==='approved' ? 'bg-emerald-400/20 text-emerald-200' :
                initialPost.status==='rejected' ? 'bg-red-400/20 text-red-200' :
                'bg-white/10 text-white/60'}`}>
              {status}
            </span>
            <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-xl transition text-white">
              <X size={18}/>
            </button>
          </div>
        </div>

        {/* Primary Tabs */}
        <div className="flex border-b border-gray-100 bg-gray-50/50 shrink-0 overflow-x-auto">
          {TABS.map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-5 py-3 text-sm font-semibold border-b-2 whitespace-nowrap transition-all
                ${activeTab===tab.id ? 'border-[#004e41] text-[#004e41] bg-white' : 'border-transparent text-gray-500 hover:text-gray-700 hover:bg-white/60'}`}>
              {tab.icon}{tab.label}
              {tab.badge && (
                <span className={`text-xs px-1.5 py-0.5 rounded-full font-bold
                  ${tab.badge==='✓' ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-600'}`}>
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <div className="w-1/2 shrink-0 p-5 border-r border-gray-100 bg-gray-50/30 overflow-y-auto">
            {LeftPanel()}
          </div>
          <div className="w-1/2 min-w-0 p-5 overflow-y-auto">
            {RightPanel()}
          </div>
        </div>

        {/* Format status bar — always visible */}
        <div className="px-5 py-2.5 border-t border-gray-100 bg-gradient-to-r from-[#004e41]/5 to-[#d1ae4a]/8 shrink-0">
          <div className="flex items-center gap-3 flex-wrap">
            {recommendAll && !allDone && (
              <span className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                <Star size={11} className="text-amber-500"/> High-confidence — generate all formats
              </span>
            )}
            <div className="flex items-center gap-2 ml-auto">
              <FormatBadge done label="Feed"/>
              <FormatBadge done={fmtGenerated.story} label="Story"/>
              <FormatBadge done={fmtGenerated.carousel} label="Carousel"/>
              {!allDone && (
                <button onClick={handleGenerateAll} disabled={isGenerating}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold text-white shadow-sm transition disabled:opacity-50"
                  style={{ background: `linear-gradient(135deg,${TEAL},${GOLD})` }}>
                  {generatingFmt==='all' ? <><Spinner size={11}/> Generating…</> : <><Zap size={11}/> Generate All</>}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {status === 'draft' && !initialPost.manually_created && (
                <>
                  <button onClick={handleApprove}
                    className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold transition">
                    <CheckCircle size={14}/> Approve
                  </button>
                  <button onClick={handleReject}
                    className="flex items-center gap-1.5 px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-xl text-sm font-semibold transition">
                    <XCircle size={14}/> Reject
                  </button>
                </>
              )}
              {status === 'scheduled' && (
                <button onClick={handleUnschedule}
                  className="flex items-center gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-sm font-semibold transition">
                  <XCircle size={14}/> Cancel Schedule
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              {/* Schedule Button */}
              {status !== 'posted' && status !== 'scheduled' && (
                <div className="relative">
                  <button onClick={() => { setShowSchedulePanel(!showSchedulePanel); setShowPublishPanel(false); }}
                    className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold transition shadow">
                    <Calendar size={14}/> Schedule
                  </button>
                  {showSchedulePanel && (
                    <div className="absolute bottom-12 right-0 w-[460px] bg-white rounded-2xl shadow-2xl border border-gray-200 p-4 z-50">
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="text-sm font-bold text-gray-900 flex items-center gap-1.5"><Calendar size={14} style={{ color: TEAL }}/> Schedule per Platform</h4>
                        <button onClick={() => setShowSchedulePanel(false)} className="p-1 hover:bg-gray-100 rounded-lg"><X size={14}/></button>
                      </div>
                      <p className="text-xs text-gray-400 mb-3">Enable each platform and set its own date &amp; time. Instagram Feed, Story, and Carousel can be scheduled independently.</p>
                      <div className="space-y-2">

                        {/* ── WhatsApp / Twitter / LinkedIn flat rows ── */}
                        {['whatsapp', 'twitter', 'linkedin'].map(pl => {
                          const sp = PLATFORMS[pl];
                          const slot = scheduleItems[pl];
                          return (
                            <div key={pl} className={`rounded-xl border px-3 py-2.5 transition ${slot.enabled ? sp.border + ' bg-white shadow-sm' : 'border-gray-100 bg-gray-50/60'}`}>
                              <div className="flex items-center gap-2">
                                <button onClick={() => toggleSchedulePlatform(pl)}
                                  className={`w-8 h-4 rounded-full transition-colors relative shrink-0 ${slot.enabled ? 'bg-blue-600' : 'bg-gray-200'}`}>
                                  <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-all ${slot.enabled ? 'left-4' : 'left-0.5'}`}/>
                                </button>
                                <span className="text-sm">{sp.icon}</span>
                                <span className="text-xs font-semibold text-gray-700 w-20 shrink-0">{sp.label}</span>
                                {slot.enabled && (
                                  <div className="flex gap-1.5 ml-auto">
                                    <input type="date" value={slot.date} onChange={e => setSlot(pl, 'date', e.target.value)}
                                      min={new Date().toISOString().split('T')[0]}
                                      className="border border-gray-200 rounded-lg px-2 py-1 text-xs focus:ring-1 focus:ring-blue-300 w-32"/>
                                    <input type="time" value={slot.time} onChange={e => setSlot(pl, 'time', e.target.value)}
                                      className="border border-gray-200 rounded-lg px-2 py-1 text-xs focus:ring-1 focus:ring-blue-300 w-24"/>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}

                        {/* ── Facebook — Feed / Story ── */}
                        <div className="rounded-xl border border-blue-200 bg-white shadow-sm overflow-hidden">
                          <div className="px-3 py-2 bg-gradient-to-r from-blue-50 to-indigo-50 flex items-center gap-2">
                            <span className="text-sm">👤</span>
                            <span className="text-xs font-bold text-gray-700">Facebook</span>
                            <span className="text-xs text-gray-400 ml-1">— schedule Feed &amp; Story independently</span>
                          </div>
                          <div className="divide-y divide-gray-50">
                            {[{ fmt: 'feed', label: 'Feed', always: true }, { fmt: 'story', label: 'Story', always: false }].map(({ fmt, label, always }) => {
                              const available = always || fmtGenerated.story;
                              const slot = scheduleItems.facebook[fmt];
                              return (
                                <div key={fmt} className={`px-3 py-2.5 ${!available ? 'opacity-40' : ''}`}>
                                  <div className="flex items-center gap-2">
                                    <button onClick={() => available && toggleScheduleFbFormat(fmt)}
                                      className={`w-8 h-4 rounded-full transition-colors relative shrink-0 ${slot.enabled && available ? 'bg-blue-600' : 'bg-gray-200'}`}
                                      disabled={!available}>
                                      <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-all ${slot.enabled && available ? 'left-4' : 'left-0.5'}`}/>
                                    </button>
                                    <span className="text-xs font-semibold text-gray-600 w-14 shrink-0">{label}</span>
                                    {!available && <span className="text-xs text-gray-400 italic">generate story first</span>}
                                    {available && slot.enabled && (
                                      <div className="flex gap-1.5 ml-auto">
                                        <input type="date" value={slot.date} onChange={e => setFbSlot(fmt, 'date', e.target.value)}
                                          min={new Date().toISOString().split('T')[0]}
                                          className="border border-gray-200 rounded-lg px-2 py-1 text-xs focus:ring-1 focus:ring-blue-300 w-32"/>
                                        <input type="time" value={slot.time} onChange={e => setFbSlot(fmt, 'time', e.target.value)}
                                          className="border border-gray-200 rounded-lg px-2 py-1 text-xs focus:ring-1 focus:ring-blue-300 w-24"/>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* ── Instagram — Feed / Story / Carousel ── */}
                        <div className="rounded-xl border border-pink-200 bg-white shadow-sm overflow-hidden">
                          <div className="px-3 py-2 bg-gradient-to-r from-purple-50 to-pink-50 flex items-center gap-2">
                            <span className="text-sm">📷</span>
                            <span className="text-xs font-bold text-gray-700">Instagram</span>
                            <span className="text-xs text-gray-400 ml-1">— schedule formats independently</span>
                          </div>
                          <div className="divide-y divide-gray-50">
                            {[{ fmt: 'feed', label: 'Feed', always: true }, { fmt: 'story', label: 'Story', always: false }, { fmt: 'carousel', label: 'Carousel', always: false }].map(({ fmt, label, always }) => {
                              const available = always || fmtGenerated[fmt];
                              const slot = scheduleItems.instagram[fmt];
                              return (
                                <div key={fmt} className={`px-3 py-2.5 ${!available ? 'opacity-40' : ''}`}>
                                  <div className="flex items-center gap-2">
                                    <button onClick={() => available && toggleScheduleIgFormat(fmt)}
                                      className={`w-8 h-4 rounded-full transition-colors relative shrink-0 ${slot.enabled && available ? 'bg-gradient-to-r from-purple-500 to-pink-500' : 'bg-gray-200'}`}
                                      disabled={!available}>
                                      <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-all ${slot.enabled && available ? 'left-4' : 'left-0.5'}`}/>
                                    </button>
                                    <span className="text-xs font-semibold text-gray-600 w-14 shrink-0">{label}</span>
                                    {!available && <span className="text-xs text-gray-400 italic">not generated</span>}
                                    {available && slot.enabled && (
                                      <div className="flex gap-1.5 ml-auto">
                                        <input type="date" value={slot.date} onChange={e => setIgSlot(fmt, 'date', e.target.value)}
                                          min={new Date().toISOString().split('T')[0]}
                                          className="border border-gray-200 rounded-lg px-2 py-1 text-xs focus:ring-1 focus:ring-pink-300 w-32"/>
                                        <input type="time" value={slot.time} onChange={e => setIgSlot(fmt, 'time', e.target.value)}
                                          className="border border-gray-200 rounded-lg px-2 py-1 text-xs focus:ring-1 focus:ring-pink-300 w-24"/>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Results */}
                        {scheduleResult && (
                          <div className="bg-gray-50 rounded-lg p-2.5 text-xs space-y-1">
                            {scheduleResult.map((r, i) => (
                              <div key={i} className="flex items-center gap-1.5">
                                {r.ok ? <Check size={11} className="text-emerald-500"/> : <XCircle size={11} className="text-red-500"/>}
                                <span className="capitalize font-medium">{r.label}:</span>
                                <span className={r.ok ? 'text-emerald-600' : 'text-red-500'}>{r.ok ? 'Scheduled' : r.msg}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        <button onClick={handleSchedule} disabled={scheduling}
                          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold text-white shadow transition disabled:opacity-50"
                          style={{ background: 'linear-gradient(135deg, #2563eb, #1d4ed8)' }}>
                          {scheduling ? <><Spinner size={13}/> Scheduling…</> : <><Calendar size={14}/> Schedule Selected</>}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {/* Post Now Button */}
              {status !== 'posted' && (
                <div className="relative">
                  <button onClick={() => { setShowPublishPanel(!showPublishPanel); setShowSchedulePanel(false); }}
                    className="flex items-center gap-1.5 px-4 py-2 text-white rounded-xl text-sm font-semibold transition shadow"
                    style={{ background: 'linear-gradient(135deg, #059669, #047857)' }}>
                    <Send size={14}/> Post Now
                  </button>
                  {showPublishPanel && (
                    <div className="absolute bottom-12 right-0 w-[460px] bg-white rounded-2xl shadow-2xl border border-gray-200 p-4 z-50">
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="text-sm font-bold text-gray-900 flex items-center gap-1.5"><Send size={14} style={{ color: TEAL }}/> Post Now</h4>
                        <button onClick={() => setShowPublishPanel(false)} className="p-1 hover:bg-gray-100 rounded-lg"><X size={14}/></button>
                      </div>
                      <p className="text-xs text-gray-400 mb-3">Select what to post immediately. Instagram Feed, Story, and Carousel can be posted independently.</p>
                      <div className="space-y-2">

                        {/* ── Flat platforms — WhatsApp / Twitter / LinkedIn ── */}
                        {['whatsapp', 'twitter', 'linkedin'].map(pl => {
                          const sp = PLATFORMS[pl];
                          const item = publishItems[pl];
                          return (
                            <div key={pl} className={`rounded-xl border px-3 py-2.5 transition ${item.enabled ? sp.border + ' bg-white shadow-sm' : 'border-gray-100 bg-gray-50/60'}`}>
                              <div className="flex items-center gap-2">
                                <button onClick={() => togglePublishItem(pl)}
                                  className={`w-8 h-4 rounded-full transition-colors relative shrink-0 ${item.enabled ? 'bg-emerald-600' : 'bg-gray-200'}`}>
                                  <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-all ${item.enabled ? 'left-4' : 'left-0.5'}`}/>
                                </button>
                                <span className="text-sm">{sp.icon}</span>
                                <span className="text-xs font-semibold text-gray-700">{sp.label}</span>
                              </div>
                            </div>
                          );
                        })}

                        {/* ── Facebook — Feed / Story ── */}
                        <div className="rounded-xl border border-blue-200 bg-white shadow-sm overflow-hidden">
                          <div className="px-3 py-2 bg-gradient-to-r from-blue-50 to-indigo-50 flex items-center gap-2">
                            <span className="text-sm">👤</span>
                            <span className="text-xs font-bold text-gray-700">Facebook</span>
                            <span className="text-xs text-gray-400 ml-1">— post Feed &amp; Story independently</span>
                          </div>
                          <div className="divide-y divide-gray-50">
                            {[{ fmt: 'feed', label: 'Feed', always: true }, { fmt: 'story', label: 'Story', always: false }].map(({ fmt, label, always }) => {
                              const available = always || fmtGenerated.story;
                              const item = publishItems.facebook[fmt];
                              return (
                                <div key={fmt} className={`px-3 py-2.5 flex items-center gap-2 ${!available ? 'opacity-40' : ''}`}>
                                  <button onClick={() => available && togglePublishFbFormat(fmt)}
                                    className={`w-8 h-4 rounded-full transition-colors relative shrink-0 ${item.enabled && available ? 'bg-emerald-600' : 'bg-gray-200'}`}
                                    disabled={!available}>
                                    <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-all ${item.enabled && available ? 'left-4' : 'left-0.5'}`}/>
                                  </button>
                                  <span className="text-xs font-semibold text-gray-600 w-14 shrink-0">{label}</span>
                                  {!available && <span className="text-xs text-gray-400 italic">generate story first</span>}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* ── Instagram — Feed / Story / Carousel ── */}
                        <div className="rounded-xl border border-pink-200 bg-white shadow-sm overflow-hidden">
                          <div className="px-3 py-2 bg-gradient-to-r from-purple-50 to-pink-50 flex items-center gap-2">
                            <span className="text-sm">📷</span>
                            <span className="text-xs font-bold text-gray-700">Instagram</span>
                            <span className="text-xs text-gray-400 ml-1">— post formats independently</span>
                          </div>
                          <div className="divide-y divide-gray-50">
                            {[{ fmt: 'feed', label: 'Feed', always: true }, { fmt: 'story', label: 'Story', always: false }, { fmt: 'carousel', label: 'Carousel', always: false }].map(({ fmt, label, always }) => {
                              const available = always || fmtGenerated[fmt];
                              const item = publishItems.instagram[fmt];
                              return (
                                <div key={fmt} className={`px-3 py-2.5 flex items-center gap-2 ${!available ? 'opacity-40' : ''}`}>
                                  <button onClick={() => available && togglePublishIgFormat(fmt)}
                                    className={`w-8 h-4 rounded-full transition-colors relative shrink-0 ${item.enabled && available ? 'bg-gradient-to-r from-purple-500 to-pink-500' : 'bg-gray-200'}`}
                                    disabled={!available}>
                                    <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-all ${item.enabled && available ? 'left-4' : 'left-0.5'}`}/>
                                  </button>
                                  <span className="text-xs font-semibold text-gray-600 w-14 shrink-0">{label}</span>
                                  {!available && <span className="text-xs text-gray-400 italic">not generated</span>}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Image warning */}
                        {!currentImageUrl && (publishItems.instagram.feed.enabled || publishItems.instagram.story.enabled || publishItems.instagram.carousel.enabled) && (
                          <p className="text-xs text-amber-600 bg-amber-50 rounded-lg p-2 flex items-center gap-1.5">
                            <AlertCircle size={12}/> Instagram requires an image. Generate one first.
                          </p>
                        )}

                        {/* Results */}
                        {publishResult && (
                          <div className="bg-gray-50 rounded-lg p-2.5 text-xs space-y-1">
                            {publishResult.map((r, i) => (
                              <div key={i} className="flex items-center gap-1.5">
                                {r.ok ? <Check size={11} className="text-emerald-500"/> : <XCircle size={11} className="text-red-500"/>}
                                <span className="capitalize font-medium">{r.label}:</span>
                                <span className={r.ok ? 'text-emerald-600' : 'text-red-500'}>{r.ok ? 'Published' : r.msg}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        <button onClick={handlePublishNow} disabled={publishing || publishCount === 0}
                          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold text-white shadow transition disabled:opacity-50"
                          style={{ background: 'linear-gradient(135deg, #059669, #047857)' }}>
                          {publishing ? <><Spinner size={13}/> Publishing…</> : <><Send size={14}/> Post Now{publishCount > 0 ? ` (${publishCount})` : ''}</>}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              <button onClick={onClose}
                className="px-5 py-2 bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 rounded-xl text-sm font-medium transition">
                Cancel
              </button>
              {activeTab === 'content' && (
                <button onClick={handleSave} disabled={saving}
                  className="flex items-center gap-2 px-5 py-2 text-white rounded-xl text-sm font-semibold shadow transition disabled:opacity-60"
                  style={{ background: TEAL }}>
                  {saving ? <><Spinner/> Saving…</> : <><Save size={14}/> Save Changes</>}
                </button>
              )}
              {activeTab === 'platforms' && platformsLoaded && (
                <button onClick={() => handlePlatformSave(activePlatform)}
                  className="flex items-center gap-2 px-5 py-2 text-white rounded-xl text-sm font-semibold shadow transition"
                  style={{ background: TEAL }}>
                  <Save size={14}/> Save {PLATFORMS[activePlatform]?.label}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>

    {/* ── Approve & Schedule Popup ─────────────────────────────────── */}
    {showApprovePopup && (
      <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.5)' }}>
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
          <h3 className="text-lg font-bold text-gray-900 mb-1">Schedule Post</h3>
          <p className="text-sm text-gray-500 mb-5">Choose when and where to publish this post.</p>

          {/* Date & Time */}
          <div className="mb-5">
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">
              Date & Time
            </label>
            <div className="flex gap-3">
              <input
                type="date"
                value={approveDateTime.date}
                onChange={e => setApproveDateTime(p => ({ ...p, date: e.target.value }))}
                className="flex-1 px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#004e41]/40"
              />
              <input
                type="time"
                value={approveDateTime.time}
                onChange={e => setApproveDateTime(p => ({ ...p, time: e.target.value }))}
                className="w-32 px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#004e41]/40"
              />
            </div>
          </div>

          {/* Platforms */}
          <div className="mb-6">
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">
              Platforms
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { key: 'facebook',  label: 'Facebook',   icon: '🔵' },
                { key: 'instagram', label: 'Instagram',  icon: '📷' },
                { key: 'twitter',   label: 'X / Twitter',icon: '𝕏'  },
                { key: 'linkedin',  label: 'LinkedIn',   icon: '💼' },
                { key: 'whatsapp',  label: 'WhatsApp',   icon: '💬' },
              ].map(({ key, label, icon }) => (
                <button
                  key={key}
                  onClick={() => setApprovePlatforms(p => ({ ...p, [key]: !p[key] }))}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border-2 text-sm font-medium transition ${
                    approvePlatforms[key]
                      ? 'border-[#004e41] bg-[#004e41]/5 text-[#004e41]'
                      : 'border-gray-200 bg-gray-50 text-gray-400'
                  }`}
                >
                  <span>{icon}</span>
                  <span>{label}</span>
                  {approvePlatforms[key] && <Check size={13} className="ml-auto text-[#004e41]" />}
                </button>
              ))}
            </div>
            {Object.values(approvePlatforms).every(v => !v) && (
              <p className="text-xs text-red-500 mt-2">Select at least one platform.</p>
            )}
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <button
              onClick={() => setShowApprovePopup(false)}
              className="flex-1 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-sm font-medium transition"
            >
              Cancel
            </button>
            <button
              onClick={handleApproveConfirm}
              disabled={!approveDateTime.date || !approveDateTime.time || Object.values(approvePlatforms).every(v => !v)}
              className="flex-1 px-4 py-2.5 text-white rounded-xl text-sm font-semibold transition disabled:opacity-50"
              style={{ background: '#004e41' }}
            >
              <Calendar size={14} className="inline mr-1.5" />
              Confirm Schedule
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}