import React, { useState, useRef, useEffect } from 'react';
import { generateSpriteEdit } from '../services/aiService';
import { RotateCcw } from 'lucide-react';

interface AiChatOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  sourceImage: string; // base64
  originalDimensions: { x: number, y: number, w: number, h: number };
  canvasWidth: number;
  canvasHeight: number;
  onApply: (editedImageData: ImageData) => void;
  onRefreshScreenshot?: () => { base64: string, meta: { x: number, y: number, w: number, h: number } } | null;
}

const AiChatOverlay: React.FC<AiChatOverlayProps> = ({ 
  isOpen, onClose, sourceImage, originalDimensions, canvasWidth, canvasHeight, onApply, onRefreshScreenshot 
}) => {
  const [prompt, setPrompt] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [useDepth, setUseDepth] = useState(true);
  const [highThinking, setHighThinking] = useState(true);
  const [currentImage, setCurrentImage] = useState(sourceImage);
  const [currentDimensions, setCurrentDimensions] = useState(originalDimensions);
  const [messages, setMessages] = useState<{role: 'user' | 'ai', content: string, image?: string}[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Sync latest screenshot whenever overlay opens or sourceImage changes
  useEffect(() => {
    if (isOpen) {
      const fresh = onRefreshScreenshot ? onRefreshScreenshot() : null;
      const activeImg = fresh?.base64 || sourceImage;
      const activeMeta = fresh?.meta || originalDimensions;

      setCurrentImage(activeImg);
      setCurrentDimensions(activeMeta);

      setMessages(prev => {
        if (prev.length === 0) {
          return [{
            role: 'ai',
            content: 'How do you want to change these images?',
            image: activeImg
          }];
        }
        // If image has changed compared to last image shown
        const lastWithImg = [...prev].reverse().find(m => m.image);
        if (lastWithImg && lastWithImg.image !== activeImg) {
          return [...prev, {
            role: 'ai',
            content: 'Loaded latest canvas screenshot:',
            image: activeImg
          }];
        }
        return prev;
      });
    }
  }, [isOpen, sourceImage]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  const handleRefresh = () => {
    const fresh = onRefreshScreenshot ? onRefreshScreenshot() : null;
    if (fresh) {
      setCurrentImage(fresh.base64);
      setCurrentDimensions(fresh.meta);
      setMessages(prev => [...prev, {
        role: 'ai',
        content: 'Refreshed with latest canvas screenshot:',
        image: fresh.base64
      }]);
    }
  };

  const handleSend = async () => {
    if (!prompt.trim() || isProcessing) return;

    // Get guaranteed latest screenshot before sending
    const fresh = onRefreshScreenshot ? onRefreshScreenshot() : null;
    const activeImg = fresh?.base64 || currentImage || sourceImage;
    if (fresh?.meta) setCurrentDimensions(fresh.meta);

    const currentPrompt = prompt;
    setPrompt('');
    setMessages(prev => [...prev, { role: 'user', content: currentPrompt }]);
    setIsProcessing(true);

    try {
      const generatedImage = await generateSpriteEdit({
        sourceImageBase64: activeImg,
        prompt: currentPrompt,
        useDepth,
        highThinking
      });

      setMessages(prev => [...prev, { 
        role: 'ai', 
        content: generatedImage ? "I've processed your request. Do you like this result?" : "I couldn't generate an image. Please try again.",
        image: generatedImage
      }]);

    } catch (err) {
      console.error(err);
      setMessages(prev => [...prev, { role: 'ai', content: 'Sorry, an error occurred during processing.' }]);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleApply = async (imgUrl: string) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvasWidth;
      canvas.height = canvasHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Draw the modified sprite back into the original bounding box
      ctx.drawImage(img, currentDimensions.x, currentDimensions.y, currentDimensions.w, currentDimensions.h);
      
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      onApply(data);
      onClose();
    };
    img.src = imgUrl;
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-neutral-900 border border-neutral-800 w-full max-w-2xl h-[80vh] rounded-3xl flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-xl flex items-center justify-center shadow-lg">
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
            </div>
            <div>
              <h3 className="font-black uppercase tracking-widest text-white text-sm">Nano Banana 2 Lite Assistant</h3>
              <p className="text-[10px] text-neutral-500 font-bold uppercase tracking-tighter">Powered by Gemini 3.1 Flash Lite Image</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onRefreshScreenshot && (
              <button 
                type="button" 
                onClick={handleRefresh}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-cyan-400 hover:text-cyan-300 rounded-xl text-xs font-bold border border-neutral-700/60 transition-all active:scale-95"
                title="Capture latest canvas screenshot"
              >
                <RotateCcw size={12} />
                <span>Refresh Canvas</span>
              </button>
            )}
            <button onClick={onClose} className="p-2 text-neutral-500 hover:text-white transition-colors">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </div>
        </div>

        {/* Chat Area */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar bg-[#080808]">
          {messages.map((msg, idx) => (
            <div key={idx} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
              <div className={`max-w-[85%] rounded-2xl p-4 text-xs font-medium leading-relaxed ${msg.role === 'user' ? 'bg-blue-600 text-white' : 'bg-neutral-800 text-neutral-300 border border-neutral-700'}`}>
                {msg.content}
                {msg.image && (
                  <div className="mt-3 bg-black/40 p-2 rounded-xl border border-neutral-700/50">
                    <img src={msg.image} alt="AI output" className="max-w-full rounded-lg shadow-lg image-pixelated border border-neutral-800" />
                    {msg.role === 'ai' && idx === messages.length - 1 && msg.image !== currentImage && (
                      <div className="flex gap-2 mt-4">
                        <button 
                          onClick={() => handleApply(msg.image!)}
                          className="flex-1 py-2 bg-green-600 hover:bg-green-500 text-white rounded-lg font-black uppercase tracking-widest transition-all active:scale-95"
                        >
                          Yes, Apply Aligned
                        </button>
                        <a 
                          href={msg.image} 
                          download="ai_sprite.png"
                          className="px-4 py-2 bg-neutral-700 hover:bg-neutral-600 text-neutral-300 rounded-lg flex items-center justify-center transition-all"
                        >
                          No (Download)
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          {isProcessing && (
            <div className="flex flex-col items-start">
              <div className="bg-neutral-800 rounded-2xl p-4 border border-neutral-700 animate-pulse flex items-center gap-3">
                <div className="w-2 h-2 bg-cyan-500 rounded-full animate-bounce" style={{animationDelay: '0ms'}}></div>
                <div className="w-2 h-2 bg-cyan-500 rounded-full animate-bounce" style={{animationDelay: '200ms'}}></div>
                <div className="w-2 h-2 bg-cyan-500 rounded-full animate-bounce" style={{animationDelay: '400ms'}}></div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-neutral-800 bg-neutral-900">
          <div className="flex items-center gap-4 mb-4">
            <label className="flex items-center gap-2 cursor-pointer group">
              <input 
                type="checkbox" 
                checked={useDepth} 
                onChange={(e) => setUseDepth(e.target.checked)}
                className="w-4 h-4 bg-neutral-800 border-neutral-700 rounded text-cyan-600 focus:ring-cyan-500"
              />
              <span className="text-[10px] font-black text-neutral-500 group-hover:text-cyan-400 uppercase tracking-widest transition-colors">Image to Depth Mode</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer group">
              <input 
                type="checkbox" 
                checked={highThinking} 
                onChange={(e) => setHighThinking(e.target.checked)}
                className="w-4 h-4 bg-neutral-800 border-neutral-700 rounded text-cyan-600 focus:ring-cyan-500"
              />
              <span className="text-[10px] font-black text-neutral-500 group-hover:text-cyan-400 uppercase tracking-widest transition-colors">High thinking mode</span>
            </label>
          </div>
          <div className="flex gap-3">
            <input 
              type="text" 
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder="Describe how to modify the sprites..."
              className="flex-1 bg-neutral-950 border border-neutral-800 rounded-2xl px-5 py-3 text-sm text-white focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500 outline-none transition-all placeholder:text-neutral-700"
            />
            <button 
              onClick={handleSend}
              disabled={!prompt.trim() || isProcessing}
              className="p-3 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-30 disabled:hover:bg-cyan-600 text-white rounded-2xl transition-all shadow-lg active:scale-95"
            >
              <svg className="w-6 h-6 rotate-90" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" /></svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AiChatOverlay;
