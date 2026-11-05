import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Link as LinkIcon,
  Unlink,
  Image as ImageIcon,
  Code,
  Undo,
  Redo,
  RemoveFormatting,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Maximize2,
  Minimize2,
  Eye,
  FileCode,
  Sparkles,
  Plus,
  X,
  ExternalLink,
  Minus,
  Table as TableIcon,
  HelpCircle,
  Highlighter
} from 'lucide-react';
import { Button } from '../ui/Button';
import { MediaPickerModal, SelectedMedia } from './MediaPickerModal';

interface WysiwygEditorProps {
  value: string;
  onChange: (content: string) => void;
  placeholder?: string;
  minHeight?: string;
}

export const WysiwygEditor: React.FC<WysiwygEditorProps> = ({
  value,
  onChange,
  placeholder = 'Write your article body here with rich formatting...',
  minHeight = '380px'
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const [activeTab, setActiveTab] = useState<'visual' | 'code' | 'preview'>('visual');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [showImageModal, setShowImageModal] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);

  // Link Modal State
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const [linkOpenNewTab, setLinkOpenNewTab] = useState(true);
  const savedSelectionRef = useRef<Range | null>(null);

  // Image Modal State
  const [imageUrl, setImageUrl] = useState('');
  const [imageAlt, setImageAlt] = useState('');
  const [imageCaption, setImageCaption] = useState('');
  const [showMediaPicker, setShowMediaPicker] = useState(false);

  // Keep internal HTML state
  const isInternalChangeRef = useRef(false);

  // Synchronize incoming value to editor content if changed externally
  useEffect(() => {
    if (editorRef.current && !isInternalChangeRef.current) {
      if (editorRef.current.innerHTML !== (value || '')) {
        editorRef.current.innerHTML = value || '';
      }
    }
    isInternalChangeRef.current = false;
  }, [value]);

  // Execute formatting command
  const execCmd = (command: string, arg: string | undefined = undefined) => {
    if (activeTab !== 'visual') return;
    editorRef.current?.focus();
    document.execCommand(command, false, arg);
    triggerContentChange();
  };

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedSelectionRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    if (savedSelectionRef.current) {
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(savedSelectionRef.current);
      }
    }
  };

  const triggerContentChange = () => {
    if (editorRef.current) {
      isInternalChangeRef.current = true;
      const html = editorRef.current.innerHTML;
      onChange(html === '<p><br></p>' || html === '<br>' ? '' : html);
    }
  };

  const handleInput = () => {
    triggerContentChange();
  };

  // Format block (Headings, Paragraph, Blockquote, Pre)
  const formatBlock = (tag: string) => {
    execCmd('formatBlock', tag);
  };

  // Open Link Modal
  const openLinkModal = () => {
    saveSelection();
    const sel = window.getSelection();
    const selectedText = sel ? sel.toString() : '';
    setLinkText(selectedText);
    setLinkUrl('');
    setLinkOpenNewTab(true);
    setShowLinkModal(true);
  };

  // Apply Link
  const applyLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkUrl.trim()) return;

    restoreSelection();
    editorRef.current?.focus();

    let formattedUrl = linkUrl.trim();
    if (!formattedUrl.startsWith('http://') && !formattedUrl.startsWith('https://') && !formattedUrl.startsWith('/') && !formattedUrl.startsWith('#')) {
      formattedUrl = `https://${formattedUrl}`;
    }

    const sel = window.getSelection();
    if (sel && (!sel.toString() || sel.isCollapsed) && linkText.trim()) {
      const linkHtml = `<a href="${formattedUrl}" ${linkOpenNewTab ? 'target="_blank" rel="noopener noreferrer"' : ''} class="text-amber-800 font-medium underline underline-offset-4 hover:text-amber-950">${linkText.trim()}</a>`;
      document.execCommand('insertHTML', false, linkHtml);
    } else {
      execCmd('createLink', formattedUrl);
      if (linkOpenNewTab && editorRef.current) {
        // Tag latest link with target
        const links = editorRef.current.getElementsByTagName('a');
        for (let i = 0; i < links.length; i++) {
          if (links[i].getAttribute('href') === formattedUrl) {
            links[i].setAttribute('target', '_blank');
            links[i].setAttribute('rel', 'noopener noreferrer');
            links[i].className = 'text-amber-800 font-medium underline underline-offset-4 hover:text-amber-950';
          }
        }
      }
    }

    setShowLinkModal(false);
    triggerContentChange();
  };

  // Remove Link
  const removeLink = () => {
    execCmd('unlink');
  };

  // Open Image Modal
  const openImageModal = () => {
    saveSelection();
    setImageUrl('');
    setImageAlt('');
    setImageCaption('');
    setShowImageModal(true);
  };

  // Apply Image
  const applyImage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageUrl.trim()) return;

    restoreSelection();
    editorRef.current?.focus();

    const imgHtml = `
      <figure class="my-6 rounded-2xl overflow-hidden border border-stone-200 bg-stone-50">
        <img src="${imageUrl.trim()}" alt="${imageAlt.trim() || 'Blog photo'}" class="w-full max-h-[460px] object-cover rounded-t-2xl" loading="lazy" />
        ${imageCaption.trim() ? `<figcaption class="p-3 text-xs text-stone-500 italic text-center bg-white border-t border-stone-100">${imageCaption.trim()}</figcaption>` : ''}
      </figure>
      <p><br></p>
    `;

    document.execCommand('insertHTML', false, imgHtml);
    setShowImageModal(false);
    triggerContentChange();
  };

  // Insert Table
  const insertTable = (rows = 3, cols = 3) => {
    editorRef.current?.focus();
    let tableHtml = `<div class="overflow-x-auto my-6"><table class="w-full text-left text-sm border-collapse border border-stone-200 rounded-xl overflow-hidden shadow-xs"><thead><tr class="bg-stone-100 border-b border-stone-200">`;
    for (let c = 1; c <= cols; c++) {
      tableHtml += `<th class="p-3 font-semibold text-stone-700 border-r border-stone-200">Header ${c}</th>`;
    }
    tableHtml += `</tr></thead><tbody>`;
    for (let r = 1; r <= rows; r++) {
      tableHtml += `<tr class="border-b border-stone-100 hover:bg-stone-50/50">`;
      for (let c = 1; c <= cols; c++) {
        tableHtml += `<td class="p-3 text-stone-600 border-r border-stone-200">Row ${r}, Col ${c}</td>`;
      }
      tableHtml += `</tr>`;
    }
    tableHtml += `</tbody></table></div><p><br></p>`;
    document.execCommand('insertHTML', false, tableHtml);
    triggerContentChange();
  };

  // Insert Callout / Highlight box
  const insertCallout = () => {
    editorRef.current?.focus();
    const calloutHtml = `
      <div class="my-6 p-5 rounded-2xl bg-amber-50/80 border-l-4 border-amber-600 text-stone-800 shadow-xs">
        <p class="font-serif font-bold text-amber-900 mb-1">Editor's Note / Tip</p>
        <p class="text-stone-700">Add a valuable coffee recommendation, tasting note, or insider tip here for your readers.</p>
      </div>
      <p><br></p>
    `;
    document.execCommand('insertHTML', false, calloutHtml);
    triggerContentChange();
  };

  // Insert Full Template
  const insertTemplate = (type: 'guide' | 'review' | 'roundup') => {
    let tpl = '';
    if (type === 'guide') {
      tpl = `
        <h2>Introduction</h2>
        <p>Whether you are a seasoned barista or a casual coffee enthusiast, navigating the vibrant local coffee landscape is an adventure worth taking. In this guide, we dive deep into the origins, brewing methods, and best practices.</p>
        
        <div class="my-6 p-5 rounded-2xl bg-amber-50/80 border-l-4 border-amber-600 text-stone-800 shadow-xs">
          <p class="font-serif font-bold text-amber-900 mb-1">Pro Barista Tip</p>
          <p class="text-stone-700">Always check the roast date on your specialty coffee bags. Peak flavor is typically between 7 to 21 days after roasting.</p>
        </div>

        <h2>What Makes This Special?</h2>
        <p>Specialty coffee begins at high altitude with meticulous farming practices. Hand-picked ripe cherries undergo washed, natural, or anaerobic fermentation to bring out complex fruit and chocolate notes.</p>
        
        <h3>Key Characteristics</h3>
        <ul>
          <li><strong>Origin & Terroir:</strong> High altitude volcanic soils contribute to lively acidity.</li>
          <li><strong>Processing Method:</strong> Naturally dried coffees offer rich berry sweetness.</li>
          <li><strong>Roast Profile:</strong> Light to medium roasts highlight bean origin characteristics.</li>
        </ul>

        <h2>Final Thoughts</h2>
        <p>Support your local specialty cafes and don't hesitate to ask baristas about their current single-origin offerings!</p>
      `;
    } else if (type === 'roundup') {
      tpl = `
        <h2>The Top Coffee Spots You Need to Visit</h2>
        <p>We spent the last month visiting local cafes across the city to find the absolute best environments for studying, working remotely, or enjoying a slow Sunday afternoon pour-over.</p>

        <h2>1. The Artisan Roastery</h2>
        <p>A minimalist space with floor-to-ceiling windows, lightning-fast fiber internet, and an exceptional signature dirty matcha espresso.</p>
        <ul>
          <li><strong>Best For:</strong> Remote work, specialty filter brews</li>
          <li><strong>Must-Try Drink:</strong> Mt. Apo Single-Origin V60</li>
          <li><strong>Atmosphere:</strong> Quiet, airy, plenty of power outlets</li>
        </ul>

        <h2>2. The Heritage Garden Cafe</h2>
        <p>Tucked away inside a lush courtyard, this peaceful retreat offers shade, bird songs, and rich cold brews infused with native citrus.</p>

        <div class="my-6 p-5 rounded-2xl bg-amber-50/80 border-l-4 border-amber-600 text-stone-800 shadow-xs">
          <p class="font-serif font-bold text-amber-900 mb-1">Summary Verdict</p>
          <p class="text-stone-700">Both spots reflect the city's blossoming coffee culture with sustainable bean sourcing and passionate teams.</p>
        </div>
      `;
    } else {
      tpl = `
        <h2>First Impressions</h2>
        <p>Upon stepping through the doors, the welcoming aroma of freshly ground espresso and warm cinnamon pastries immediately sets the tone.</p>
        
        <h2>The Coffee Experience</h2>
        <p>We ordered a flat white and an iced Ethiopian pour-over. The milk texture was silky microfoam with balanced milk sweetness, while the filter coffee presented distinct notes of jasmine and bergamot.</p>

        <h2>Vibe & Amenities</h2>
        <ul>
          <li><strong>Wi-Fi Speed:</strong> Fast & stable (~85 Mbps)</li>
          <li><strong>Seating Comfort:</strong> Ergonomic chairs and cozy lounge nooks</li>
          <li><strong>Soundtrack:</strong> Gentle lo-fi and acoustic jazz</li>
        </ul>

        <h2>Final Rating</h2>
        <p>A must-visit destination for anyone looking for authentic specialty coffee crafted with care.</p>
      `;
    }

    if (editorRef.current) {
      editorRef.current.innerHTML = tpl;
      triggerContentChange();
    }
    setShowTemplateModal(false);
  };

  // Keyboard Shortcuts (Ctrl/Cmd+B, Ctrl/Cmd+I, Ctrl/Cmd+U, Ctrl/Cmd+Z)
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (activeTab !== 'visual') return;
    if (e.ctrlKey || e.metaKey) {
      if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        execCmd('bold');
      } else if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        execCmd('italic');
      } else if (e.key === 'u' || e.key === 'U') {
        e.preventDefault();
        execCmd('underline');
      } else if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        if (e.shiftKey) {
          execCmd('redo');
        } else {
          execCmd('undo');
        }
      }
    }
  };

  // Calculate statistics
  const plainText = (value || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const wordCount = plainText ? plainText.split(' ').length : 0;
  const charCount = plainText.length;
  const readingTimeMinutes = Math.max(1, Math.ceil(wordCount / 200));

  // Quick Unsplash coffee images for easy insertion
  const SAMPLE_IMAGES = [
    { label: 'Latte Art', url: 'https://images.unsplash.com/photo-1541167760496-1628856ab772?auto=format&fit=crop&q=80&w=1200' },
    { label: 'Coffee Beans', url: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&q=80&w=1200' },
    { label: 'Pour Over V60', url: 'https://images.unsplash.com/photo-1518832553480-cd0e625ed3e6?auto=format&fit=crop&q=80&w=1200' },
    { label: 'Cafe Workspace', url: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&q=80&w=1200' },
  ];

  return (
    <div
      className={`rounded-2xl border border-stone-200 bg-white shadow-xs transition-all flex flex-col ${
        isFullscreen ? 'fixed inset-4 z-50 shadow-2xl flex flex-col bg-white overflow-hidden' : 'relative'
      }`}
    >
      {/* Editor Top Navigation & Tabs */}
      <div className="flex flex-wrap items-center justify-between border-b border-stone-200 bg-stone-50/80 px-4 py-2.5 gap-2 rounded-t-2xl">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setActiveTab('visual');
              setTimeout(() => editorRef.current?.focus(), 50);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'visual'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Visual WYSIWYG
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('code')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'code'
                ? 'bg-stone-800 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60'
            }`}
          >
            <FileCode className="w-3.5 h-3.5" />
            HTML Source
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('preview')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'preview'
                ? 'bg-stone-800 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Live Reader Preview
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTemplateModal(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200/70 rounded-lg transition-colors"
            title="Insert standard article template"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Templates
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-1.5 text-stone-500 hover:text-stone-800 hover:bg-stone-200/60 rounded-lg transition-colors"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Editor'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Formatting Toolbar (Only in Visual Mode) */}
      {activeTab === 'visual' && (
        <div className="flex flex-wrap items-center gap-1 px-3 py-2 border-b border-stone-100 bg-white text-stone-700 select-none">
          {/* Paragraph / Headings dropdown */}
          <select
            onChange={(e) => {
              if (e.target.value) {
                formatBlock(e.target.value);
                e.target.value = '';
              }
            }}
            defaultValue=""
            className="text-xs bg-stone-50 border border-stone-200 text-stone-700 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium mr-1"
          >
            <option value="" disabled>Format...</option>
            <option value="<p>">Normal Paragraph</option>
            <option value="<h2>">Heading 2 (Section)</option>
            <option value="<h3>">Heading 3 (Subsection)</option>
            <option value="<h4>">Heading 4 (Minor title)</option>
            <option value="<blockquote>">Blockquote</option>
            <option value="<pre>">Code Block</option>
          </select>

          <div className="h-4 w-px bg-stone-200 mx-1" />

          {/* Inline styles */}
          <button
            type="button"
            onClick={() => execCmd('bold')}
            className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100 hover:text-amber-800 transition-colors"
            title="Bold (Ctrl+B)"
          >
            <Bold className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCmd('italic')}
            className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100 hover:text-amber-800 transition-colors"
            title="Italic (Ctrl+I)"
          >
            <Italic className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCmd('underline')}
            className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100 hover:text-amber-800 transition-colors"
            title="Underline (Ctrl+U)"
          >
            <Underline className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCmd('strikeThrough')}
            className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100 hover:text-amber-800 transition-colors"
            title="Strikethrough"
          >
            <Strikethrough className="w-4 h-4" />
          </button>

          <div className="h-4 w-px bg-stone-200 mx-1" />

          {/* Lists */}
          <button
            type="button"
            onClick={() => execCmd('insertUnorderedList')}
            className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100 hover:text-amber-800 transition-colors"
            title="Bulleted List"
          >
            <List className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCmd('insertOrderedList')}
            className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100 hover:text-amber-800 transition-colors"
            title="Numbered List"
          >
            <ListOrdered className="w-4 h-4" />
          </button>

          <div className="h-4 w-px bg-stone-200 mx-1" />

          {/* Alignment */}
          <button
            type="button"
            onClick={() => execCmd('justifyLeft')}
            className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100 hover:text-amber-800 transition-colors"
            title="Align Left"
          >
            <AlignLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCmd('justifyCenter')}
            className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100 hover:text-amber-800 transition-colors"
            title="Align Center"
          >
            <AlignCenter className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCmd('justifyRight')}
            className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100 hover:text-amber-800 transition-colors"
            title="Align Right"
          >
            <AlignRight className="w-4 h-4" />
          </button>

          <div className="h-4 w-px bg-stone-200 mx-1" />

          {/* Inserts: Links, Media, Callout, Table */}
          <button
            type="button"
            onClick={openLinkModal}
            className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100 hover:text-amber-800 transition-colors"
            title="Insert Link"
          >
            <LinkIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={removeLink}
            className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100 hover:text-red-600 transition-colors"
            title="Remove Link"
          >
            <Unlink className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={openImageModal}
            className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100 hover:text-amber-800 transition-colors"
            title="Insert Image"
          >
            <ImageIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={insertCallout}
            className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100 hover:text-amber-800 transition-colors"
            title="Insert Highlight Callout Box"
          >
            <Quote className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => insertTable(3, 3)}
            className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100 hover:text-amber-800 transition-colors"
            title="Insert Table"
          >
            <TableIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCmd('insertHorizontalRule')}
            className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100 hover:text-amber-800 transition-colors"
            title="Horizontal Divider"
          >
            <Minus className="w-4 h-4" />
          </button>

          <div className="h-4 w-px bg-stone-200 mx-1" />

          {/* History */}
          <button
            type="button"
            onClick={() => execCmd('undo')}
            className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100 hover:text-amber-800 transition-colors"
            title="Undo (Ctrl+Z)"
          >
            <Undo className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCmd('redo')}
            className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100 hover:text-amber-800 transition-colors"
            title="Redo (Ctrl+Y / Shift+Ctrl+Z)"
          >
            <Redo className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCmd('removeFormat')}
            className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100 hover:text-amber-800 transition-colors"
            title="Clear Formatting"
          >
            <RemoveFormatting className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Editor Main Canvas Body */}
      <div className="relative flex-1 overflow-auto bg-white p-6">
        {/* Visual WYSIWYG Mode */}
        <div
          ref={editorRef}
          contentEditable={activeTab === 'visual'}
          onInput={handleInput}
          onKeyDown={handleKeyDown}
          style={{ minHeight, display: activeTab === 'visual' ? 'block' : 'none' }}
          className="wysiwyg-content prose prose-stone max-w-none focus:outline-none min-h-[360px] text-stone-800 leading-relaxed font-sans"
          data-placeholder={placeholder}
        />

        {/* HTML / Raw Source Mode */}
        {activeTab === 'code' && (
          <div className="space-y-2">
            <div className="text-xs text-stone-400 font-mono mb-2 flex items-center justify-between">
              <span>Direct HTML editing: clean markup is stored directly.</span>
              <span className="text-amber-700 font-semibold">Live sync enabled</span>
            </div>
            <textarea
              value={value || ''}
              onChange={(e) => {
                isInternalChangeRef.current = true;
                onChange(e.target.value);
              }}
              rows={16}
              style={{ minHeight }}
              className="w-full font-mono text-sm rounded-xl border border-stone-200 bg-stone-900 text-stone-100 p-4 focus:outline-none focus:ring-2 focus:ring-amber-500/30 leading-relaxed"
              placeholder="<h2>Title</h2><p>Article content here...</p>"
            />
          </div>
        )}

        {/* Live Reader Preview Mode */}
        {activeTab === 'preview' && (
          <div className="max-w-3xl mx-auto py-4">
            <div className="mb-6 pb-4 border-b border-stone-100">
              <span className="text-xs uppercase tracking-widest font-bold text-amber-700 bg-amber-50 px-3 py-1 rounded-full">
                Reader Viewport Simulation
              </span>
            </div>
            <article className="prose prose-stone prose-lg max-w-none">
              <div
                dangerouslySetInnerHTML={{
                  __html: value || '<p class="text-stone-400 italic">No content written yet. Switch to Visual tab to start writing.</p>'
                }}
              />
            </article>
          </div>
        )}
      </div>

      {/* Status Bar / Word Count Footer */}
      <div className="flex flex-wrap items-center justify-between border-t border-stone-200 bg-stone-50/70 px-4 py-2 text-xs text-stone-500 rounded-b-2xl gap-3">
        <div className="flex items-center gap-4">
          <span className="font-medium text-stone-700">{wordCount} words</span>
          <span>{charCount} characters</span>
          <span className="text-amber-800 font-medium">~{readingTimeMinutes} min read</span>
        </div>

        <div className="flex items-center gap-2 text-stone-400">
          <span>Mode: <strong className="text-stone-600 uppercase">{activeTab}</strong></span>
          <span>•</span>
          <span>Semantic HTML5</span>
        </div>
      </div>

      {/* Insert Link Modal */}
      {showLinkModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 border border-stone-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-serif font-bold text-stone-900 flex items-center gap-2">
                <LinkIcon className="w-4 h-4 text-amber-600" />
                Insert Hyperlink
              </h3>
              <button
                type="button"
                onClick={() => setShowLinkModal(false)}
                className="text-stone-400 hover:text-stone-600 p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={applyLink} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Destination URL *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="https://example.com or /cafes/davao-roastery"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  className="w-full text-sm rounded-xl border border-stone-200 p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Display Text (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Visit Davao Roastery"
                  value={linkText}
                  onChange={(e) => setLinkText(e.target.value)}
                  className="w-full text-sm rounded-xl border border-stone-200 p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-stone-600 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={linkOpenNewTab}
                  onChange={(e) => setLinkOpenNewTab(e.target.checked)}
                  className="rounded text-amber-600 focus:ring-amber-500"
                />
                Open link in a new tab (target="_blank")
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowLinkModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit">
                  Insert Link
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Insert Image Modal */}
      {showImageModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 border border-stone-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-serif font-bold text-stone-900 flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-amber-600" />
                Insert Article Image
              </h3>
              <button
                type="button"
                onClick={() => setShowImageModal(false)}
                className="text-stone-400 hover:text-stone-600 p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={applyImage} className="space-y-4">
              <div>
                <button
                  type="button"
                  onClick={() => setShowMediaPicker(true)}
                  className="w-full flex items-center justify-center gap-2 p-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 rounded-xl text-xs font-semibold transition-colors"
                >
                  <ImageIcon className="w-4 h-4" />
                  Upload Local Image or Browse Media Library
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Or Enter Image URL *
                </label>
                <input
                  type="url"
                  required
                  placeholder="https://images.unsplash.com/photo-... or /uploads/media/..."
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  className="w-full text-sm rounded-xl border border-stone-200 p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              {/* Quick sample pickers */}
              <div>
                <label className="block text-xs font-semibold text-stone-500 mb-1.5">
                  Or pick a curated coffee visual:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {SAMPLE_IMAGES.map((img) => (
                    <button
                      key={img.label}
                      type="button"
                      onClick={() => {
                        setImageUrl(img.url);
                        setImageAlt(img.label);
                      }}
                      className="flex items-center gap-2 p-2 border border-stone-200 rounded-xl hover:border-amber-400 hover:bg-amber-50/50 text-left transition-colors"
                    >
                      <img src={img.url} alt="" className="w-8 h-8 rounded-lg object-cover" />
                      <span className="text-xs font-medium text-stone-700">{img.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Alt Text (Accessibility)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Barista preparing espresso shot"
                  value={imageAlt}
                  onChange={(e) => setImageAlt(e.target.value)}
                  className="w-full text-sm rounded-xl border border-stone-200 p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Caption (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Freshly roasted beans from Mt. Apo"
                  value={imageCaption}
                  onChange={(e) => setImageCaption(e.target.value)}
                  className="w-full text-sm rounded-xl border border-stone-200 p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowImageModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit">
                  Insert Image
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Insert Template Modal */}
      {showTemplateModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 border border-stone-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-serif font-bold text-stone-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-600" />
                Select Article Template
              </h3>
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                className="text-stone-400 hover:text-stone-600 p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-stone-500 mb-4">
              Choose a starter structure with pre-formatted headings, callout boxes, and feature lists:
            </p>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => insertTemplate('guide')}
                className="w-full text-left p-3.5 border border-stone-200 hover:border-amber-500 hover:bg-amber-50/40 rounded-xl transition-all"
              >
                <h4 className="font-semibold text-stone-900 text-sm">Coffee Guide / Educational</h4>
                <p className="text-xs text-stone-500 mt-1">Structured for brewing tips, origin stories, and expert barista recommendations.</p>
              </button>

              <button
                type="button"
                onClick={() => insertTemplate('roundup')}
                className="w-full text-left p-3.5 border border-stone-200 hover:border-amber-500 hover:bg-amber-50/40 rounded-xl transition-all"
              >
                <h4 className="font-semibold text-stone-900 text-sm">Cafe Roundup / "Best Of" List</h4>
                <p className="text-xs text-stone-500 mt-1">Perfect for "Top 5 Cafes in Davao", comparison bullet lists, and venue highlights.</p>
              </button>

              <button
                type="button"
                onClick={() => insertTemplate('review')}
                className="w-full text-left p-3.5 border border-stone-200 hover:border-amber-500 hover:bg-amber-50/40 rounded-xl transition-all"
              >
                <h4 className="font-semibold text-stone-900 text-sm">Single Cafe Spotlight & Review</h4>
                <p className="text-xs text-stone-500 mt-1">Review structure with ambiance evaluation, coffee flavor profile, and verdict.</p>
              </button>
            </div>

            <div className="flex justify-end pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowTemplateModal(false)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* Media Picker Modal for editor images */}
      <MediaPickerModal
        isOpen={showMediaPicker}
        onClose={() => setShowMediaPicker(false)}
        onSelect={(media: SelectedMedia) => {
          setImageUrl(media.url);
          if (media.altText) setImageAlt(media.altText);
          setShowMediaPicker(false);
        }}
        title="Choose or Upload Image for Article Content"
      />
    </div>
  );
};
