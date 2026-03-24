import React, { useState, useRef } from 'react';
import {
  X, Link, RefreshCw, Sparkles, CheckCircle,
  Newspaper, Upload, AlertCircle, Wand2
} from 'lucide-react';
import { generateFromArticle, resolveImageUrl } from '../lib/api';
import api from '../lib/api';

const lookupArticleUrl = (url) =>
  api.post('/api/news/lookup-url', { url });

const uploadArticleImage = (file) => {
  const fd = new FormData();
  fd.append('image', file);
  return api.post('/api/news/upload-image', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

export default function CreatePostModal({ onClose, onSuccess }) {
  const [mode, setMode] = useState('url'); // 'url' | 'manual'

  // URL mode
  const [articleUrl, setArticleUrl] = useState('');
  const [fetching, setFetching] = useState(false);
  const [fetchedArticle, setFetchedArticle] = useState(null);
  const [fetchDone, setFetchDone] = useState(false);

  // Manual mode
  const [manualTitle, setManualTitle] = useState('');
  const [manualContent, setManualContent] = useState('');
  const [manualSource, setManualSource] = useState('Manual');
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [imageMode, setImageMode] = useState('upload'); // 'upload' | 'ai'
  const fileInputRef = useRef(null);

  // Shared
  const [generating, setGenerating] = useState(false);
  const [generatedPost, setGeneratedPost] = useState(null);

  const isPreview = !!generatedPost;

  const handleFetchUrl = async () => {
    const url = articleUrl.trim();
    if (!url.startsWith('http')) return alert('Enter a valid URL starting with http');
    setFetching(true);
    setFetchedArticle(null);
    setFetchDone(false);
    try {
      const res = await lookupArticleUrl(url);
      setFetchedArticle(res.data.found ? res.data.article : false);
    } catch {
      setFetchedArticle(false);
    }
    setFetchDone(true);
    setFetching(false);
  };

  const handleGeneratePost = async (article) => {
    setGenerating(true);
    try {
      const res = await generateFromArticle({
        title: article.title,
        content: article.content || article.body || '',
        source: article.source || 'Manual',
        platform: 'instagram',
        generate_image: true,
        article_image_url: article.image || null,
      });
      if (res.data.success && res.data.post) {
        setGeneratedPost(res.data.post);
      } else {
        alert('Post creation failed');
      }
    } catch {
      alert('Failed to generate post');
    }
    setGenerating(false);
  };

  const handleManualGenerate = async () => {
    if (!manualTitle.trim()) return alert('Title is required');
    if (!manualContent.trim()) return alert('Article content is required');
    if (imageMode === 'upload' && !imageFile) return alert('Please upload an image or switch to AI Generate.');
    setGenerating(true);

    let imageUrl = null;

    if (imageMode === 'upload') {
      // Upload the selected local image
      try {
        const uploadRes = await uploadArticleImage(imageFile);
        imageUrl = uploadRes.data.url || null;
      } catch {
        setGenerating(false);
        return alert('Image upload failed. Please try again.');
      }
    }
    // imageMode === 'ai': imageUrl stays null → backend generates AI image from article content

    await handleGeneratePost({
      title: manualTitle,
      content: manualContent,
      source: manualSource || 'Manual',
      image: imageUrl,  // null triggers AI generation in backend
    });

    setGenerating(false);
  };

  const handleImageSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleRemoveImage = () => {
    setImageFile(null);
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const resetAll = () => {
    setMode('url');
    setArticleUrl('');
    setFetchedArticle(null);
    setFetchDone(false);
    setManualTitle('');
    setManualContent('');
    setManualSource('Manual');
    setImageMode('upload');
    handleRemoveImage();
    setGeneratedPost(null);
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 shrink-0">
          <div>
            <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <Sparkles className="text-[#004e41]" size={22} />
              Create Post from Article
            </h2>
            <p className="text-sm text-gray-500 mt-0.5">
              {isPreview ? 'Post created — review below' : 'Choose how to add your article'}
            </p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-xl transition">
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">

          {/* PREVIEW */}
          {isPreview ? (
            <div className="space-y-5">
              <div className="flex items-center gap-3 p-4 bg-green-50 rounded-xl border border-green-200">
                <CheckCircle className="text-green-600 shrink-0" size={20} />
                <p className="text-sm text-green-800 font-medium">
                  Saved as draft — edit anytime from the Posts page.
                </p>
              </div>

              <div className="rounded-xl border-2 border-gray-200 overflow-hidden">
                {generatedPost.image_url && (
                  <div className="aspect-[4/5] bg-gray-100">
                    <img
                      src={resolveImageUrl(generatedPost.image_url)}
                      alt="Generated"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="p-4 space-y-2">
                  <h4 className="font-bold text-gray-900">
                    {generatedPost.headline || generatedPost.title}
                  </h4>
                  <p className="text-sm text-gray-600 whitespace-pre-wrap">{generatedPost.caption}</p>
                  {generatedPost.hashtags?.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {generatedPost.hashtags.slice(0, 10).map((tag, i) => (
                        <span key={i} className="px-2 py-0.5 bg-[#004e41]/5 text-[#004e41] rounded text-xs font-medium">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={resetAll}
                  className="flex-1 px-5 py-3 border border-gray-300 rounded-xl text-gray-700 font-medium hover:bg-gray-50 transition text-sm"
                >
                  Create Another
                </button>
                <button
                  onClick={onSuccess}
                  className="flex-1 px-5 py-3 bg-[#004e41] text-white rounded-xl font-semibold hover:bg-[#006b5a] transition text-sm shadow-lg"
                >
                  Done
                </button>
              </div>
            </div>

          ) : (
            <div className="space-y-5">

              {/* Mode tabs */}
              <div className="flex items-center gap-2 bg-gray-100 rounded-xl p-1">
                <button
                  onClick={() => setMode('url')}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-medium transition ${
                    mode === 'url' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <Link size={15} /> Article URL
                </button>
                <button
                  onClick={() => setMode('manual')}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-medium transition ${
                    mode === 'manual' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <Newspaper size={15} /> Manual Entry
                </button>
              </div>

              {/* URL MODE */}
              {mode === 'url' && (
                <div className="space-y-4">
                  <p className="text-sm text-gray-500">
                    Paste the link to any news article. We'll fetch its title, content and image automatically.
                  </p>

                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={articleUrl}
                      onChange={(e) => {
                        setArticleUrl(e.target.value);
                        setFetchDone(false);
                        setFetchedArticle(null);
                      }}
                      onKeyDown={(e) => e.key === 'Enter' && handleFetchUrl()}
                      placeholder="https://gulfnews.com/..."
                      className="flex-1 border border-gray-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#004e41]/40"
                    />
                    <button
                      onClick={handleFetchUrl}
                      disabled={fetching || !articleUrl.trim()}
                      className="px-5 py-3 bg-[#004e41] hover:bg-[#006b5a] disabled:bg-gray-300 text-white rounded-xl text-sm font-semibold transition shrink-0 flex items-center gap-2"
                    >
                      {fetching
                        ? <><RefreshCw size={15} className="animate-spin" /> Fetching…</>
                        : <><Link size={15} /> Fetch</>}
                    </button>
                  </div>

                  {/* Found */}
                  {fetchDone && fetchedArticle && (
                    <div className="border-2 border-[#004e41]/25 rounded-xl overflow-hidden">
                      {fetchedArticle.image && (
                        <div className="h-40 bg-gray-100 overflow-hidden">
                          <img
                            src={fetchedArticle.image}
                            alt=""
                            className="w-full h-full object-cover"
                            onError={(e) => { e.target.style.display = 'none'; }}
                          />
                        </div>
                      )}
                      <div className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="font-bold text-gray-900 text-sm leading-snug">
                            {fetchedArticle.title}
                          </h3>
                          <span className="shrink-0 px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-[11px] font-semibold whitespace-nowrap">
                            ✓ Found
                          </span>
                        </div>
                        {fetchedArticle.content && (
                          <p className="text-xs text-gray-500 line-clamp-3">{fetchedArticle.content}</p>
                        )}
                        <div className="flex items-center gap-2 text-xs text-gray-400">
                          {fetchedArticle.source && <span>{fetchedArticle.source}</span>}
                          {fetchedArticle.date && <><span>•</span><span>{fetchedArticle.date}</span></>}
                        </div>
                      </div>
                      <div className="px-4 pb-4">
                        <button
                          onClick={() => handleGeneratePost(fetchedArticle)}
                          disabled={generating}
                          className="w-full flex items-center justify-center gap-2 py-3 bg-[#004e41] hover:bg-[#006b5a] disabled:bg-gray-300 text-white rounded-xl text-sm font-semibold transition shadow-lg"
                        >
                          {generating
                            ? <><RefreshCw size={16} className="animate-spin" /> Generating…</>
                            : <><Sparkles size={16} /> Generate Post</>}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Not found */}
                  {fetchDone && fetchedArticle === false && (
                    <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-xl">
                      <AlertCircle className="text-amber-500 shrink-0 mt-0.5" size={18} />
                      <div className="text-sm">
                        <p className="font-semibold text-amber-800">Article not found in our news network</p>
                        <p className="text-amber-700 mt-1">
                          This source isn't indexed automatically. Switch to{' '}
                          <button
                            onClick={() => setMode('manual')}
                            className="underline font-semibold hover:text-amber-900"
                          >
                            Manual Entry
                          </button>
                          {' '}to fill in the details yourself.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* MANUAL MODE */}
              {mode === 'manual' && (
                <div className="space-y-4">
                  <p className="text-sm text-gray-500">
                    Fill in the article details. Title is required; everything else improves the output.
                  </p>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      Title <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={manualTitle}
                      onChange={(e) => setManualTitle(e.target.value)}
                      placeholder="Article headline..."
                      className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#004e41]/40"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      Content <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      value={manualContent}
                      onChange={(e) => setManualContent(e.target.value)}
                      placeholder="Paste article body or key points..."
                      className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm h-28 resize-none focus:outline-none focus:ring-2 focus:ring-[#004e41]/40"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      Source{' '}
                      <span className="text-gray-400 font-normal">(optional)</span>
                    </label>
                    <input
                      type="text"
                      value={manualSource}
                      onChange={(e) => setManualSource(e.target.value)}
                      placeholder="Manual"
                      className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#004e41]/40"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Image <span className="text-red-500">*</span>
                    </label>

                    {/* Image source toggle */}
                    <div className="flex items-center gap-2 bg-gray-100 rounded-xl p-1 mb-3">
                      <button
                        onClick={() => { setImageMode('upload'); handleRemoveImage(); }}
                        className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium transition ${
                          imageMode === 'upload'
                            ? 'bg-white text-gray-900 shadow-sm'
                            : 'text-gray-500 hover:text-gray-700'
                        }`}
                      >
                        <Upload size={14} /> Upload Image
                      </button>
                      <button
                        onClick={() => { setImageMode('ai'); handleRemoveImage(); }}
                        className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium transition ${
                          imageMode === 'ai'
                            ? 'bg-white text-gray-900 shadow-sm'
                            : 'text-gray-500 hover:text-gray-700'
                        }`}
                      >
                        <Wand2 size={14} /> AI Generate
                      </button>
                    </div>

                    {/* Upload mode */}
                    {imageMode === 'upload' && (
                      <>
                        {imagePreview ? (
                          <div className="relative rounded-xl overflow-hidden border border-gray-200">
                            <img src={imagePreview} alt="Preview" className="w-full h-40 object-cover" />
                            <button
                              onClick={handleRemoveImage}
                              className="absolute top-2 right-2 p-1.5 bg-white/90 hover:bg-white rounded-lg shadow text-gray-600 hover:text-red-500 transition"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => fileInputRef.current?.click()}
                            className="w-full flex flex-col items-center justify-center gap-2 p-6 border-2 border-dashed border-gray-300 hover:border-[#004e41]/50 rounded-xl text-gray-400 hover:text-[#004e41] transition"
                          >
                            <Upload size={22} />
                            <span className="text-sm font-medium">Click to upload image</span>
                            <span className="text-xs">JPG, PNG, WebP, AVIF — max 15MB</span>
                          </button>
                        )}
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleImageSelect}
                          className="hidden"
                        />
                      </>
                    )}

                    {/* AI mode */}
                    {imageMode === 'ai' && (
                      <div className="flex items-start gap-3 p-4 bg-purple-50 border border-purple-200 rounded-xl">
                        <Wand2 className="text-purple-500 shrink-0 mt-0.5" size={18} />
                        <div>
                          <p className="text-sm font-semibold text-purple-800">AI will generate the image</p>
                          <p className="text-xs text-purple-600 mt-0.5">
                            Stability AI will create a luxury real estate image based on your article title and content. This takes ~15 seconds.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    onClick={handleManualGenerate}
                    disabled={generating || !manualTitle.trim() || !manualContent.trim() || (imageMode === 'upload' && !imageFile)}
                    className="w-full flex items-center justify-center gap-2 py-3.5 bg-[#004e41] hover:bg-[#006b5a] disabled:bg-gray-300 text-white rounded-xl text-sm font-semibold transition shadow-lg"
                  >
                    {generating
                      ? <><RefreshCw size={16} className="animate-spin" /> {imageMode === 'ai' ? 'Generating AI Image & Post…' : imageFile ? 'Uploading & Generating…' : 'Generating…'}</>
                      : <><Sparkles size={16} /> Generate Post</>}
                  </button>
                </div>
              )}

            </div>
          )}
        </div>
      </div>
    </div>
  );
}
