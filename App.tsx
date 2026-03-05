export default `import React, { useState, useEffect, createContext, useContext, useRef, useMemo } from 'react';
import { 
  collection, onSnapshot, query, orderBy, addDoc, doc, 
  deleteDoc, updateDoc, limit, setDoc, where, getDocs
} from 'firebase/firestore';
import { db } from './firebase';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { motion, AnimatePresence } from 'framer-motion';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { 
  Video, Book, Category, SubscriptionPlan, View, ForumMessage, 
  AppNotification, Comment, Post, DurationUnit, Season, translations 
} from './types';
import { 
  Home, Flame, MessageSquare, Lock, Settings, Trash2, X, Send, BookOpen, 
  ChevronLeft, Bell, ShieldCheck, Play, PhoneCall, Info, Globe2, ShieldAlert, MessageCircle, ExternalLink, UserPlus, Calendar, Edit3, Newspaper, Reply, LogOut, HardDrive, Camera,
  Video as VideoIcon, UserCircle, Search, Download, Share2, Layers
} from 'lucide-react';

// Safety check for process.env
if (typeof process === 'undefined') {
  (window as any).process = { env: {} };
}

const LOGO_URL = "https://images.unsplash.com/photo-1578632292335-df3abbb0d586?auto=format&fit=crop&q=80&w=400"; 

const formatEmbedUrl = (url: string) => {
  if (!url) return '';
  if (url.startsWith('data:')) return url;
  
  try {
    // If it's already an embed URL, return it
    if (url.includes('/embed/') || url.includes('/preview') || url.includes('player.') || url.includes('videoembed')) return url;

    const uri = new URL(url);
    
    // YouTube
    if (uri.hostname.includes('youtube.com') || uri.hostname.includes('youtu.be')) {
      let videoId = '';
      if (uri.pathname.includes('/shorts/')) {
        videoId = uri.pathname.split('/shorts/')[1].split('/')[0].split('?')[0];
      } else if (uri.searchParams.has('v')) {
        videoId = uri.searchParams.get('v')!;
      } else if (uri.hostname.includes('youtu.be')) {
        videoId = uri.pathname.split('/')[1];
      }
      if (videoId) return \`https://www.youtube.com/embed/\${videoId}?autoplay=0&rel=0&modestbranding=1&enablejsapi=1&origin=\${window.location.origin}\`;
    }
    
    // Facebook
    if (uri.hostname.includes('facebook.com')) {
      return \`https://www.facebook.com/plugins/video.php?href=\${encodeURIComponent(url)}&show_text=0&width=560\`;
    }
    
    // TikTok
    if (uri.hostname.includes('tiktok.com')) {
      const parts = uri.pathname.split('/');
      const videoId = parts[parts.length - 1] || parts[parts.length - 2];
      if (videoId && !isNaN(Number(videoId))) {
        return \`https://www.tiktok.com/embed/v2/\${videoId}\`;
      }
    }
    
    // Instagram
    if (uri.hostname.includes('instagram.com')) {
      let cleanUrl = url.split('?')[0];
      if (!cleanUrl.endsWith('/')) cleanUrl += '/';
      return \`\${cleanUrl}embed\`;
    }

    // Google Drive
    if (uri.hostname.includes('drive.google.com')) {
      return url.replace(/\\/view(\\?.*)?$/, '/preview').replace(/\\/edit(\\?.*)?$/, '/preview');
    }
    
    // Dailymotion
    if (uri.hostname.includes('dailymotion.com') || uri.hostname.includes('dai.ly')) {
       const videoId = uri.hostname.includes('dai.ly') ? uri.pathname.split('/')[1] : uri.pathname.split('/video/')[1]?.split('_')[0];
       if (videoId) return \`https://www.dailymotion.com/embed/video/\${videoId}\`;
    }

    // Vimeo
    if (uri.hostname.includes('vimeo.com')) {
      const videoId = uri.pathname.split('/').pop();
      if (videoId) return \`https://player.vimeo.com/video/\${videoId}\`;
    }

    // OK.ru
    if (uri.hostname.includes('ok.ru')) {
      const videoId = uri.pathname.split('/').pop();
      if (videoId) return \`https://ok.ru/videoembed/\${videoId}\`;
    }

  } catch (e) {
    return url;
  }
  return url;
};

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const AppContext = createContext<any>(null);

const useFileToBase64 = () => {
  return (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };
};

const LoadingGiant = () => (
  <div className="fixed inset-0 bg-[#050505] z-[9999] flex flex-col items-center justify-center space-y-8">
    <motion.div 
      initial={{ scale: 0.8, opacity: 0 }}
      animate={{ scale: [0.8, 1.1, 1], opacity: 1 }}
      transition={{ duration: 1, repeat: Infinity, repeatType: "reverse" }}
      className="relative"
    >
      <img src={LOGO_URL} referrerPolicy="no-referrer" className="w-32 h-32 rounded-3xl border-4 border-red-600 shadow-[0_0_50px_rgba(239,68,68,0.5)] object-cover" />
      <motion.div 
        animate={{ rotate: 360 }}
        transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
        className="absolute -inset-4 border-2 border-dashed border-red-600/30 rounded-full"
      />
    </motion.div>
    <div className="flex flex-col items-center space-y-2">
      <h2 className="text-3xl font-black text-white logo-text-glow tracking-tighter">عملاق4الانيمي</h2>
      <div className="flex space-x-1">
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            animate={{ y: [0, -10, 0] }}
            transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.1 }}
            className="w-2 h-2 bg-red-600 rounded-full"
          />
        ))}
      </div>
    </div>
  </div>
);

const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<any | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [currentView, setCurrentView] = useState<View>('home');
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedMedia, setSelectedMedia] = useState<any>(null);
  const [selectedSeason, setSelectedSeason] = useState<Season | null>(null);
  const [language, setLanguage] = useState<'ar' | 'en'>('ar');
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const [showLogin, setShowLogin] = useState(false);
  const [isLogged, setIsLogged] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [cookieAccepted, setCookieAccepted] = useState(localStorage.getItem('cookie_accepted') === 'true');
  const [searchQuery, setSearchQuery] = useState("");
  const [adminName, setAdminName] = useState('يسى فرح ملك العمالقه');

  const t = useMemo(() => (translations as any)[language], [language]);

  const loginWithLinkKey = async (key: string) => {
    const q = query(collection(db, 'users'), where('linkKey', '==', key));
    const snap = await getDocs(q);
    if (!snap.empty) {
      const userData = snap.docs[0].data();
      const userId = snap.docs[0].id;
      localStorage.setItem('giant_user_id', userId);
      localStorage.setItem('giant_logged', 'true');
      window.location.reload(); // Reload to apply new user ID
      return true;
    }
    return false;
  };

  useEffect(() => {
    const currentLang = (translations as any)[language];
    document.documentElement.dir = currentLang.dir;
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    let savedId = localStorage.getItem('giant_user_id');
    if (localStorage.getItem('giant_logged') === 'true') setIsLogged(true);
    if (!savedId) { savedId = "user_" + Date.now(); localStorage.setItem('giant_user_id', savedId); }

    const unsubUser = onSnapshot(doc(db, 'users', savedId), async (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (data.isBanned) { 
          alert("أنت مطرود من هذه مملكة."); 
          setIsLogged(false); 
          localStorage.setItem('giant_logged', 'false');
          return; 
        }
        
        // Ensure linkKey exists for existing users
        if (!data.linkKey) {
          const linkKey = "GK-" + Math.random().toString(36).substring(2, 10).toUpperCase();
          await updateDoc(doc(db, 'users', savedId), { linkKey });
        }

        setUser({ id: snap.id, ...data });
        if (data.name === adminName || data.name === 'يسى فرح ملك العمالقه') setIsAdmin(true);
        else setIsAdmin(false);

        if (data.isSubscribed && data.subscriptionEndDate && Number(data.subscriptionEndDate) < Date.now()) {
          await updateDoc(doc(db, 'users', savedId), { isSubscribed: false, subscriptionEndDate: 0 });
        }
      } else {
        const linkKey = "GK-" + Math.random().toString(36).substring(2, 10).toUpperCase();
        const newUser = { id: savedId, name: 'عملاق جديد', photoUrl: LOGO_URL, isSubscribed: false, createdAt: Date.now(), dismissedNotifications: [], linkKey };
        setUser(newUser as any);
        await setDoc(doc(db, 'users', savedId), newUser);
      }
      setLoading(false);
    }, (error) => {
      console.error("Firebase Error:", error);
      setLoading(false); // Stop loading on error
    });

    const unsubSettings = onSnapshot(doc(db, 'settings', 'admin'), (snap) => {
      if (snap.exists()) {
        setAdminName(snap.data().name);
      }
    });

    onSnapshot(query(collection(db, 'videos'), orderBy('createdAt', 'desc')), s => setVideos(s.docs.map(d => ({id:d.id, ...d.data()} as any))));
    onSnapshot(query(collection(db, 'books'), orderBy('createdAt', 'desc')), s => setBooks(s.docs.map(d => ({id:d.id, ...d.data()} as any))));
    onSnapshot(query(collection(db, 'seasons'), orderBy('createdAt', 'desc')), s => setSeasons(s.docs.map(d => ({id:d.id, ...d.data()} as any))));
    onSnapshot(collection(db, 'subscription_plans'), s => setPlans(s.docs.map(d => ({id:d.id, ...d.data()} as any))));
    onSnapshot(query(collection(db, 'notifications'), orderBy('timestamp', 'desc')), s => setNotifications(s.docs.map(d => ({id:d.id, ...d.data()} as any))));
    onSnapshot(query(collection(db, 'posts'), orderBy('timestamp', 'desc')), s => setPosts(s.docs.map(d => ({id:d.id, ...d.data()} as any))));

    return () => { unsubUser(); unsubSettings(); };
  }, [adminName]);

  useEffect(() => {
    let interval: any;
    if (user?.isSubscribed && typeof user?.subscriptionEndDate === 'number' && user.subscriptionEndDate > 0) {
      interval = setInterval(() => {
        const diff = Number(user.subscriptionEndDate) - Date.now();
        if (diff <= 0) { 
          setRemainingMs(0); 
          if (interval) clearInterval(interval); 
        } else { 
          setRemainingMs(diff); 
        }
      }, 1000);
    } else { 
      setRemainingMs(0); 
    }
    return () => { if (interval) clearInterval(interval); };
  }, [user]);

  return (
    <AppContext.Provider value={{ 
      user, videos, books, seasons, plans, notifications, currentView, setView: setCurrentView, 
      isAdmin, loading, t, selectedMedia, setSelectedMedia,
      selectedSeason, setSelectedSeason,
      language, setLanguage, remainingMs, showLogin, setShowLogin, isLogged, setIsLogged, 
      posts, isMenuOpen, setIsMenuOpen, cookieAccepted, setCookieAccepted, loginWithLinkKey,
      searchQuery, setSearchQuery, adminName
    }}>
      <AnimatePresence mode="wait">
        {loading ? <LoadingGiant key="loader" /> : children}
      </AnimatePresence>
    </AppContext.Provider>
  );
};

const YourAccount = () => {
  const { t, user, isAdmin, remainingMs } = useContext(AppContext);
  const [copied, setCopied] = useState(false);

  const copyToClipboard = () => {
    navigator.clipboard.writeText(user?.linkKey || "");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const formatTime = (ms: number) => {
    const s = Math.floor(ms / 1000);
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return \`\${d}\${t.days} \${h}:\${m}:\${sec}\`;
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8 animate-fade-in pb-20 px-4">
      <div className="text-center space-y-6">
        <div className="relative inline-block">
          <img src={user?.photoUrl || LOGO_URL} referrerPolicy="no-referrer" className="w-32 h-32 sm:w-48 sm:h-48 rounded-[2rem] sm:rounded-[3rem] border-4 border-red-600 shadow-2xl object-cover mx-auto" />
          <div className="absolute -bottom-2 -right-2 bg-red-600 text-white p-2 rounded-xl shadow-lg">
            <ShieldCheck size={20} />
          </div>
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl sm:text-5xl font-black text-white logo-text-glow">{user?.name}</h2>
          <p className="text-red-500 font-black uppercase tracking-widest text-xs sm:text-sm">{isAdmin ? t.adminRank : t.userRank}</p>
        </div>
      </div>

      <div className="grid gap-4">
        <div className="bg-white/5 border border-white/10 p-6 rounded-3xl space-y-4">
          <div className="flex justify-between items-center">
            <span className="text-gray-500 font-black uppercase text-[10px]">{t.subStatus}</span>
            <span className={\`px-3 py-1 rounded-full text-[10px] font-black uppercase \${user?.isSubscribed ? 'bg-green-600/20 text-green-500' : 'bg-red-600/20 text-red-500'}\`}>
              {user?.isSubscribed ? t.active : t.expired}
            </span>
          </div>
          {user?.isSubscribed && (
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-gray-500 font-black uppercase text-[10px]">{t.subType}</span>
                <span className="text-white font-black text-sm">{user.subscriptionType}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-500 font-black uppercase text-[10px]">{t.timeLeft}</span>
                <span className="text-white font-mono text-sm">{remainingMs > 0 ? formatTime(remainingMs) : "00:00:00"}</span>
              </div>
            </div>
          )}
        </div>

        <div className="bg-white/5 border border-white/10 p-6 rounded-3xl space-y-4">
          <label className="text-gray-500 font-black uppercase text-[10px] block">{t.linkKey}</label>
          <div className="flex gap-2">
            <div className="flex-1 bg-black/40 border border-white/5 p-4 rounded-xl text-white font-mono text-xs sm:text-sm break-all flex items-center justify-center">
              {user?.linkKey}
            </div>
            <button onClick={copyToClipboard} className="bg-red-600 text-white px-4 rounded-xl hover:bg-red-700 transition-all active:scale-95">
              {copied ? <ShieldCheck size={18} /> : <ExternalLink size={18} />}
            </button>
          </div>
          <p className="text-[9px] text-gray-600 font-medium text-center leading-relaxed">
            {t.dir === 'rtl' 
              ? "استخدم هذا المفتاح للدخول إلى حسابك من أي جهاز آخر. حافظ عليه سراً!" 
              : "Use this key to access your account from any other device. Keep it secret!"}
          </p>
        </div>
      </div>
    </div>
  );
};

const FileInput = ({ label, onValueChange, placeholder, value }: { label: string, onValueChange: (val: string) => void, placeholder: string, value?: string }) => {
  const [mode, setMode] = useState<'url' | 'device'>('url');
  const fileRef = useRef<HTMLInputElement>(null);
  const fileToBase64 = useFileToBase64();

  const handleDevice = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const b64 = await fileToBase64(file as File);
      onValueChange(b64);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex justify-between items-center px-1">
        <label className="text-xs font-black uppercase text-gray-500">{label}</label>
        <div className="flex gap-2">
          <button onClick={() => setMode('url')} className={\`p-1 px-3 rounded-lg text-[9px] font-black uppercase transition-all \${mode === 'url' ? 'bg-red-600 text-white' : 'bg-white/5 text-gray-600'}\`}><Globe2 size={12} className="inline mr-1"/> URL</button>
          <button onClick={() => setMode('device')} className={\`p-1 px-3 rounded-lg text-[9px] font-black uppercase transition-all \${mode === 'device' ? 'bg-red-600 text-white' : 'bg-white/5 text-gray-600'}\`}><HardDrive size={12} className="inline mr-1"/> Device</button>
        </div>
      </div>
      {mode === 'url' ? (
        <input value={value} placeholder={placeholder} onChange={e => onValueChange(e.target.value)} className="w-full bg-white/5 border border-white/10 p-4 rounded-xl text-white outline-none focus:border-red-600 transition-all text-xs" />
      ) : (
        <div onClick={() => fileRef.current?.click()} className="w-full bg-white/5 border-2 border-dashed border-white/10 p-4 rounded-xl text-center cursor-pointer hover:border-red-600/50 transition-all text-gray-500 text-[10px]">
          {value ? "تم اختيار ملف" : "Click to Upload From Device"}
          <input type="file" ref={fileRef} className="hidden" onChange={handleDevice} />
        </div>
      )}
    </div>
  );
};

const AdminPanel = () => {
  const { t, videos, books, plans, isAdmin, posts, notifications, seasons, adminName } = useContext(AppContext);
  const [tab, setTab] = useState<'requests' | 'content' | 'plans' | 'users' | 'posts' | 'comments' | 'notifs' | 'seasons' | 'settings' | 'code'>('requests');
  const [sourceCode, setSourceCode] = useState<{ [key: string]: string }>({});
  const [loadingCode, setLoadingCode] = useState(false);

  useEffect(() => {
    if (tab === 'code' && Object.keys(sourceCode).length === 0) {
      fetchCode();
    }
  }, [tab]);

  const fetchCode = async () => {
    setLoadingCode(true);
    const files = ['App.tsx', 'firebase.ts', 'types.ts'];
    const code: { [key: string]: string } = {};
    for (const f of files) {
      try {
        const res = await fetch(\`/\${f}?raw\`);
        if (res.ok) code[f] = await res.text();
      } catch (e) {
        console.error(e);
      }
    }
    setSourceCode(code);
    setLoadingCode(false);
  };
  const [reqs, setReqs] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const fileToBase64 = useFileToBase64();
  
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [newPost, setNewPost] = useState<{title: string, content: string, images: string[], sourceUrl: string}>({ title: "", content: "", images: [], sourceUrl: "" });
  const [editingVidId, setEditingVidId] = useState<string | null>(null);
  const [newVid, setNewVid] = useState({ title: "", description: "", thumbnailUrl: "", videoUrl: "", sourceUrl: "", category: 'open' as Category, allowDownload: false });
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [newBook, setNewBook] = useState({ title: "", description: "", thumbnailUrl: "", bookUrl: "", sourceUrl: "", category: 'open' as Category, allowDownload: false });
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [newPlan, setNewPlan] = useState({ name: "", price: 0, whatsapp: "", duration: 30, unit: 'days' as DurationUnit });
  const [editingSeasonId, setEditingSeasonId] = useState<string | null>(null);
  const [newSeason, setNewSeason] = useState({ title: "", description: "", thumbnailUrl: "", category: 'open' as Category, videoIds: [] as string[] });
  const [allComments, setAllComments] = useState<any[]>([]);
  const [newAdminName, setNewAdminName] = useState(adminName);

  useEffect(() => {
    setNewAdminName(adminName);
  }, [adminName]);

  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);

  const downloadProjectFiles = async () => {
    setIsDownloading(true);
    setDownloadStatus("جاري تحضير الملفات...");
    const zip = new JSZip();
    const files = [
      { name: 'App.tsx', path: '/App.tsx' },
      { name: 'firebase.ts', path: '/firebase.ts' },
      { name: 'index.html', path: '/index.html' },
      { name: 'index.tsx', path: '/index.tsx' },
      { name: 'metadata.json', path: '/metadata.json' },
      { name: 'package.json', path: '/package.json' },
      { name: 'tsconfig.json', path: '/tsconfig.json' },
      { name: 'types.ts', path: '/types.ts' },
      { name: 'vite.config.ts', path: '/vite.config.ts' },
      { name: '.gitignore', path: '/.gitignore' },
      { name: 'netlify.toml', path: '/netlify.toml' },
      { name: '.nvmrc', path: '/.nvmrc' }
    ];
    
    let appContent = '';
    let firebaseContent = '';
    let typesContent = '';
    let indexHtmlContent = '';

    for (const file of files) {
      try {
        const response = await fetch(\`\${file.path}\${file.path.match(/\\.(tsx?|jsx?|css)$/) ? '?raw' : ''}\`);
        if (response.ok) {
          let content = await response.text();
          if (content.startsWith('export default "') && content.endsWith('"')) {
             try {
               const stringLiteral = content.replace(/^export default /, '').replace(/;$/, '');
               content = JSON.parse(stringLiteral);
             } catch (e) {
               content = content.replace(/^export default "/, '').replace(/"$/, '').replace(/\\\\n/g, '\\n').replace(/\\\\"/g, '"');
             }
          }
          
          if (file.name === 'App.tsx') appContent = content;
          if (file.name === 'firebase.ts') firebaseContent = content;
          if (file.name === 'types.ts') typesContent = content;
          if (file.name === 'index.html') indexHtmlContent = content;

          // Add source files to a 'source' directory in the zip
          zip.file(\`source/\${file.name}\`, content);
        }
      } catch (err) {
        console.error(\`Failed to fetch \${file.name}\`, err);
      }
    }

    // Create Standalone Version
    const cleanTypes = typesContent.replace(/export\\s+/g, '');
    const cleanFirebase = firebaseContent
      .replace(/import[\\s\\S]*?from\\s+["']firebase\\/.*["'];?/g, '')
      .replace(/export\\s+/g, '');
    const cleanApp = appContent
      .replace(/import[\\s\\S]*?from\\s+['"]\\.\\/.*['"];?/g, '')
      .replace(/import[\\s\\S]*?from\\s+['"]firebase\\/.*['"];?/g, '')
      .replace(/import[\\s\\S]*?from\\s+['"]lucide-react['"];?/g, '')
      .replace(/import[\\s\\S]*?from\\s+['"]framer-motion['"];?/g, '')
      .replace(/import[\\s\\S]*?from\\s+['"]clsx['"];?/g, '')
      .replace(/import[\\s\\S]*?from\\s+['"]tailwind-merge['"];?/g, '')
      .replace(/import[\\s\\S]*?from\\s+['"]jszip['"];?/g, '')
      .replace(/import[\\s\\S]*?from\\s+['"]file-saver['"];?/g, '')
      .replace(/import[\\s\\S]*?React,?\\s*\\{[\\s\\S]*?\\}\\s+from\\s+['"]react['"];?/g, '')
      .replace(/export\\s+default\\s+function\\s+App\\(\\)\\s+\\{/g, 'function App() {')
      .replace(/export\\s+const\\s+/g, 'const ')
      .replace(/export\\s+interface\\s+/g, 'interface ')
      .replace(/export\\s+type\\s+/g, 'type ');

    const standaloneHtml = \`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Anime4Giant - عملاق الانيمي</title>
    <script src="https://cdn.tailwindcss.com"><\/script>
    <script src="https://unpkg.com/@babel/standalone/babel.min.js"><\/script>
    <script type="importmap">
    {
      "imports": {
        "react": "https://esm.sh/react@18",
        "react-dom": "https://esm.sh/react-dom@18",
        "react-dom/client": "https://esm.sh/react-dom@18/client",
        "firebase/app": "https://esm.sh/firebase@10/app",
        "firebase/firestore": "https://esm.sh/firebase@10/firestore",
        "lucide-react": "https://esm.sh/lucide-react",
        "framer-motion": "https://esm.sh/framer-motion",
        "clsx": "https://esm.sh/clsx",
        "tailwind-merge": "https://esm.sh/tailwind-merge",
        "jszip": "https://esm.sh/jszip",
        "file-saver": "https://esm.sh/file-saver"
      }
    }
    <\/script>
    <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
    <style>
      body { font-family: 'Cairo', sans-serif; background-color: #050505; color: white; margin: 0; overflow-x: hidden; }
      .glass-effect { background: rgba(0, 0, 0, 0.4); backdrop-filter: blur(25px); -webkit-backdrop-filter: blur(25px); border: 1px solid rgba(255, 255, 255, 0.05); }
      .logo-text-glow { text-shadow: 0 0 10px rgba(239, 68, 68, 0.8), 0 0 20px rgba(239, 68, 68, 0.4); }
      @keyframes fade-in { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
      .animate-fade-in { animation: fade-in 0.4s ease-out forwards; }
      #error-display { display: none; position: fixed; inset: 0; background: #000; color: #ff4444; padding: 20px; font-family: monospace; z-index: 9999; overflow: auto; }
    </style>
</head>
<body>
    <div id="root"></div>
    <div id="error-display">
      <h1>خطأ في تحميل الموقع</h1>
      <p>حدث خطأ أثناء محاولة تشغيل الموقع. يرجى التأكد من أنك قمت بإضافة رابط هذا الموقع إلى <b>Authorized Domains</b> في إعدادات Firebase.</p>
      <pre id="error-details"></pre>
    </div>
    <script type="text/babel" data-type="module" data-presets="react,typescript">
        import React, { useState, useEffect, createContext, useContext, useRef, useMemo } from 'react';
        import ReactDOM from 'react-dom/client';
        import { initializeApp } from "firebase/app";
        import { getFirestore, collection, onSnapshot, query, orderBy, addDoc, doc, deleteDoc, updateDoc, limit, setDoc, where, getDocs } from "firebase/firestore";
        import * as LucideIcons from 'lucide-react';
        import { motion, AnimatePresence } from 'framer-motion';
        import { clsx } from 'clsx';
        import { twMerge } from 'tailwind-merge';
        import JSZip from 'jszip';
        import { saveAs } from 'file-saver';

        // Destructure Lucide Icons
        const { Home, Flame, MessageSquare, Lock, Settings, Trash2, X, Send, BookOpen, ChevronLeft, Bell, ShieldCheck, Play, PhoneCall, Info, Globe2, ShieldAlert, MessageCircle, ExternalLink, UserPlus, Calendar, Edit3, Newspaper, Reply, LogOut, HardDrive, Camera, Video: VideoIcon, UserCircle, Search, Download, Share2, Layers } = LucideIcons;

        // Global Constants
        const LOGO_URL = "\${LOGO_URL}";

        // Helper: cn
        function cn(...inputs) {
          return twMerge(clsx(inputs));
        }

        // Types
        \${cleanTypes}

        // Firebase
        \${cleanFirebase}

        // App
        \${cleanApp}

        // Mount
        try {
          const root = ReactDOM.createRoot(document.getElementById('root'));
          root.render(<App />);
        } catch (err) {
          console.error("Mount Error:", err);
          document.getElementById('error-display').style.display = 'block';
          document.getElementById('error-details').innerText = err.stack || err.message;
        }
    <\/script>
</body>
</html>\`;

    zip.file('dist/index.html', standaloneHtml);
    zip.file('dist/_redirects', '/* /index.html 200');
    zip.file('index.html', standaloneHtml);
    zip.file('netlify.toml', \`[build]\\n  publish = "dist"\\n\\n[[redirects]]\\n  from = "/*"\\n  to = "/index.html"\\n  status = 200\`);

    // Add README.md with instructions
    const readme = \`# Anime4Giant - عملاق الانيمي (نسخة جاهزة للرفع)

هذا الملف يحتوي على نسخة **مبنية مسبقاً (Pre-built)** وجاهزة للرفع مباشرة على Netlify أو أي استضافة أخرى.

## 🚀 كيف ترفع الموقع في ثوانٍ؟

### الخيار الأسهل (Netlify):
1. اذهب إلى [Netlify Drop](https://app.netlify.com/drop).
2. قم بسحب وإفلات هذا المجلد المضغوط (الـ ZIP) بالكامل.
3. سيقوم Netlify تلقائياً بالتعرف على مجلد \\\`dist\\\` ورفع الموقع.

### الخيار اليدوي:
1. قم بفك الضغط عن هذا الملف.
2. ارفع محتويات مجلد **\\\`dist\\\`** فقط إلى أي استضافة.
3. **هام جداً:** يجب عليك إضافة رابط موقعك الجديد إلى قائمة **"Authorized Domains"** في إعدادات Firebase الخاصة بك.

## 📂 محتويات الملف:
- **dist/**: المجلد الذي يحتوي على الموقع "المبني" والجاهز للتشغيل.
- **source/**: يحتوي على أكواد المصدر (\\\`.tsx\\\`) إذا أردت التعديل عليها مستقبلاً.

## ⚠️ تنبيه هام:
إذا ظهرت شاشة سوداء بعد الرفع، فهذا يعني أنك لم تضف رابط الموقع الجديد في Firebase.
اذهب إلى: **Firebase Console -> Authentication -> Settings -> Authorized Domains** وأضف الرابط.
\`;
    zip.file('README.md', readme);
    
    const content = await zip.generateAsync({ type: 'blob' });
    saveAs(content, 'anime4giant_project.zip');
    setIsDownloading(false);
    setDownloadStatus("تم التحميل بنجاح!");
    setTimeout(() => setDownloadStatus(null), 3000);
  };

  const saveSettings = async () => {
    if (!newAdminName) return;
    await setDoc(doc(db, 'settings', 'admin'), { name: newAdminName });
    alert(t.saveSettings);
  };

  useEffect(() => {
    if (!isAdmin) return;
    onSnapshot(query(collection(db, 'subscription_requests'), orderBy('timestamp', 'desc')), s => setReqs(s.docs.map(d => ({id:d.id, ...d.data()}))));
    onSnapshot(collection(db, 'users'), s => setUsers(s.docs.map(d => ({id:d.id, ...d.data()}))));
    onSnapshot(query(collection(db, 'comments'), orderBy('timestamp', 'desc')), s => setAllComments(s.docs.map(d => ({id:d.id, ...d.data()}))));
  }, [isAdmin]);

  const handlePostImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 30);
    const b64s = await Promise.all(files.map(f => fileToBase64(f as File)));
    setNewPost(p => ({ ...p, images: [...p.images, ...b64s].slice(0, 30) }));
  };

  const savePost = async () => {
    if (!newPost.title || !newPost.content) return;
    if (editingPostId) {
      await updateDoc(doc(db, 'posts', editingPostId), { ...newPost });
      setEditingPostId(null);
    } else {
      await addDoc(collection(db, 'posts'), { ...newPost, timestamp: Date.now(), adminName: t.adminRank });
    }
    setNewPost({ title: "", content: "", images: [], sourceUrl: "" });
    alert("تم الحفظ بنجاح!");
  };

  const saveVideo = async () => {
    if (!newVid.title || !newVid.videoUrl) return;
    if (editingVidId) {
      await updateDoc(doc(db, 'videos', editingVidId), { ...newVid });
      setEditingVidId(null);
    } else {
      await addDoc(collection(db, 'videos'), { ...newVid, createdAt: Date.now() });
    }
    setNewVid({ title: "", description: "", thumbnailUrl: "", videoUrl: "", sourceUrl: "", category: 'open', allowDownload: false });
    alert("تم الحفظ!");
  };

  const saveBook = async () => {
    if (!newBook.title || !newBook.bookUrl) return;
    if (editingBookId) {
      await updateDoc(doc(db, 'books', editingBookId), { ...newBook });
      setEditingBookId(null);
    } else {
      await addDoc(collection(db, 'books'), { ...newBook, createdAt: Date.now() });
    }
    setNewBook({ title: "", description: "", thumbnailUrl: "", bookUrl: "", sourceUrl: "", category: 'open', allowDownload: false });
    alert("تم الحفظ!");
  };

  const savePlan = async () => {
    if (!newPlan.name || !newPlan.price) return;
    if (editingPlanId) {
      await updateDoc(doc(db, 'subscription_plans', editingPlanId), { ...newPlan });
      setEditingPlanId(null);
    } else {
      await addDoc(collection(db, 'subscription_plans'), { ...newPlan, createdAt: Date.now() });
    }
    setNewPlan({ name: "", price: 0, whatsapp: "", duration: 30, unit: 'days' });
    alert("تم الحفظ!");
  };

  const saveSeason = async () => {
    if (!newSeason.title || !newSeason.thumbnailUrl) return;
    if (editingSeasonId) {
      await updateDoc(doc(db, 'seasons', editingSeasonId), { ...newSeason });
      setEditingSeasonId(null);
    } else {
      await addDoc(collection(db, 'seasons'), { ...newSeason, createdAt: Date.now() });
    }
    setNewSeason({ title: "", description: "", thumbnailUrl: "", category: 'open', videoIds: [] });
    alert("تم حفظ الموسم!");
  };

  const approveUser = async (req: any) => {
    const plan = plans.find((p: any) => p.name === req.planType);
    if (!plan) return;
    let end = Date.now();
    const mult = plan.unit === 'months' ? 2592000000 : plan.unit === 'days' ? 86400000 : plan.unit === 'hours' ? 3600000 : 60000;
    end += plan.duration * mult;
    await updateDoc(doc(db, 'users', req.userId), { isSubscribed: true, subscriptionType: plan.name, subscriptionEndDate: end });
    await deleteDoc(doc(db, 'subscription_requests', req.id));
    await addDoc(collection(db, 'notifications'), { title: "تفعيل العملاق!", message: \`تم تفعيل باقة \${plan.name} بنجاح. استمتع يا بطل!\`, targetId: "home", targetType: "post", timestamp: Date.now() });
  };

  if (!isAdmin) return <div className="h-60 flex items-center justify-center font-black text-red-600 uppercase tracking-widest animate-shake">God Mode Required</div>;

  return (
    <div className="max-w-7xl mx-auto space-y-12 pb-32 pt-4 px-2 animate-fade-in">
      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-9 gap-2">
        {(['requests', 'content', 'seasons', 'plans', 'posts', 'users', 'comments', 'notifs', 'settings', 'code'] as const).map(k => (
          <button key={k} onClick={() => setTab(k)} className={\`py-3 px-1 rounded-xl font-black text-[9px] uppercase transition-all duration-300 border border-white/10 \${tab === k ? 'bg-red-600 text-white shadow-lg border-red-500 scale-105' : 'bg-black/20 text-gray-500 hover:bg-white/5'}\`}>
            {k === 'requests' && <PhoneCall size={12} className="inline mb-1 block mx-auto"/>}
            {k === 'content' && <VideoIcon size={12} className="inline mb-1 block mx-auto"/>}
            {k === 'plans' && <ShieldCheck size={12} className="inline mb-1 block mx-auto"/>}
            {k === 'users' && <UserCircle size={12} className="inline mb-1 block mx-auto"/>}
            {k === 'posts' && <Newspaper size={12} className="inline mb-1 block mx-auto"/>}
            {k === 'comments' && <MessageSquare size={12} className="inline mb-1 block mx-auto"/>}
            {k === 'notifs' && <Bell size={12} className="inline mb-1 block mx-auto"/>}
            {k === 'seasons' && <Layers size={12} className="inline mb-1 block mx-auto"/>}
            {k === 'settings' && <Settings size={12} className="inline mb-1 block mx-auto"/>}
            {k === 'code' && <Edit3 size={12} className="inline mb-1 block mx-auto"/>}
            {t[\`\${k}Tab\`] || k}
          </button>
        ))}
      </div>

      {tab === 'requests' && (
        <div className="grid gap-4">
          <h2 className="text-xl font-black uppercase text-white mb-4 border-r-4 border-red-600 pr-4">{t.requestsTab}</h2>
          {reqs.length === 0 ? (
            <div className="p-10 text-center opacity-30 font-black text-xs uppercase">{t.noRequests}</div>
          ) : reqs.map(r => (
            <div key={r.id} className="bg-white/5 border border-white/10 p-5 rounded-3xl flex flex-col sm:flex-row justify-between items-center gap-4">
              <div className="text-center sm:text-right">
                <p className="font-black text-white text-lg">{r.userName}</p>
                <p className="text-red-500 text-[10px] font-black uppercase">{r.planType}</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => approveUser(r)} className="bg-green-600 px-6 py-2 rounded-xl text-[10px] font-black uppercase shadow-lg">موافقة</button>
                <button onClick={() => deleteDoc(doc(db, 'subscription_requests', r.id))} className="bg-red-600/20 text-red-600 border border-red-600/30 px-6 py-2 rounded-xl text-[10px] font-black uppercase">رفض</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'users' && (
        <div className="grid gap-4">
          <h2 className="text-xl font-black uppercase text-white mb-4 border-r-4 border-red-600 pr-4">{t.usersTab}</h2>
          {users.map(u => (
            <div key={u.id} className="bg-black/40 backdrop-blur-xl p-5 rounded-[2rem] border border-white/5 flex flex-col sm:flex-row items-center justify-between gap-4 group hover:border-red-600/30 transition-all shadow-xl">
              <div className="flex items-center gap-4">
                <img src={u.photoUrl} className="w-12 h-12 rounded-xl border-2 border-red-600/20 object-cover" />
                <div>
                  <h4 className="font-black text-white text-base">{u.name}</h4>
                  <p className="text-[9px] text-red-500 uppercase">{u.isSubscribed ? \`\${u.subscriptionType}\` : t.free}</p>
                </div>
              </div>
              <div className="flex gap-2 flex-wrap justify-center">
                <button onClick={() => updateDoc(doc(db, 'users', u.id), { isMuted: !u.isMuted })} className={\`p-2 px-4 rounded-lg text-[9px] font-black uppercase transition-all \${u.isMuted ? 'bg-gray-600 text-white' : 'bg-yellow-600/20 text-yellow-600 border border-yellow-600/30'}\`}>
                   {u.isMuted ? t.unmute : t.mute}
                </button>
                <button onClick={() => updateDoc(doc(db, 'users', u.id), { isBanned: !u.isBanned })} className={\`p-2 px-4 rounded-lg text-[9px] font-black uppercase transition-all \${u.isBanned ? 'bg-white/5 text-green-500' : 'bg-red-600/20 text-red-600 border border-red-600/30'}\`}>
                   {u.isBanned ? t.unban : t.ban}
                </button>
                <button onClick={() => deleteDoc(doc(db, 'users', u.id))} className="bg-white/5 p-2 rounded-lg text-gray-500 hover:text-red-600 transition-all">
                   <Trash2 size={16}/>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'content' && (
        <div className="space-y-16">
          <div className="grid md:grid-cols-2 gap-10">
            <div className="glass-effect p-6 sm:p-8 rounded-[2.5rem] space-y-6">
              <h3 className="text-xl font-black text-white flex items-center gap-3 border-b border-white/10 pb-4"><VideoIcon className="text-red-600"/> {editingVidId ? "تعديل فيديو" : "إضافة فيديو جديد"}</h3>
              <input placeholder="العنوان" value={newVid.title} onChange={e => setNewVid({...newVid, title: e.target.value})} className="w-full bg-white/5 border border-white/10 p-3 rounded-xl text-white text-xs outline-none" />
              <textarea placeholder="الوصف" value={newVid.description} onChange={e => setNewVid({...newVid, description: e.target.value})} className="w-full bg-white/5 border border-white/10 p-3 rounded-xl h-20 text-white text-xs outline-none" />
              <FileInput label="الفيديو (YouTube/External)" placeholder="رابط الفيديو" value={newVid.videoUrl} onValueChange={(val) => setNewVid({...newVid, videoUrl: val})} />
              <FileInput label="الصورة المصغرة" placeholder="رابط الصورة" value={newVid.thumbnailUrl} onValueChange={(val) => setNewVid({...newVid, thumbnailUrl: val})} />
              <input placeholder={t.sourceUrl} value={newVid.sourceUrl} onChange={e => setNewVid({...newVid, sourceUrl: e.target.value})} className="w-full bg-white/5 border border-white/10 p-3 rounded-xl text-white text-xs" />
              <select value={newVid.category} onChange={e => setNewVid({...newVid, category: e.target.value as any})} className="w-full bg-black border border-white/10 p-3 rounded-xl text-white text-xs">
                <option value="open">متاح للجميع</option>
                <option value="super">خاص بالنخبة</option>
              </select>
              <div className="flex items-center gap-2 px-2">
                <input type="checkbox" checked={newVid.allowDownload} onChange={e => setNewVid({...newVid, allowDownload: e.target.checked})} className="accent-red-600" />
                <span className="text-xs text-gray-400">{t.allowDownload}</span>
              </div>
              <div className="flex gap-2">
                <button onClick={saveVideo} className="flex-1 bg-red-600 py-3 rounded-xl font-black uppercase text-[10px] shadow-lg shadow-red-600/20 text-white">{editingVidId ? "حفظ التعديلات" : "إضافة فيديو"}</button>
                {editingVidId && <button onClick={() => { setEditingVidId(null); setNewVid({ title: "", description: "", thumbnailUrl: "", videoUrl: "", sourceUrl: "", category: 'open', allowDownload: false }); }} className="bg-white/10 px-4 rounded-xl text-[10px] font-black uppercase text-white">إلغاء</button>}
              </div>
            </div>
            <div className="glass-effect p-6 sm:p-8 rounded-[2.5rem] space-y-6">
              <h3 className="text-xl font-black text-white flex items-center gap-3 border-b border-white/10 pb-4"><BookOpen className="text-red-600"/> {editingBookId ? "تعديل رواية" : "إضافة رواية جديدة"}</h3>
              <input placeholder="العنوان" value={newBook.title} onChange={e => setNewBook({...newBook, title: e.target.value})} className="w-full bg-white/5 border border-white/10 p-3 rounded-xl text-white text-xs outline-none" />
              <textarea placeholder="الوصف" value={newBook.description} onChange={e => setNewBook({...newBook, description: e.target.value})} className="w-full bg-white/5 border border-white/10 p-3 rounded-xl h-20 text-white text-xs outline-none" />
              <FileInput label="الرواية (Google Drive/PDF)" placeholder="رابط الرواية" value={newBook.bookUrl} onValueChange={(val) => setNewBook({...newBook, bookUrl: val})} />
              <FileInput label="الصورة المصغرة" placeholder="رابط الصورة" value={newBook.thumbnailUrl} onValueChange={(val) => setNewBook({...newBook, thumbnailUrl: val})} />
              <input placeholder={t.sourceUrl} value={newBook.sourceUrl} onChange={e => setNewBook({...newBook, sourceUrl: e.target.value})} className="w-full bg-white/5 border border-white/10 p-3 rounded-xl text-white text-xs" />
              <select value={newBook.category} onChange={e => setNewBook({...newBook, category: e.target.value as any})} className="w-full bg-black border border-white/10 p-3 rounded-xl text-white text-xs">
                <option value="open">متاح للجميع</option>
                <option value="super">خاص بالنخبة</option>
              </select>
              <div className="flex items-center gap-2 px-2">
                <input type="checkbox" checked={newBook.allowDownload} onChange={e => setNewBook({...newBook, allowDownload: e.target.checked})} className="accent-red-600" />
                <span className="text-xs text-gray-400">{t.allowDownload}</span>
              </div>
              <div className="flex gap-2">
                <button onClick={saveBook} className="flex-1 bg-red-600 py-3 rounded-xl font-black uppercase text-[10px] shadow-lg shadow-red-600/20 text-white">{editingBookId ? "حفظ التعديلات" : "إضافة رواية"}</button>
                {editingBookId && <button onClick={() => { setEditingBookId(null); setNewBook({ title: "", description: "", thumbnailUrl: "", bookUrl: "", sourceUrl: "", category: 'open', allowDownload: false }); }} className="bg-white/10 px-4 rounded-xl text-[10px] font-black uppercase text-white">إلغاء</button>}
              </div>
            </div>
          </div>
          <div className="space-y-8">
            <h3 className="text-xl font-black uppercase border-r-4 border-red-600 pr-4 text-white">إدارة المحتوى الحالي</h3>
            <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[...videos, ...books].map((item: any) => (
                <div key={item.id} className="bg-white/5 border border-white/10 p-4 rounded-2xl flex flex-col justify-between group">
                  <div className="flex items-center gap-3 overflow-hidden mb-3">
                    <img src={item.thumbnailUrl || LOGO_URL} className="w-10 h-10 rounded-lg object-cover border border-white/10" />
                    <span className="text-[10px] font-black text-white truncate">{item.title}</span>
                  </div>
                  <div className="flex gap-1 justify-end">
                    <button onClick={() => {
                      if ('videoUrl' in item) {
                        setEditingVidId(item.id);
                        setNewVid({...item});
                      } else {
                        setEditingBookId(item.id);
                        setNewBook({...item});
                      }
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }} className="p-2 text-blue-500 hover:bg-blue-500/10 rounded-lg transition-colors"><Edit3 size={14}/></button>
                    <button onClick={() => deleteDoc(doc(db, 'videoUrl' in item ? 'videos' : 'books', item.id))} className="p-2 text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"><Trash2 size={14}/></button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'posts' && (
        <div className="space-y-12">
           <div className="bg-black/40 backdrop-blur-3xl p-6 sm:p-10 rounded-[2.5rem] sm:rounded-[4rem] border border-white/5 space-y-6">
              <h3 className="text-2xl font-black text-white flex items-center gap-3"><Newspaper className="text-red-600"/> {editingPostId ? "تعديل منشور" : "نشر تحديث للعمالقة"}</h3>
              <input placeholder="العنوان" value={newPost.title} onChange={e => setNewPost({...newPost, title: e.target.value})} className="w-full bg-white/5 border border-white/10 p-4 rounded-xl text-white outline-none font-bold text-sm" />
              <textarea placeholder="المحتوى" value={newPost.content} onChange={e => setNewPost({...newPost, content: e.target.value})} className="w-full bg-white/5 border border-white/10 p-4 rounded-xl text-white outline-none h-40 text-sm" />
              <div className="space-y-4">
                 <div className="flex justify-between items-center">
                    <span className="text-[10px] font-black uppercase text-gray-500">الصور (حتى 30 صورة)</span>
                    <button onClick={() => setNewPost({...newPost, images: []})} className="text-[9px] text-red-500 font-black uppercase underline">إعادة تعيين</button>
                 </div>
                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                       <p className="text-[9px] text-gray-600 uppercase font-black">رفع من الجهاز</p>
                       <input type="file" multiple accept="image/*" onChange={handlePostImages} className="w-full text-[10px] text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-[9px] file:font-black file:bg-red-600 file:text-white" />
                    </div>
                    <div className="space-y-2">
                       <p className="text-[9px] text-gray-600 uppercase font-black">رابط صورة خارجي</p>
                       <div className="flex gap-2">
                          <input id="post-url-img-admin" placeholder="رابط URL" className="flex-1 bg-white/5 border border-white/10 p-2 rounded-xl text-[10px] text-white" />
                          <button onClick={() => { 
                            const input = document.getElementById('post-url-img-admin') as HTMLInputElement;
                            if(input.value) setNewPost(p => ({...p, images: [...p.images, input.value].slice(0, 30)}));
                            input.value = "";
                          }} className="bg-red-600 p-2 px-4 rounded-xl text-xs text-white shadow-lg">+</button>
                       </div>
                    </div>
                 </div>
                 <div className="flex gap-2 overflow-x-auto pb-4 scrollbar-hide">
                    {newPost.images.map((img, i) => (
                      <div key={i} className="w-16 h-16 shrink-0 rounded-lg overflow-hidden border border-white/10 relative group">
                        <img src={img} className="w-full h-full object-cover" />
                        <button onClick={() => setNewPost(p => ({...p, images: p.images.filter((_, idx) => idx !== i)}))} className="absolute inset-0 bg-red-600/80 items-center justify-center hidden group-hover:flex"><X size={12}/></button>
                      </div>
                    ))}
                 </div>
              </div>
              <input placeholder={t.sourceUrl} value={newPost.sourceUrl} onChange={e => setNewPost({...newPost, sourceUrl: e.target.value})} className="w-full bg-white/5 border border-white/10 p-4 rounded-xl text-white outline-none text-xs" />
              <div className="flex gap-3">
                <button onClick={savePost} className="flex-1 bg-red-600 py-4 rounded-2xl font-black uppercase text-xs tracking-widest shadow-2xl shadow-red-600/20 text-white">{editingPostId ? "حفظ التعديلات" : "نشر للعمالقة"}</button>
                {editingPostId && <button onClick={() => { setEditingPostId(null); setNewPost({ title: "", content: "", images: [], sourceUrl: "" }); }} className="bg-white/10 px-6 rounded-2xl font-black text-xs uppercase text-white">إلغاء</button>}
              </div>
           </div>
           <div className="space-y-6">
              <h3 className="text-xl font-black uppercase border-r-4 border-red-600 pr-4 text-white">إدارة المنشورات السابقة</h3>
              <div className="grid gap-4">
                {posts.map(p => (
                  <div key={p.id} className="bg-white/5 border border-white/10 p-4 rounded-3xl flex items-center justify-between gap-4 group">
                    <div className="flex items-center gap-4 overflow-hidden">
                      {p.images[0] && <img src={p.images[0]} className="w-14 h-14 rounded-xl object-cover border border-white/10" />}
                      <div className="overflow-hidden">
                        <p className="font-black text-white text-sm truncate">{p.title}</p>
                        <p className="text-[9px] text-gray-500 font-black uppercase">{new Date(p.timestamp).toLocaleDateString()}</p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => { setEditingPostId(p.id); setNewPost({...p}); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="p-3 bg-blue-500/10 text-blue-500 rounded-xl hover:bg-blue-500 hover:text-white transition-all"><Edit3 size={16}/></button>
                      <button onClick={() => deleteDoc(doc(db, 'posts', p.id))} className="p-3 bg-red-600/10 text-red-600 rounded-xl hover:bg-red-600 hover:text-white transition-all"><Trash2 size={16}/></button>
                    </div>
                  </div>
                ))}
              </div>
           </div>
        </div>
      )}

      {tab === 'plans' && (
        <div className="space-y-12">
           <div className="bg-white/5 p-6 sm:p-10 rounded-[2.5rem] border border-white/10 space-y-6">
              <h3 className="text-xl font-black uppercase border-b border-white/10 pb-4 text-white">{editingPlanId ? "تعديل باقة" : "إضافة باقة جديدة"}</h3>
              <div className="grid sm:grid-cols-2 gap-4">
                <input placeholder="اسم الباقة" value={newPlan.name} onChange={e => setNewPlan({...newPlan, name: e.target.value})} className="bg-black/40 border border-white/10 p-4 rounded-xl text-white text-xs outline-none" />
                <input placeholder="السعر" type="number" value={newPlan.price} onChange={e => setNewPlan({...newPlan, price: Number(e.target.value)})} className="bg-black/40 border border-white/10 p-4 rounded-xl text-white text-xs outline-none" />
                <input placeholder="المدة (رقم)" type="number" value={newPlan.duration} onChange={e => setNewPlan({...newPlan, duration: Number(e.target.value)})} className="bg-black/40 border border-white/10 p-4 rounded-xl text-white text-xs outline-none" />
                <select value={newPlan.unit} onChange={e => setNewPlan({...newPlan, unit: e.target.value as any})} className="bg-black/40 border border-white/10 p-4 rounded-xl text-white text-xs">
                   <option value="minutes">دقائق</option>
                   <option value="hours">ساعات</option>
                   <option value="days">أيام</option>
                   <option value="months">أشهر</option>
                </select>
              </div>
              <input placeholder="رقم واتساب الدفع" value={newPlan.whatsapp} onChange={e => setNewPlan({...newPlan, whatsapp: e.target.value})} className="w-full bg-black/40 border border-white/10 p-4 rounded-xl text-white text-xs outline-none" />
              <div className="flex gap-2">
                <button onClick={savePlan} className="flex-1 bg-red-600 p-4 rounded-xl font-black uppercase text-xs shadow-xl text-white">{editingPlanId ? "حفظ التعديلات" : "حفظ الباقة"}</button>
                {editingPlanId && <button onClick={() => { setEditingPlanId(null); setNewPlan({ name: "", price: 0, whatsapp: "", duration: 30, unit: 'days' }); }} className="bg-white/10 px-6 rounded-xl font-black text-xs uppercase text-white">إلغاء</button>}
              </div>
           </div>
           <div className="space-y-6">
              <h3 className="text-xl font-black uppercase border-r-4 border-red-600 pr-4 text-white">إدارة الباقات الحالية</h3>
              <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {plans.map(p => (
                  <div key={p.id} className="bg-white/5 border border-white/10 p-5 rounded-3xl flex flex-col justify-between gap-4 group">
                    <div className="overflow-hidden">
                      <p className="font-black text-white text-sm truncate">{p.name}</p>
                      <p className="text-red-500 text-[9px] font-black uppercase">{p.price} {t.le} / {p.duration} {t[p.unit] || p.unit}</p>
                    </div>
                    <div className="flex gap-1 justify-end">
                      <button onClick={() => { setEditingPlanId(p.id); setNewPlan({...p}); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="p-2 text-blue-500 hover:bg-blue-500/10 rounded-lg transition-all"><Edit3 size={16}/></button>
                      <button onClick={() => deleteDoc(doc(db, 'subscription_plans', p.id))} className="p-2 text-red-500 hover:bg-red-500/10 rounded-lg transition-all"><Trash2 size={16}/></button>
                    </div>
                  </div>
                ))}
              </div>
           </div>
        </div>
      )}

      {tab === 'seasons' && (
        <div className="space-y-12">
           <div className="glass-effect p-6 sm:p-10 rounded-[2.5rem] border border-white/10 space-y-6">
              <h3 className="text-xl font-black text-white flex items-center gap-3 border-b border-white/10 pb-4"><Layers className="text-red-600"/> {editingSeasonId ? "تعديل موسم" : "إضافة موسم جديد"}</h3>
              <input placeholder={t.seasonName} value={newSeason.title} onChange={e => setNewSeason({...newSeason, title: e.target.value})} className="w-full bg-white/5 border border-white/10 p-3 rounded-xl text-white text-xs outline-none" />
              <textarea placeholder={t.seasonDesc} value={newSeason.description} onChange={e => setNewSeason({...newSeason, description: e.target.value})} className="w-full bg-white/5 border border-white/10 p-3 rounded-xl h-20 text-white text-xs outline-none" />
              <FileInput label={t.seasonCover} placeholder="رابط الصورة" value={newSeason.thumbnailUrl} onValueChange={(val) => setNewSeason({...newSeason, thumbnailUrl: val})} />
              <select value={newSeason.category} onChange={e => setNewSeason({...newSeason, category: e.target.value as any})} className="w-full bg-black border border-white/10 p-3 rounded-xl text-white text-xs">
                <option value="open">متاح للجميع</option>
                <option value="super">خاص بالنخبة</option>
              </select>
              <div className="space-y-2">
                <label className="text-xs font-black uppercase text-gray-500 px-2">{t.selectVideos}</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-40 overflow-y-auto p-2 bg-black/40 rounded-xl border border-white/5 scrollbar-hide">
                  {videos.map(v => (
                    <div key={v.id} onClick={() => {
                      const ids = newSeason.videoIds.includes(v.id) ? newSeason.videoIds.filter(id => id !== v.id) : [...newSeason.videoIds, v.id];
                      setNewSeason({...newSeason, videoIds: ids});
                    }} className={\`p-2 rounded-lg text-[9px] font-black cursor-pointer transition-all border \${newSeason.videoIds.includes(v.id) ? 'bg-red-600 border-red-500 text-white' : 'bg-white/5 border-white/10 text-gray-500'}\`}>
                      {v.title}
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={saveSeason} className="flex-1 bg-red-600 py-3 rounded-xl font-black uppercase text-[10px] shadow-lg shadow-red-600/20 text-white">{editingSeasonId ? "حفظ التعديلات" : "إضافة موسم"}</button>
                {editingSeasonId && <button onClick={() => { setEditingSeasonId(null); setNewSeason({ title: "", description: "", thumbnailUrl: "", category: 'open', videoIds: [] }); }} className="bg-white/10 px-4 rounded-xl text-[10px] font-black uppercase text-white">إلغاء</button>}
              </div>
           </div>
           <div className="space-y-6">
              <h3 className="text-xl font-black uppercase border-r-4 border-red-600 pr-4 text-white">إدارة المواسم الحالية</h3>
              <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {seasons.map(s => (
                  <div key={s.id} className="bg-white/5 border border-white/10 p-5 rounded-3xl flex flex-col justify-between gap-4 group">
                    <div className="flex items-center gap-3 overflow-hidden">
                      <img src={s.thumbnailUrl || LOGO_URL} className="w-10 h-10 rounded-lg object-cover border border-white/10" />
                      <div className="overflow-hidden">
                        <p className="font-black text-white text-sm truncate">{s.title}</p>
                        <p className="text-red-500 text-[9px] font-black uppercase">{s.videoIds.length} فيديو</p>
                      </div>
                    </div>
                    <div className="flex gap-1 justify-end">
                      <button onClick={() => { setEditingSeasonId(s.id); setNewSeason({...s}); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="p-2 text-blue-500 hover:bg-blue-500/10 rounded-lg transition-all"><Edit3 size={16}/></button>
                      <button onClick={() => deleteDoc(doc(db, 'seasons', s.id))} className="p-2 text-red-500 hover:bg-red-500/10 rounded-lg transition-all"><Trash2 size={16}/></button>
                    </div>
                  </div>
                ))}
              </div>
           </div>
        </div>
      )}
      {tab === 'settings' && (
        <div className="space-y-12">
           <div className="glass-effect p-6 sm:p-10 rounded-[2.5rem] border border-white/10 space-y-6">
              <h3 className="text-xl font-black text-white flex items-center gap-3 border-b border-white/10 pb-4"><Settings className="text-red-600"/> {t.settingsTab}</h3>
              <div className="space-y-2">
                <label className="text-xs font-black uppercase text-gray-500 px-2">{t.adminNameLabel}</label>
                <input placeholder={t.adminNameLabel} value={newAdminName} onChange={e => setNewAdminName(e.target.value)} className="w-full bg-white/5 border border-white/10 p-3 rounded-xl text-white text-xs outline-none" />
              </div>
              <button onClick={saveSettings} className="w-full bg-red-600 py-3 rounded-xl font-black uppercase text-[10px] shadow-lg shadow-red-600/20 text-white">{t.saveSettings}</button>
              
              <div className="pt-6 border-t border-white/10 space-y-4">
                <button 
                  onClick={downloadProjectFiles} 
                  disabled={isDownloading}
                  className={cn(
                    "w-full py-4 rounded-xl font-black uppercase text-xs flex items-center justify-center gap-2 transition-all text-white",
                    isDownloading ? "bg-white/10 opacity-50 cursor-not-allowed" : "bg-white/5 border border-white/10 hover:bg-white/10"
                  )}
                >
                  <Download size={18} className={cn("text-red-600", isDownloading && "animate-bounce")} />
                  {isDownloading ? "جاري التحميل..." : t.downloadProject}
                </button>
                {downloadStatus && (
                  <p className="text-center text-[10px] font-black text-red-500 animate-pulse">{downloadStatus}</p>
                )}
                
                <button 
                  onClick={() => {
                    localStorage.clear();
                    window.location.reload();
                  }}
                  className="w-full bg-red-600/10 border border-red-600/20 py-3 rounded-xl font-black uppercase text-[10px] text-red-500 hover:bg-red-600/20 transition-all"
                >
                  <ShieldAlert size={14} className="inline mr-2" />
                  حل مشكلة الشاشة السوداء (إعادة ضبط)
                </button>
              </div>
           </div>
        </div>
      )}

      {tab === 'code' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-black uppercase text-white border-r-4 border-red-600 pr-4">خانة الكود (المصادر)</h2>
            <button onClick={fetchCode} className="p-2 bg-white/5 rounded-lg text-gray-400 hover:text-white transition-all"><Reply size={16} className="rotate-180"/></button>
          </div>
          
          {loadingCode ? (
            <div className="p-20 text-center animate-pulse font-black text-xs uppercase opacity-30">جاري جلب الكود...</div>
          ) : (
            <div className="space-y-8">
              {Object.entries(sourceCode).map(([name, code]) => (
                <div key={name} className="glass-effect rounded-3xl border border-white/10 overflow-hidden">
                  <div className="bg-white/5 p-4 border-b border-white/10 flex justify-between items-center">
                    <span className="text-[10px] font-black uppercase text-red-500">{name}</span>
                    <button 
                      onClick={() => {
                        navigator.clipboard.writeText(code);
                        alert("تم نسخ الكود!");
                      }}
                      className="text-[9px] font-black uppercase bg-red-600/10 text-red-500 px-3 py-1 rounded-full hover:bg-red-600/20 transition-all"
                    >
                      نسخ الكود
                    </button>
                  </div>
                  <pre className="p-6 text-[10px] text-gray-400 overflow-x-auto font-mono leading-relaxed max-h-[400px]">
                    {code}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {tab === 'comments' && (
        <div className="grid gap-4">
          <h2 className="text-xl font-black uppercase text-white mb-4 border-r-4 border-red-600 pr-4">{t.commentsTab}</h2>
          {allComments.length === 0 ? (
            <div className="p-10 text-center opacity-30 font-black text-xs uppercase">لا توجد تعليقات حالياً</div>
          ) : allComments.map(c => (
            <div key={c.id} className="bg-white/5 border border-white/10 p-4 rounded-2xl flex justify-between items-center gap-4">
              <div className="flex items-center gap-3">
                <img src={c.userPhoto} className="w-10 h-10 rounded-lg object-cover" />
                <div>
                  <p className="text-white font-bold text-xs">{c.userName}: <span className="font-normal text-gray-300">{c.text}</span></p>
                  <p className="text-[8px] text-red-500 uppercase">في: {c.mediaTitle}</p>
                </div>
              </div>
              <button onClick={() => deleteDoc(doc(db, 'comments', c.id))} className="text-red-500 p-2 hover:bg-red-500/10 rounded-lg transition-all"><Trash2 size={16}/></button>
            </div>
          ))}
        </div>
      )}

      {tab === 'notifs' && (
        <div className="grid gap-4">
          <h2 className="text-xl font-black uppercase text-white mb-4 border-r-4 border-red-600 pr-4">إدارة التنبيهات</h2>
          {notifications.map(n => (
            <div key={n.id} className="bg-white/5 border border-white/10 p-4 rounded-2xl flex justify-between items-center gap-4">
              <div>
                <p className="text-white font-bold text-sm">{n.title}</p>
                <p className="text-gray-400 text-xs">{n.message}</p>
              </div>
              <button onClick={() => deleteDoc(doc(db, 'notifications', n.id))} className="text-red-500 p-2 hover:bg-red-500/10 rounded-lg transition-all"><Trash2 size={16}/></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const SearchView = () => {
  const { t, videos, books, seasons, posts, plans, searchQuery, setSearchQuery, setSelectedMedia, setView, setSelectedSeason } = useContext(AppContext);

  const filteredVideos = videos.filter(v => v.title.toLowerCase().includes(searchQuery.toLowerCase()) || v.description.toLowerCase().includes(searchQuery.toLowerCase()));
  const filteredBooks = books.filter(b => b.title.toLowerCase().includes(searchQuery.toLowerCase()) || b.description.toLowerCase().includes(searchQuery.toLowerCase()));
  const filteredSeasons = seasons.filter(s => s.title.toLowerCase().includes(searchQuery.toLowerCase()) || s.description.toLowerCase().includes(searchQuery.toLowerCase()));
  const filteredPosts = posts.filter(p => p.title.toLowerCase().includes(searchQuery.toLowerCase()) || p.content.toLowerCase().includes(searchQuery.toLowerCase()));
  const filteredPlans = plans.filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase()));

  const hasResults = filteredVideos.length > 0 || filteredBooks.length > 0 || filteredSeasons.length > 0 || filteredPosts.length > 0 || filteredPlans.length > 0;

  return (
    <div className="max-w-7xl mx-auto space-y-12 pb-32 pt-4 px-2 animate-fade-in">
      <div className="glass-effect p-6 sm:p-10 rounded-[2.5rem] border border-white/10 space-y-6">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={20} />
          <input 
            autoFocus
            placeholder={t.searchPlaceholder} 
            value={searchQuery} 
            onChange={e => setSearchQuery(e.target.value)} 
            className="w-full bg-white/5 border border-white/10 p-4 pl-12 rounded-2xl text-white text-sm outline-none focus:border-red-600 transition-all"
          />
        </div>
      </div>

      {searchQuery && (
        <div className="space-y-16">
          {!hasResults && (
            <div className="text-center py-20 space-y-4">
              <Search size={60} className="text-gray-700 mx-auto" />
              <p className="text-gray-500 font-black">{t.noResults}</p>
            </div>
          )}

          {filteredSeasons.length > 0 && (
            <div className="space-y-6">
              <h3 className="text-xl font-black uppercase border-r-4 border-red-600 pr-4 text-white">{t.seasons}</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {filteredSeasons.map(s => (
                  <div key={s.id} onClick={() => { setSelectedSeason(s); setView('season-view'); }} className="group cursor-pointer space-y-3">
                    <div className="aspect-[3/4] rounded-[2rem] overflow-hidden border border-white/10 relative shadow-2xl transition-all duration-500 group-hover:scale-[1.02] group-hover:border-red-600/50">
                      <img src={s.thumbnailUrl} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" referrerPolicy="no-referrer" loading="lazy" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent opacity-80 group-hover:opacity-100 transition-opacity"></div>
                      <div className="absolute bottom-4 right-4 left-4">
                        <p className="text-white font-black text-xs sm:text-sm line-clamp-2 leading-tight">{s.title}</p>
                        <div className="flex items-center gap-2 mt-2">
                           <span className="text-[8px] font-black uppercase px-2 py-0.5 rounded-full bg-red-600 text-white">{s.videoIds.length} {t.videos}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {filteredVideos.length > 0 && (
            <div className="space-y-6">
              <h3 className="text-xl font-black uppercase border-r-4 border-red-600 pr-4 text-white">{t.freeVideos}</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {filteredVideos.map(v => (
                  <div key={v.id} onClick={() => { setSelectedMedia(v); setView('home'); window.scrollTo({top:0, behavior:'smooth'}); }} className="group cursor-pointer space-y-3">
                    <div className="aspect-video rounded-2xl overflow-hidden border border-white/10 relative shadow-2xl transition-all duration-500 group-hover:scale-[1.02] group-hover:border-red-600/50">
                      <img src={v.thumbnailUrl} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" referrerPolicy="no-referrer" loading="lazy" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent opacity-60"></div>
                      <div className="absolute bottom-3 right-3 left-3">
                        <p className="text-white font-black text-[10px] sm:text-xs line-clamp-1">{v.title}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {filteredBooks.length > 0 && (
            <div className="space-y-6">
              <h3 className="text-xl font-black uppercase border-r-4 border-red-600 pr-4 text-white">{t.novels}</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {filteredBooks.map(b => (
                  <div key={b.id} onClick={() => { setSelectedMedia(b); setView('novels'); window.scrollTo({top:0, behavior:'smooth'}); }} className="group cursor-pointer space-y-3">
                    <div className="aspect-[3/4] rounded-2xl overflow-hidden border border-white/10 relative shadow-2xl transition-all duration-500 group-hover:scale-[1.02] group-hover:border-red-600/50">
                      <img src={b.thumbnailUrl} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" referrerPolicy="no-referrer" loading="lazy" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent opacity-80"></div>
                      <div className="absolute bottom-3 right-3 left-3">
                        <p className="text-white font-black text-[10px] sm:text-xs line-clamp-2 leading-tight">{b.title}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const SeasonView = () => {
  const { t, selectedSeason, videos, setSelectedMedia, setView } = useContext(AppContext);
  if (!selectedSeason) return null;

  const seasonVideos = videos.filter(v => selectedSeason.videoIds.includes(v.id));

  return (
    <div className="max-w-7xl mx-auto space-y-12 pb-32 pt-4 px-2 animate-fade-in">
       <div className="relative h-[40vh] sm:h-[60vh] rounded-[3rem] sm:rounded-[5rem] overflow-hidden border-2 border-white/10 shadow-2xl">
          <img src={selectedSeason.thumbnailUrl} className="w-full h-full object-cover" referrerPolicy="no-referrer" loading="lazy" />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent"></div>
          <div className="absolute bottom-10 right-10 left-10 space-y-4">
             <div className="flex items-center gap-3">
                <span className="bg-red-600 text-white px-4 py-1 rounded-full text-[10px] font-black uppercase shadow-lg shadow-red-600/20">{selectedSeason.category === 'super' ? t.elite : t.free}</span>
                <span className="bg-white/10 backdrop-blur-md text-white px-4 py-1 rounded-full text-[10px] font-black uppercase border border-white/10">{seasonVideos.length} {t.videos}</span>
             </div>
             <h1 className="text-4xl sm:text-7xl font-black text-white leading-tight">{selectedSeason.title}</h1>
             <p className="text-gray-300 text-sm sm:text-lg max-w-3xl line-clamp-3 leading-relaxed">{selectedSeason.description}</p>
          </div>
       </div>

       <div className="space-y-10">
          <h3 className="text-2xl font-black uppercase border-r-4 border-red-600 pr-4 text-white">{t.videos}</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6">
             {seasonVideos.map((v, idx) => (
               <div key={v.id} onClick={() => { setSelectedMedia(v); setView('home'); window.scrollTo({top:0, behavior:'smooth'}); }} className="group cursor-pointer space-y-4">
                  <div className="aspect-video rounded-3xl overflow-hidden border border-white/10 relative shadow-2xl transition-all duration-500 group-hover:scale-[1.05] group-hover:border-red-600/50">
                    <img src={v.thumbnailUrl} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" referrerPolicy="no-referrer" loading="lazy" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent opacity-60"></div>
                    <div className="absolute top-3 right-3 w-8 h-8 bg-red-600 rounded-full flex items-center justify-center text-white font-black text-xs shadow-lg">{idx + 1}</div>
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                       <div className="w-12 h-12 bg-red-600 rounded-full flex items-center justify-center text-white shadow-2xl scale-75 group-hover:scale-100 transition-transform">
                          <Play size={24} fill="currentColor" />
                       </div>
                    </div>
                  </div>
                  <p className="text-white font-black text-xs sm:text-sm line-clamp-2 px-2 group-hover:text-red-500 transition-colors">{v.title}</p>
               </div>
             ))}
          </div>
       </div>
    </div>
  );
};

const MediaRow = ({ list, title, setSelectedMedia, t, type = 'video' }: { list: any[], title: string, setSelectedMedia: any, t: any, type?: 'video' | 'book' | 'season' }) => {
  const { setView, setSelectedSeason } = useContext(AppContext);
  if (list.length === 0) return null;
  return (
    <div className="space-y-4 sm:space-y-6 animate-fade-in px-1">
      <div className="flex items-center gap-2 sm:gap-3">
        <div className="w-1 h-6 sm:h-8 bg-red-600 rounded-full shadow-[0_0_10px_rgba(239,68,68,0.5)]"></div>
        <h2 className="text-sm sm:text-2xl font-black text-white uppercase tracking-tight">{title}</h2>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {list.map((item) => (
          <div key={item.id} onClick={() => {
            if (type === 'season') {
              setSelectedSeason(item);
              setView('season-view');
            } else {
              setSelectedMedia(item);
            }
          }} className="bg-black/40 backdrop-blur-3xl rounded-lg sm:rounded-2xl border border-white/5 overflow-hidden group cursor-pointer hover:border-red-600/30 transition-all shadow-xl active:scale-95">
            <div className={\`relative overflow-hidden \${type === 'video' ? 'aspect-video' : 'aspect-[3/4]'}\`}>
               <img src={item.thumbnailUrl || LOGO_URL} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" loading="lazy" />
               <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent flex items-end p-1 sm:p-3">
                  <Play className="text-white group-hover:text-red-500 transition-colors w-3 h-3 sm:w-6 sm:h-6" />
               </div>
               {type === 'season' && (
                 <div className="absolute top-2 right-2 bg-red-600 text-white px-2 py-0.5 rounded-full text-[6px] sm:text-[8px] font-black uppercase shadow-lg">
                   {item.videoIds.length} {t.videos}
                 </div>
               )}
            </div>
            <div className="p-1.5 sm:p-3">
               <h3 className="font-black text-white text-[7px] sm:text-xs line-clamp-1 group-hover:text-red-500 transition-colors">{item.title}</h3>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const ForumView = () => {
  const { user, t, isAdmin } = useContext(AppContext);
  const [messages, setMessages] = useState<ForumMessage[]>([]);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<any>(null);
  const [isSending, setIsSending] = useState(false);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (user) {
      setIsSubscribed(user.isSubscribed || isAdmin);
    }
  }, [user, isAdmin]);

  useEffect(() => {
    if (!isSubscribed) return;
    const q = query(collection(db, 'forum_messages'), orderBy('timestamp', 'asc'), limit(100));
    return onSnapshot(q, (s) => setMessages(s.docs.map(d => ({ id: d.id, ...d.data() } as ForumMessage))));
  }, [isSubscribed]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  if (!isSubscribed) {
    return (
      <div className="max-w-4xl mx-auto mt-20 p-10 glass-effect rounded-[3rem] border border-white/10 text-center space-y-6 animate-fade-in">
        <div className="w-24 h-24 bg-red-600/20 rounded-full flex items-center justify-center mx-auto border border-red-600/30">
          <Lock size={40} className="text-red-600" />
        </div>
        <h2 className="text-3xl font-black text-white">{t.forumLocked}</h2>
        <p className="text-gray-400 text-sm leading-relaxed">{t.subscribePrompt}</p>
        <button onClick={() => window.location.href = '#plans'} className="bg-red-600 text-white px-10 py-4 rounded-2xl font-black uppercase text-xs shadow-xl shadow-red-600/20 hover:scale-105 transition-all">
          {t.subscribeNow}
        </button>
      </div>
    );
  }

  const sendMessage = async () => {
    if (!text.trim() || !user || isSending) return;
    if (!user.isSubscribed && !isAdmin) { 
      alert("هذا المجلس مخصص للعمالقة المشتركين فقط. يرجى تفعيل اشتراكك للانضمام!"); 
      return; 
    }
    if (user.isMuted) { alert("لقد تم كتمك من قبل الإدارة."); return; }
    
    setIsSending(true);
    try {
      await addDoc(collection(db, 'forum_messages'), {
        userId: user.id, userName: user.name, userPhoto: user.photoUrl,
        text: text, timestamp: Date.now(), isAdmin: isAdmin,
        replyTo: replyTo ? { id: replyTo.id, userName: replyTo.userName, text: replyTo.text } : null
      });
      setText(""); setReplyTo(null);
    } catch (error) {
      console.error("Error sending message:", error);
      alert("حدث خطأ أثناء إرسال الرسالة. يرجى المحاولة مرة أخرى.");
    } finally {
      setIsSending(false);
    }
  };

  const deleteMsg = async (id: string, authorId: string) => {
    if (isAdmin || authorId === user.id) {
       if (window.confirm("حذف هذه الرسالة؟")) await deleteDoc(doc(db, 'forum_messages', id));
    }
  };

  const editMsg = async (id: string, authorId: string, oldText: string) => {
    if (authorId !== user.id) return;
    const newText = prompt("تعديل الرسالة:", oldText);
    if (newText && newText !== oldText) {
       await updateDoc(doc(db, 'forum_messages', id), { text: newText });
    }
  };

  return (
    <div className="max-w-4xl mx-auto h-[65vh] sm:h-[70vh] flex flex-col bg-black/40 backdrop-blur-3xl rounded-[2rem] sm:rounded-[3rem] border border-white/5 overflow-hidden shadow-2xl animate-fade-in">
      <div className="p-4 sm:p-8 border-b border-white/5 flex justify-between items-center bg-white/[0.02]">
         <h2 className="text-lg sm:text-2xl font-black text-white flex items-center gap-2 sm:gap-3"><MessageSquare className="text-red-600"/> {t.forum}</h2>
         {replyTo && (
           <div className="bg-red-600/10 border border-red-600/20 px-2 py-1 rounded-lg flex items-center gap-2 animate-fade-in">
              <span className="text-[8px] sm:text-[10px] text-red-500 font-black uppercase truncate max-w-[80px]">{t.replyTo}: {replyTo.userName}</span>
              <button onClick={() => setReplyTo(null)} className="text-white"><X size={10}/></button>
           </div>
         )}
      </div>
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-4 sm:space-y-6 scrollbar-hide">
         {messages.length === 0 ? (
           <div className="h-full flex flex-col items-center justify-center text-gray-600 space-y-4">
              <MessageCircle size={40} className="animate-pulse" />
              <p className="font-black uppercase text-[10px] tracking-widest">{t.noMessages}</p>
           </div>
         ) : messages.map((m) => (
           <div key={m.id} className={\`flex gap-2 sm:gap-4 \${m.userId === user?.id ? 'flex-row-reverse' : ''} animate-fade-in\`}>
              <img src={m.userPhoto} className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg object-cover border border-white/10 shrink-0" />
              <div className={\`max-w-[85%] sm:max-w-[70%] space-y-1 sm:space-y-2 \${m.userId === user?.id ? 'items-end' : ''}\`}>
                 <div className={\`flex items-center gap-2 \${m.userId === user?.id ? 'flex-row-reverse' : ''}\`}>
                    <span className="text-[8px] sm:text-[10px] font-black text-gray-500 uppercase">{m.userName}</span>
                    {m.isAdmin && <ShieldCheck size={10} className="text-red-600" />}
                 </div>
                 {m.replyTo && (
                    <div className="bg-white/5 border-r-2 border-red-600 p-2 rounded-lg text-[9px] text-gray-500 italic">
                       <span className="font-black text-red-500 block mb-1">{m.replyTo.userName}</span>
                       <p className="line-clamp-1">{m.replyTo.text}</p>
                    </div>
                 )}
                 <div className="relative group">
                   <div onClick={() => setReplyTo(m)} className={\`p-3 sm:p-4 rounded-2xl cursor-pointer hover:scale-[1.01] transition-all \${m.userId === user?.id ? 'bg-red-600 text-white rounded-tr-none shadow-lg' : 'bg-white/5 text-gray-300 rounded-tl-none border border-white/10 shadow-lg'}\`}>
                      <p className="text-xs sm:text-sm font-medium leading-relaxed break-words">{m.text}</p>
                      <p className="text-[7px] opacity-40 mt-1 font-black uppercase">{new Date(m.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</p>
                   </div>
                   <div className={\`absolute top-0 flex gap-1 opacity-0 group-hover:opacity-100 transition-all \${m.userId === user?.id ? '-right-12' : '-left-12'}\`}>
                      {(isAdmin || m.userId === user?.id) && (
                        <button onClick={() => deleteMsg(m.id, m.userId)} className="p-1.5 bg-red-600/20 text-red-500 rounded-lg"><Trash2 size={12}/></button>
                      )}
                      {m.userId === user?.id && (
                        <button onClick={() => editMsg(m.id, m.userId, m.text || '')} className="p-1.5 bg-blue-600/20 text-blue-500 rounded-lg"><Edit3 size={12}/></button>
                      )}
                      <button onClick={() => setReplyTo(m)} className="p-1.5 bg-green-600/20 text-green-500 rounded-lg"><Reply size={12}/></button>
                   </div>
                 </div>
              </div>
           </div>
         ))}
      </div>
      <div className="p-3 sm:p-6 bg-black/40 border-t border-white/5">
         <div className="flex gap-2 items-center bg-white/5 p-1.5 sm:p-2 rounded-xl border border-white/10 focus-within:border-red-600 transition-colors">
            <input value={text} onChange={(e) => setText(e.target.value)} disabled={isSending} onKeyDown={e => e.key === 'Enter' && sendMessage()} placeholder={t.forumPlaceholder} className="flex-1 bg-transparent border-none outline-none p-1.5 sm:p-3 text-xs sm:text-sm text-white disabled:opacity-50" />
            <button onClick={sendMessage} disabled={isSending} className="bg-red-600 p-2 sm:p-3 rounded-lg hover:scale-105 active:scale-95 transition-all shadow-lg disabled:opacity-50 disabled:scale-100">
               {isSending ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> : <Send size={16} className="text-white" />}
            </button>
         </div>
      </div>
    </div>
  );
};

const PostView = ({ post, onBack, t }: { post: Post, onBack: () => void, t: any }) => {
  return (
    <div className="max-w-5xl mx-auto space-y-8 sm:space-y-12 animate-fade-in pb-40 px-1">
       <button onClick={onBack} className="flex items-center gap-2 text-gray-500 hover:text-white transition-all uppercase font-black text-[10px] sm:text-xs"><ChevronLeft size={14}/> {t.back}</button>
       <div className="space-y-6 sm:space-y-8">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end border-b border-white/5 pb-6 sm:pb-8 gap-4 sm:gap-6">
             <div className="space-y-2 sm:space-y-3 flex-1">
                <h1 className="text-2xl sm:text-6xl font-black text-white logo-text-glow leading-tight break-words">{post.title}</h1>
                <p className="text-red-500 font-black text-[8px] sm:text-[10px] uppercase tracking-[0.2em] sm:tracking-[0.3em]">{post.adminName} @ {new Date(post.timestamp).toLocaleString()}</p>
             </div>
             {post.sourceUrl && (
               <button onClick={() => window.open(post.sourceUrl, '_blank')} className="bg-red-600 text-white px-6 py-3 rounded-xl flex items-center gap-2 text-[10px] font-black uppercase shadow-xl active:scale-95">
                  <ExternalLink size={14}/> {t.viewFromSource}
               </button>
             )}
          </div>
          <div className="grid gap-6 sm:gap-10">
             <p className="text-sm sm:text-xl text-gray-300 leading-relaxed text-justify break-words whitespace-pre-wrap">{post.content}</p>
             <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                {post.images && post.images.map((img, i) => (
                   <div key={i} className="rounded-2xl sm:rounded-[3rem] overflow-hidden border border-white/5 shadow-2xl bg-black/20">
                      <img src={img} className="w-full h-auto object-cover hover:scale-105 transition-transform duration-1000" loading="lazy" />
                   </div>
                ))}
             </div>
          </div>
       </div>
    </div>
  );
};

const ExtensiveContent = ({ title, content }: { title: string, content: string }) => {
  return (
    <div className="max-w-6xl mx-auto pt-12 space-y-12 animate-fade-in px-4 pb-20">
       <div className="space-y-4 text-center">
          <h2 className="text-3xl sm:text-8xl font-black text-white logo-text-glow uppercase tracking-tighter leading-tight">{title}</h2>
          <div className="w-20 sm:w-40 h-1.5 sm:h-2 bg-red-600 mx-auto rounded-full"></div>
       </div>
       <div className="bg-black/40 backdrop-blur-3xl p-6 sm:p-20 rounded-[2rem] sm:rounded-[5rem] border border-white/5 shadow-2xl leading-loose text-xs sm:text-xl text-gray-400 space-y-8 text-justify">
          {content.split('\\n\\n').map((para, i) => <p key={i}>{para}</p>)}
       </div>
    </div>
  );
};

const SideMenu = () => {
  const { isMenuOpen, setIsMenuOpen, t, setView, user, isAdmin, isLogged, setIsLogged, setShowLogin, remainingMs } = useContext(AppContext);
  if (!isMenuOpen) return null;
  const formatTime = (ms: number) => {
    const s = Math.floor(ms / 1000);
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return \`\${d}\${t.days} \${h}:\${m}:\${sec}\`;
  };

  return (
    <div className="fixed inset-0 z-[600] flex justify-start animate-fade-in">
       <div className="fixed inset-0 bg-black/90 backdrop-blur-md" onClick={() => setIsMenuOpen(false)}></div>
       <div className="relative w-[80vw] sm:w-96 h-full bg-[#050505] border-l border-white/10 shadow-2xl p-6 sm:p-10 flex flex-col animate-slide-in-right">
          <div className="flex justify-between items-center mb-10 sm:mb-16">
             <div className="flex items-center gap-3">
               <img src={LOGO_URL} referrerPolicy="no-referrer" className="w-10 h-10 sm:w-16 sm:h-16 rounded-xl border-2 border-red-600 shadow-2xl fire-glow" />
               <span className="font-black text-sm sm:text-lg tracking-tighter logo-text-glow uppercase">A4Giant</span>
             </div>
             <button onClick={() => setIsMenuOpen(false)} className="text-gray-500 hover:text-white transition-all"><X size={28}/></button>
          </div>
          <div className="space-y-3 sm:space-y-8 flex-1 overflow-y-auto scrollbar-hide">
             {isLogged && user?.isSubscribed && (
               <div className="bg-red-600/10 border border-red-600/20 p-4 rounded-2xl mb-4 text-center space-y-2">
                  <p className="text-[10px] font-black text-red-500 uppercase tracking-widest">{t.timeLeft}</p>
                  <p className="text-xl font-black text-white font-mono">
                    {remainingMs > 0 ? formatTime(remainingMs) : "انتهى الاشتراك - يرجى التجديد"}
                  </p>
               </div>
             )}
             {isLogged && !user?.isSubscribed && (
               <div className="bg-white/5 border border-white/10 p-4 rounded-2xl mb-4 text-center">
                  <p className="text-[10px] font-black text-gray-500 uppercase">{t.subscribePrompt}</p>
                  <button onClick={() => { setView('super-giant'); setIsMenuOpen(false); }} className="mt-2 text-red-500 font-black text-xs uppercase underline">{t.subscribeNow}</button>
               </div>
             )}
             {[
               {id: 'home', icon: Home, label: t.home},
               {id: 'posts-list', icon: Newspaper, label: t.postsTitle},
               {id: 'profile', icon: Settings, label: t.yourAccount},
               {id: 'super-giant', icon: Flame, label: t.premium},
               {id: 'novels', icon: BookOpen, label: t.novels},
               {id: 'forum', icon: MessageSquare, label: t.forum},
               {id: 'notifications', icon: Bell, label: t.notifications},
               {id: 'about-us', icon: Info, label: t.aboutUs},
               {id: 'contact-us', icon: PhoneCall, label: t.contactUs},
               {id: 'terms-conditions', icon: ShieldAlert, label: t.terms},
               {id: 'privacy-policy', icon: ShieldCheck, label: t.privacyPolicy},
             ].map(m => (
               <button key={m.id} onClick={() => { setView(m.id as any); setIsMenuOpen(false); }} className="w-full py-3 sm:py-5 px-4 sm:px-8 rounded-xl bg-white/5 flex items-center justify-between group hover:bg-red-600/10 transition-all border border-transparent hover:border-red-600/20">
                  <span className="font-black text-xs sm:text-xl text-white group-hover:text-red-500">{m.label}</span>
                  <m.icon className="text-gray-600 group-hover:text-red-500" size={18} />
               </button>
             ))}
             {!isLogged && (
               <button onClick={() => { setShowLogin(true); setIsMenuOpen(false); }} className="w-full py-4 sm:py-6 px-4 sm:px-8 rounded-xl bg-red-600 flex items-center justify-between group hover:scale-[1.02] transition-all shadow-xl">
                  <span className="font-black text-xs sm:text-xl text-white uppercase">{t.joinUs}</span>
                  <UserPlus className="text-white" size={18} />
               </button>
             )}
          </div>
          {isLogged && (
            <div className="mt-auto pt-6 border-t border-white/5 space-y-4">
               <div className="flex items-center gap-3 p-4 bg-white/5 rounded-2xl border border-white/10 shadow-lg">
                  <img src={user?.photoUrl} className="w-10 h-10 sm:w-14 rounded-xl border-2 border-red-600 object-cover" />
                  <div className="flex-1 overflow-hidden text-right">
                    <p className="font-black text-white text-[10px] sm:text-lg truncate">{user?.name}</p>
                    <p className="text-[7px] sm:text-[10px] font-black text-red-600 uppercase mt-0.5">{isAdmin ? t.adminRank : t.userRank}</p>
                  </div>
               </div>
               <button onClick={() => { setIsLogged(false); localStorage.setItem('giant_logged', 'false'); setIsMenuOpen(false); }} className="w-full py-3 text-red-500 font-black uppercase text-[8px] sm:text-[10px] flex items-center justify-center gap-2 hover:bg-red-600/10 rounded-xl transition-all">
                  <LogOut size={16}/> {t.logout}
               </button>
            </div>
          )}
       </div>
    </div>
  );
};

const JoinPortal = ({ onClose }: { onClose: () => void }) => {
  const { t, user, plans, setIsLogged, loginWithLinkKey } = useContext(AppContext);
  const [name, setName] = useState(user?.name || "");
  const [photo, setPhoto] = useState(user?.photoUrl || LOGO_URL);
  const [planType, setPlanType] = useState("");
  const [inputKey, setInputKey] = useState("");
  const [showKeyLogin, setShowKeyLogin] = useState(false);

  const handleLogin = async () => {
    if (!name.trim()) {
      alert(t.dir === 'rtl' ? "يرجى إدخال اسمك أولاً!" : "Please enter your name first!");
      return;
    }
    if (!user?.id) return;
    
    try {
      await updateDoc(doc(db, 'users', user.id), { name, photoUrl: photo });
    } catch (e) {
      console.error("Error updating user:", e);
    }
    
    setIsLogged(true);
    localStorage.setItem('giant_logged', 'true');
    onClose();
  };

  const handleKeyLogin = async () => {
    if (!inputKey.trim()) return;
    const success = await loginWithLinkKey(inputKey.trim());
    if (success) {
      onClose();
    } else {
      alert(t.dir === 'rtl' ? "مفتاح الربط غير صحيح!" : "Invalid Link Key!");
    }
  };

  const handleRequest = async () => {
    if (!name.trim()) {
      alert(t.dir === 'rtl' ? "يرجى إدخال اسمك أولاً!" : "Please enter your name first!");
      return;
    }
    if (!planType || !user?.id) return;
    
    const plan = plans.find((p: any) => p.name === planType);
    if (!plan) return;

    let ip = "غير معروف";
    try {
      const res = await fetch('https://api.ipify.org?format=json');
      const data = await res.json();
      ip = data.ip;
    } catch (e) {}

    const message = \`طلب اشتراك جديد في عالم العمالقة:
اسم العملاق: \${name}
ID العملاق: \${user.id}
IP الجهاز: \${ip}
الباقة المطلوبة: \${plan.name}
السعر: \${plan.price} \${t.le}\`;

    const whatsappUrl = \`https://wa.me/\${plan.whatsapp.replace('+', '')}?text=\${encodeURIComponent(message)}\`;

    try {
      await updateDoc(doc(db, 'users', user.id), { name, photoUrl: photo });
      await addDoc(collection(db, 'subscription_requests'), {
        userId: user.id,
        userName: name,
        planType: planType,
        ip: ip,
        timestamp: Date.now()
      });
    } catch (e) {
      console.error("Error in handleRequest:", e);
    }
    
    window.open(whatsappUrl, '_blank');
    alert("تم توجيهك للواتساب لتأكيد الاشتراك مع الإدارة!");
    setIsLogged(true);
    localStorage.setItem('giant_logged', 'true');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/95 backdrop-blur-xl" onClick={onClose}></div>
      <div className="relative w-full max-w-lg bg-[#0a0a0a] border border-white/10 p-8 sm:p-12 rounded-[3rem] shadow-2xl space-y-8 animate-scale-in overflow-y-auto max-h-[90vh] scrollbar-hide">
        <button onClick={onClose} className="absolute top-6 left-6 text-gray-500 hover:text-white"><X size={24}/></button>
        <div className="text-center space-y-4">
           <img src={LOGO_URL} referrerPolicy="no-referrer" className="w-20 h-20 mx-auto rounded-2xl border-2 border-red-600 fire-glow" />
           <h2 className="text-3xl font-black text-white logo-text-glow uppercase">{t.loginTitle}</h2>
        </div>
        <div className="space-y-6">
           <div className="flex gap-2 p-1 bg-white/5 rounded-xl">
              <button onClick={() => setShowKeyLogin(false)} className={\`flex-1 py-2 rounded-lg text-[10px] font-black uppercase transition-all \${!showKeyLogin ? 'bg-red-600 text-white' : 'text-gray-500'}\`}>{t.joinUs}</button>
              <button onClick={() => setShowKeyLogin(true)} className={\`flex-1 py-2 rounded-lg text-[10px] font-black uppercase transition-all \${showKeyLogin ? 'bg-red-600 text-white' : 'text-gray-500'}\`}>{t.keyLogin}</button>
           </div>

           {!showKeyLogin ? (
             <>
               <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-500 uppercase px-2">{t.yourName}</label>
                  <input value={name} onChange={e => setName(e.target.value)} className="w-full bg-white/5 border border-white/10 p-4 rounded-2xl text-white outline-none focus:border-red-600 transition-all font-bold" />
               </div>
               <FileInput label={t.uploadImg} value={photo} onValueChange={setPhoto} placeholder="URL" />
               
               <div className="space-y-4 pt-4">
                  <div className="flex items-center gap-2 text-red-600">
                     <ShieldAlert size={16}/>
                     <span className="text-[10px] font-black uppercase tracking-widest">{t.subscribeNow}</span>
                  </div>
                  <div className="grid gap-2">
                     {plans.map((p: any) => (
                        <button key={p.id} onClick={() => setPlanType(p.name)} className={\`p-4 rounded-xl border flex justify-between items-center transition-all \${planType === p.name ? 'bg-red-600 border-red-500 text-white' : 'bg-white/5 border-white/10 text-gray-400'}\`}>
                           <span className="font-black text-xs">{p.name}</span>
                           <span className="text-[10px] font-bold opacity-60">{p.price} {t.le}</span>
                        </button>
                     ))}
                  </div>
               </div>

               <div className="flex flex-col gap-3 pt-6">
                  <button onClick={planType ? handleRequest : handleLogin} className="w-full bg-red-600 py-5 rounded-[2rem] font-black text-white uppercase tracking-widest shadow-2xl shadow-red-600/20 active:scale-95 transition-all">
                     {planType ? t.subscribeNow : t.enterWorld}
                  </button>
               </div>
             </>
           ) : (
             <div className="space-y-6 py-4">
                <div className="space-y-2">
                   <label className="text-[10px] font-black text-gray-500 uppercase px-2">{t.linkKey}</label>
                   <input value={inputKey} onChange={e => setInputKey(e.target.value)} placeholder={t.enterKey} className="w-full bg-white/5 border border-white/10 p-4 rounded-2xl text-white outline-none focus:border-red-600 transition-all font-bold text-center tracking-widest" />
                </div>
                <button onClick={handleKeyLogin} className="w-full bg-red-600 py-5 rounded-[2rem] font-black text-white uppercase tracking-widest shadow-2xl shadow-red-600/20 active:scale-95 transition-all">
                   {t.loginWithKey}
                </button>
             </div>
           )}

           <div className="flex flex-col gap-3">
              <button onClick={() => window.open('https://wa.me/', '_blank')} className="w-full py-4 text-gray-500 font-black text-[10px] uppercase flex items-center justify-center gap-2 hover:text-white transition-all">
                 <PhoneCall size={14}/> {t.contactUs}
              </button>
           </div>
        </div>
      </div>
    </div>
  );
};

const CommentsSection = ({ mediaId, mediaTitle }: { mediaId: string, mediaTitle: string }) => {
  const { t, user, isAdmin } = useContext(AppContext);
  const [comments, setComments] = useState<Comment[]>([]);
  const [text, setText] = useState("");
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'comments'), where('mediaId', '==', mediaId));
    return onSnapshot(q, (s) => {
      const fetched = s.docs.map(d => ({ id: d.id, ...d.data() } as Comment));
      setComments(fetched.sort((a, b) => b.timestamp - a.timestamp));
    });
  }, [mediaId]);

  const addComment = async () => {
    if (!text.trim() || !user || isSending) return;
    setIsSending(true);
    try {
      await addDoc(collection(db, 'comments'), {
        mediaId, mediaTitle, userId: user.id, userName: user.name, userPhoto: user.photoUrl,
        text, timestamp: Date.now()
      });
      setText("");
    } catch (error) {
      console.error("Error adding comment:", error);
      alert("حدث خطأ أثناء إضافة التعليق.");
    } finally {
      setIsSending(false);
    }
  };

  const deleteComment = async (id: string) => {
    if (window.confirm("حذف التعليق؟")) await deleteDoc(doc(db, 'comments', id));
  };

  const replyComment = async (id: string) => {
    const r = prompt("اكتب الرد:");
    if (r) await updateDoc(doc(db, 'comments', id), { replyText: r });
  };

  return (
    <div className="space-y-10 sm:space-y-16 animate-fade-in">
       <div className="flex items-center gap-4">
          <div className="w-1.5 h-10 bg-red-600 rounded-full"></div>
          <h3 className="text-xl sm:text-4xl font-black text-white uppercase">{t.comments}</h3>
       </div>
       <div className="bg-white/[0.02] p-4 sm:p-12 rounded-[2rem] sm:rounded-[4rem] border border-white/5 space-y-8">
          {!user ? (
            <div className="p-4 bg-red-600/10 border border-red-600/20 rounded-2xl text-center">
               <p className="text-red-500 font-black uppercase text-[10px]">{t.loginPrompt}</p>
            </div>
          ) : (
            <div className="flex gap-4 items-center bg-black/40 p-2 sm:p-4 rounded-2xl border border-white/10 focus-within:border-red-600 transition-all">
               <input value={text} onChange={e => setText(e.target.value)} disabled={isSending} placeholder={t.writeComment} className="flex-1 bg-transparent border-none outline-none text-xs sm:text-lg text-white disabled:opacity-50" />
               <button onClick={addComment} disabled={isSending} className="bg-red-600 p-2 sm:p-4 rounded-xl shadow-lg active:scale-95 transition-all disabled:opacity-50 disabled:scale-100">
                  {isSending ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> : <Send size={18} className="text-white"/>}
               </button>
            </div>
          )}
          <div className="space-y-6 sm:space-y-10">
             {comments.length === 0 ? (
                <p className="text-center text-gray-600 font-black uppercase text-[10px]">كن أول من يعلق كعملاق</p>
             ) : comments.map(c => (
                <div key={c.id} className="space-y-4 group animate-fade-in border-r border-white/5 pr-4">
                   <div className="flex justify-between items-start">
                      <div className="flex gap-4 items-center">
                         <img src={c.userPhoto} className="w-10 h-10 sm:w-16 sm:h-16 rounded-xl border border-white/10 object-cover" />
                         <div>
                            <h4 className="font-black text-white text-xs sm:text-xl">{c.userName}</h4>
                            <p className="text-[7px] sm:text-[10px] text-gray-600 font-black uppercase">{new Date(c.timestamp).toLocaleDateString()}</p>
                         </div>
                      </div>
                      {(isAdmin || c.userId === user?.id) && (
                        <div className="flex gap-2">
                           {isAdmin && <button onClick={() => replyComment(c.id)} className="p-2 text-blue-500 hover:bg-blue-500/10 rounded-lg"><Reply size={16}/></button>}
                           <button onClick={() => deleteComment(c.id)} className="p-2 text-red-500 hover:bg-red-500/10 rounded-lg"><Trash2 size={16}/></button>
                        </div>
                      )}
                   </div>
                   <p className="text-gray-300 text-xs sm:text-lg leading-relaxed">{c.text}</p>
                   {c.replyText && (
                      <div className="bg-red-600/5 border-r-4 border-red-600 p-4 sm:p-8 rounded-2xl mr-4 sm:mr-12 space-y-2">
                         <p className="text-[8px] sm:text-xs font-black text-red-600 uppercase flex items-center gap-2"><ShieldCheck size={12}/> {t.adminRank}</p>
                         <p className="text-white text-xs sm:text-lg italic">"{c.replyText}"</p>
                      </div>
                   )}
                </div>
             ))}
          </div>
       </div>
    </div>
  );
};

const SelectedMedia = () => {
  const { t, selectedMedia, setSelectedMedia, user, isAdmin, setView } = useContext(AppContext);
  if (!selectedMedia) return null;

  return (
    <div className="fixed inset-0 z-[1000] bg-black/95 backdrop-blur-3xl overflow-y-auto animate-fade-in scrollbar-hide">
      <div className="max-w-7xl mx-auto min-h-screen p-3 sm:p-20 relative">
        <button onClick={() => setSelectedMedia(null)} className="fixed top-4 left-4 sm:top-16 sm:left-16 bg-black/60 p-2.5 sm:p-6 rounded-full border border-white/10 text-white z-[1010] hover:bg-red-600 transition-all shadow-2xl active:scale-90"><X size={20}/></button>
        <div className="space-y-8 sm:space-y-16">
           {selectedMedia.category === 'super' && !user?.isSubscribed && !isAdmin ? (
             <div className="w-full h-[60vh] flex flex-col items-center justify-center bg-black/60 backdrop-blur-3xl rounded-[4rem] border-2 border-dashed border-red-600/30 space-y-6 p-10 text-center">
                <Lock size={80} className="text-red-600 animate-bounce" />
                <h2 className="text-3xl sm:text-5xl font-black text-white uppercase">{t.loginPrompt}</h2>
                <p className="text-gray-400 max-w-md">{t.subscribePrompt}</p>
                <button onClick={() => { setSelectedMedia(null); setView('super-giant'); }} className="bg-red-600 px-10 py-4 rounded-2xl font-black text-white uppercase shadow-2xl shadow-red-600/40 hover:scale-105 transition-all">
                   {t.subscribeNow}
                </button>
             </div>
           ) : (
             <div className="w-full h-[45vh] sm:h-[80vh] rounded-2xl sm:rounded-[4rem] overflow-hidden border-2 border-red-600/30 shadow-[0_0_50px_rgba(239,68,68,0.2)] bg-black relative group mt-10 sm:mt-0">
                { (selectedMedia.videoUrl || selectedMedia.bookUrl)?.startsWith('data:video') || (selectedMedia.videoUrl || selectedMedia.bookUrl)?.match(/\\.(mp4|webm|ogg)$/i) ? (
                    <video src={selectedMedia.videoUrl || selectedMedia.bookUrl} controls className="w-full h-full object-contain" />
                ) : (
                    <iframe src={formatEmbedUrl(selectedMedia.videoUrl || selectedMedia.bookUrl)} className="w-full h-full border-none" allowFullScreen loading="lazy" title={selectedMedia.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"></iframe>
                )}
             </div>
           )}
           <div className="bg-white/[0.02] backdrop-blur-3xl p-5 sm:p-16 rounded-[1.5rem] sm:rounded-[5rem] border border-white/5 space-y-6 sm:space-y-10 shadow-2xl">
              <div className="flex flex-col lg:flex-row justify-between items-start gap-4 sm:gap-8">
                 <div className="space-y-2 sm:space-y-3 flex-1 text-right">
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                       <h2 className="text-xl sm:text-7xl font-black text-white logo-text-glow leading-tight break-words">{selectedMedia.title}</h2>
                       <span className="bg-red-600/10 border border-red-600 text-red-600 px-2 py-0.5 rounded-full text-[7px] sm:text-xs font-black uppercase tracking-[0.1em] shadow-lg shrink-0">{selectedMedia.category === 'super' ? t.elite : t.free}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 mt-4">
                       {selectedMedia.allowDownload && (
                         <button onClick={() => window.open(selectedMedia.videoUrl || selectedMedia.bookUrl, '_blank')} className="bg-white/5 hover:bg-white/10 text-white px-6 py-3 rounded-2xl font-black uppercase text-[10px] border border-white/10 transition-all flex items-center justify-center gap-2">
                           <Download size={16} /> {t.download}
                         </button>
                       )}
                       <button onClick={() => {
                         navigator.clipboard.writeText(window.location.href);
                         alert(t.keyCopied);
                       }} className="bg-red-600 text-white px-6 py-3 rounded-2xl font-black uppercase text-[10px] shadow-lg shadow-red-600/20 hover:scale-105 transition-all flex items-center justify-center gap-2">
                         <Share2 size={16} /> {t.share}
                       </button>
                       {selectedMedia.sourceUrl && (
                         <button onClick={() => window.open(selectedMedia.sourceUrl, '_blank')} className="bg-white/5 text-white px-6 py-3 rounded-2xl font-black uppercase text-[10px] border border-white/10 transition-all flex items-center justify-center gap-2">
                            <ExternalLink size={16}/> {t.viewFromSource}
                         </button>
                       )}
                    </div>
                 </div>
              </div>
              <div className="space-y-4 sm:space-y-6 text-right">
                 <p className="text-gray-300 leading-relaxed text-[11px] sm:text-2xl font-medium max-w-6xl break-words text-justify">{selectedMedia.description}</p>
              </div>
           </div>
           <CommentsSection mediaId={selectedMedia.id} mediaTitle={selectedMedia.title} />
        </div>
      </div>
    </div>
  );
};

const AppContent = () => {
  const context = useContext(AppContext);
  const { t, currentView, loading, selectedMedia, setSelectedMedia, user, isAdmin, setView, videos, books, plans, notifications, isLogged, setShowLogin, showLogin, language, setLanguage, posts, isMenuOpen, setIsMenuOpen, remainingMs, cookieAccepted, setCookieAccepted, seasons } = context;
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);

  if (loading) return (
    <div className="h-screen flex flex-col items-center justify-center bg-black">
       <div className="relative">
          <img src={LOGO_URL} referrerPolicy="no-referrer" className="w-24 h-24 sm:w-32 sm:h-32 rounded-full border-4 border-red-600 animate-pulse fire-glow" />
          <div className="absolute inset-0 border-8 border-transparent border-t-red-600 rounded-full animate-spin"></div>
       </div>
       <h1 className="mt-8 text-2xl sm:text-4xl font-black text-red-600 uppercase tracking-widest logo-text-glow animate-bounce">Anime4Giant</h1>
    </div>
  );

  return (
    <div className="min-h-screen selection:bg-red-600 no-select pb-32 overflow-x-hidden bg-[#050505]" dir={t.dir}>
      <header className="fixed top-0 left-0 right-0 z-[400] px-3 sm:px-12 py-3 flex items-center justify-between bg-black/70 backdrop-blur-3xl border-b border-white/5">
        <div className="flex items-center gap-2 sm:gap-3">
           <img src={user?.photoUrl || LOGO_URL} className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg border border-white/10 cursor-pointer" onClick={() => setIsMenuOpen(true)} />
           <button onClick={() => setView('profile')} className={\`w-8 h-8 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center \${currentView === 'profile' ? 'text-red-600 bg-red-600/10' : 'bg-white/5 text-gray-400'}\`}>
              <UserCircle size={20} />
           </button>
           <button onClick={() => setLanguage(language === 'ar' ? 'en' : 'ar')} className="bg-white/5 w-8 h-8 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center text-[8px] font-black text-gray-400">AR/EN</button>
           {isAdmin && <button onClick={() => setView('admin')} className={\`w-8 h-8 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center \${currentView === 'admin' ? 'bg-red-600 text-white' : 'bg-white/5 text-gray-400'}\`}><Settings size={16}/></button>}
           {!isLogged && (
             <button onClick={() => setShowLogin(true)} className="bg-red-600 px-3 py-1.5 rounded-lg flex items-center gap-1 font-black text-[8px] sm:text-xs uppercase hover:scale-105 active:scale-95 transition-all shadow-xl shadow-red-600/30 text-white">
                <UserPlus size={12}/> <span className="hidden xs:inline">{t.joinUs}</span>
             </button>
           )}
           <button onClick={() => setView('notifications')} className={\`bg-white/5 w-8 h-8 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center \${currentView === 'notifications' ? 'text-red-600' : 'text-gray-400'}\`}>
              <Bell size={16} />
           </button>
           <button onClick={() => setView('search')} className={\`bg-white/5 w-8 h-8 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center \${currentView === 'search' ? 'text-red-600' : 'text-gray-400'}\`}>
              <Search size={16} />
           </button>
        </div>
        <div className="flex-1 flex justify-center px-1">
           <h1 className="text-sm sm:text-4xl font-black logo-text-glow uppercase tracking-tighter text-white truncate max-w-[100px] sm:max-w-none">{t.siteName}</h1>
        </div>
        <div className="flex items-center">
           <img src={LOGO_URL} referrerPolicy="no-referrer" className="w-8 h-8 sm:w-12 sm:h-12 rounded-lg border-2 border-red-600 shadow-2xl fire-glow" />
        </div>
      </header>

      <SideMenu />

      <main className="pt-20 sm:pt-24 px-3 sm:px-8 max-w-screen-2xl mx-auto space-y-10 sm:space-y-16 pb-32">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentView + (selectedMedia?.id || '') + (selectedPost?.id || '')}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3 }}
          >
            {currentView === 'home' && (
              <div className="space-y-10">
                {selectedMedia ? (
                  <SelectedMedia />
                ) : (
                  <>
                    {posts.length > 0 && (
                      <div className="relative h-56 sm:h-[32rem] rounded-2xl sm:rounded-[4rem] overflow-hidden shadow-2xl border border-white/5 cursor-pointer active:scale-[0.98] transition-all" onClick={() => { setSelectedPost(posts[0]); setView('post-view'); }}>
                        <img src={posts[0].images[0] || LOGO_URL} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent flex flex-col justify-end p-4 sm:p-12">
                            <span className="bg-red-600 w-fit px-2 py-0.5 rounded-full text-[7px] sm:text-[10px] font-black uppercase mb-1 sm:mb-4 tracking-widest text-white shadow-lg">أحدث حصريات العمالقة</span>
                            <h2 className="text-base sm:text-6xl font-black text-white logo-text-glow leading-tight line-clamp-2">{posts[0].title}</h2>
                        </div>
                      </div>
                    )}
                    <div className="space-y-12 sm:space-y-24">
                      <MediaRow list={seasons} title={t.seasons} setSelectedMedia={setSelectedMedia} t={t} type="season" />
                      <MediaRow list={videos.filter(v => v.category === 'super' && !seasons.some(s => s.videoIds.includes(v.id)))} title={t.superGiant} setSelectedMedia={setSelectedMedia} t={t} />
                      <MediaRow list={videos.filter(v => v.category === 'open' && !seasons.some(s => s.videoIds.includes(v.id)))} title={t.freeVideos} setSelectedMedia={setSelectedMedia} t={t} />
                    </div>
                  </>
                )}
              </div>
            )}

            {currentView === 'post-view' && selectedPost && (
               <PostView post={selectedPost} onBack={() => setView('home')} t={t} />
            )}

            {currentView === 'posts-list' && (
               <div className="max-w-5xl mx-auto space-y-10 sm:space-y-16 pb-20">
                  <div className="flex items-center gap-3 sm:gap-6 px-1">
                     <div className="w-1.5 sm:w-4 h-10 sm:h-20 bg-red-600 rounded-full"></div>
                     <h2 className="text-xl sm:text-7xl font-black text-white uppercase tracking-tighter logo-text-glow leading-none">{t.postsTitle}</h2>
                  </div>
                  <div className="grid gap-6 sm:gap-16">
                     {posts.length === 0 ? (
                        <div className="py-20 text-center text-gray-600 font-black uppercase text-xs">لا توجد منشورات للعمالقة بعد</div>
                     ) : posts.map(p => (
                       <div key={p.id} onClick={() => { setSelectedPost(p); setView('post-view'); }} className="bg-black/40 border border-white/5 rounded-2xl sm:rounded-[4rem] overflow-hidden shadow-2xl active:scale-[0.98] transition-all">
                          {p.images && p.images[0] && <img src={p.images[0]} className="w-full h-40 sm:h-96 object-cover" />}
                          <div className="p-4 sm:p-12 space-y-2 sm:space-y-6">
                             <div className="flex justify-between items-center text-[7px] sm:text-xs text-gray-500 font-black uppercase">
                                <span><Calendar size={10} className="inline mr-1 text-red-600"/> {new Date(p.timestamp).toLocaleDateString()}</span>
                                <span className="bg-red-600/10 text-red-600 px-2 py-0.5 rounded-full">{p.adminName}</span>
                             </div>
                             <h3 className="text-base sm:text-4xl font-black text-white leading-tight line-clamp-2">{p.title}</h3>
                             <p className="text-gray-400 text-[10px] sm:text-xl line-clamp-3 text-justify">{p.content}</p>
                          </div>
                       </div>
                     ))}
                  </div>
               </div>
            )}

            {currentView === 'novels' && (
               <div className="space-y-12 sm:space-y-24">
                  {selectedMedia ? (
                    <SelectedMedia />
                  ) : (
                    <>
                      <MediaRow list={books.filter(b => b.category === 'super')} title={t.superNovels} setSelectedMedia={setSelectedMedia} t={t} type="book" />
                      <MediaRow list={books.filter(b => b.category === 'open')} title={t.freeNovels} setSelectedMedia={setSelectedMedia} t={t} type="book" />
                    </>
                  )}
               </div>
            )}

            {currentView === 'search' && <SearchView />}
            {currentView === 'season-view' && <SeasonView />}
            {currentView === 'forum' && <ForumView />}
            {currentView === 'profile' && <YourAccount />}
            {currentView === 'super-giant' && (
              <div className="max-w-4xl mx-auto space-y-10 pb-20 px-2">
                 <div className="text-center space-y-4">
                    <h2 className="text-2xl sm:text-5xl font-black text-white logo-text-glow">{t.premium}</h2>
                    <p className="text-gray-500 text-[10px] sm:text-sm font-black uppercase tracking-widest">{t.subscribePrompt}</p>
                 </div>
                 <div className="grid gap-4">
                    {plans.map(p => (
                      <button key={p.id} onClick={() => setShowLogin(true)} className="flex justify-between items-center p-4 sm:p-8 bg-white/5 border border-white/10 rounded-2xl sm:rounded-[3rem] hover:border-red-600/50 transition-all text-right shadow-2xl">
                         <div>
                            <h4 className="font-black text-base sm:text-3xl text-white">{p.name}</h4>
                            <p className="text-[8px] sm:text-xs text-gray-500 font-black uppercase mt-1">{p.duration} {t[p.unit] || p.unit}</p>
                         </div>
                         <div className="text-left">
                            <p className="text-xl sm:text-4xl font-black text-red-600">{p.price} <span className="text-[10px] uppercase">{t.le}</span></p>
                         </div>
                      </button>
                    ))}
                 </div>
              </div>
            )}
            {currentView === 'admin' && <AdminPanel />}
            {currentView === 'about-us' && <ExtensiveContent title={t.aboutUs} content={t.dir === 'rtl' ? "نحن منصة عملاق4الانيمي، نسعى لتوفير أفضل تجربة لمشاهدة الانيمي وقراءة الروايات الحصرية. فريقنا يعمل بجد لتوفير محتوى عالي الجودة يليق بجمهورنا العربي." : "We are Anime4Giant, dedicated to providing the best experience for watching anime and reading exclusive novels. Our team works hard to provide high-quality content for our audience."} />}
            {currentView === 'contact-us' && <ExtensiveContent title={t.contactUs} content={t.dir === 'rtl' ? "يمكنكم التواصل معنا عبر الواتساب أو البريد الإلكتروني لأي استفسارات أو دعم فني. نحن هنا لخدمتكم على مدار الساعة.\\n\\nواتساب: +20123456789\\nالبريد الإلكتروني: support@anime4giant.com" : "You can contact us via WhatsApp or email for any inquiries or technical support. We are here to serve you 24/7.\\n\\nWhatsApp: +20123456789\\nEmail: support@anime4giant.com"} />}
            {currentView === 'terms-conditions' && <ExtensiveContent title={t.terms} content={t.dir === 'rtl' ? "باستخدامك لموقعنا، فإنك توافق على شروط الاستخدام الخاصة بنا. يمنع استخدام المحتوى لأغراض تجارية دون إذن مسبق. نحن نحتفظ بالحق في تعديل هذه الشروط في أي وقت." : "By using our site, you agree to our terms of use. It is prohibited to use the content for commercial purposes without prior permission. We reserve the right to modify these terms at any time."} />}
            {currentView === 'privacy-policy' && <ExtensiveContent title={t.privacyPolicy} content={t.dir === 'rtl' ? "نحن نحترم خصوصيتكم ونلتزم بحماية بياناتكم الشخصية. نستخدم ملفات تعريف الارتباط لتحسين تجربة المستخدم فقط. لا نقوم بمشاركة بياناتكم مع أي طرف ثالث." : "We respect your privacy and are committed to protecting your personal data. We use cookies to improve the user experience only. We do not share your data with any third party."} />}
            {currentView === 'notifications' && (
               <div className="max-w-4xl mx-auto space-y-8 pb-20 px-2">
                  <h2 className="text-xl font-black border-r-8 border-red-600 pr-4 uppercase text-white">{t.notifications}</h2>
                  <div className="grid gap-4 sm:gap-6">
                    {notifications.map(n => (
                       <div key={n.id} className="glass-effect p-4 sm:p-8 rounded-2xl sm:rounded-[3rem] border border-white/5 flex gap-4 sm:gap-8 shadow-2xl items-start">
                          <div className="flex-1 space-y-1 sm:space-y-3">
                             <h3 className="font-black text-sm sm:text-xl text-white">{n.title}</h3>
                             <p className="text-gray-400 text-[10px] sm:text-base leading-relaxed">{n.message}</p>
                             <p className="text-[7px] text-gray-600 font-black uppercase">{new Date(n.timestamp).toLocaleDateString()}</p>
                          </div>
                          {isAdmin && <button onClick={() => deleteDoc(doc(db, 'notifications', n.id))} className="text-red-500 p-1"><Trash2 size={14}/></button>}
                       </div>
                    ))}
                  </div>
               </div>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <nav className="fixed bottom-0 left-0 right-0 z-[400] bg-black/70 backdrop-blur-3xl border-t border-white/5 px-1 sm:px-6 pb-6 pt-3 flex justify-around items-center shadow-[0_-10px_30px_rgba(0,0,0,0.5)]">
        {[
          { id: 'home', icon: Home, label: t.home },
          { id: 'posts-list', icon: Newspaper, label: t.postsTitle },
          { id: 'super-giant', icon: Flame, label: t.premium },
          { id: 'profile', icon: UserCircle, label: t.yourAccount },
          { id: 'novels', icon: BookOpen, label: t.novels },
          { id: 'forum', icon: MessageSquare, label: t.forum },
          { id: 'notifications', icon: Bell, label: t.notifications }
        ].map(item => (
          <button key={item.id} onClick={() => setView(item.id as any)} className={\`flex flex-col items-center gap-1 transition-all duration-300 active:scale-90 \${currentView === item.id || (item.id === 'home' && currentView === 'post-view') || (item.id === 'posts-list' && currentView === 'post-view') ? 'text-red-600 scale-110' : 'text-gray-500 hover:text-white'}\`}>
            <item.icon size={currentView === item.id ? 22 : 16} fill={currentView === item.id || (item.id === 'home' && currentView === 'post-view') || (item.id === 'posts-list' && currentView === 'post-view') ? "currentColor" : "none"} />
            <span className={\`text-[5px] sm:text-[9px] font-black uppercase tracking-wider transition-all \${currentView === item.id ? 'opacity-100' : 'opacity-60'}\`}>{item.label}</span>
          </button>
        ))}
      </nav>

      {showLogin && <JoinPortal onClose={() => setShowLogin(false)} />}

      {!cookieAccepted && (
        <div className="fixed bottom-24 left-4 right-4 z-[500] bg-black/90 backdrop-blur-3xl border border-white/10 p-4 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 animate-fade-in">
           <p className="text-[10px] sm:text-xs text-gray-400 text-center sm:text-right">{t.cookieConsent}</p>
           <button onClick={() => { setCookieAccepted(true); localStorage.setItem('cookie_accepted', 'true'); }} className="bg-red-600 px-6 py-2 rounded-xl font-black text-white text-[10px] uppercase shadow-lg">
              {t.accept}
           </button>
        </div>
      )}

      {selectedMedia && <SelectedMedia />}
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}`;

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJtYXBwaW5ncyI6IkFBQUEsZUFBZTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEiLCJuYW1lcyI6W10sImlnbm9yZUxpc3QiOltdLCJzb3VyY2VzIjpbIkFwcC50c3giXSwic291cmNlc0NvbnRlbnQiOlsiZXhwb3J0IGRlZmF1bHQgXCJpbXBvcnQgUmVhY3QsIHsgdXNlU3RhdGUsIHVzZUVmZmVjdCwgY3JlYXRlQ29udGV4dCwgdXNlQ29udGV4dCwgdXNlUmVmLCB1c2VNZW1vIH0gZnJvbSAncmVhY3QnO1xcbmltcG9ydCB7IFxcbiAgY29sbGVjdGlvbiwgb25TbmFwc2hvdCwgcXVlcnksIG9yZGVyQnksIGFkZERvYywgZG9jLCBcXG4gIGRlbGV0ZURvYywgdXBkYXRlRG9jLCBsaW1pdCwgc2V0RG9jLCB3aGVyZSwgZ2V0RG9jc1xcbn0gZnJvbSAnZmlyZWJhc2UvZmlyZXN0b3JlJztcXG5pbXBvcnQgeyBkYiB9IGZyb20gJy4vZmlyZWJhc2UnO1xcbmltcG9ydCBKU1ppcCBmcm9tICdqc3ppcCc7XFxuaW1wb3J0IHsgc2F2ZUFzIH0gZnJvbSAnZmlsZS1zYXZlcic7XFxuaW1wb3J0IHsgbW90aW9uLCBBbmltYXRlUHJlc2VuY2UgfSBmcm9tICdmcmFtZXItbW90aW9uJztcXG5pbXBvcnQgeyBjbHN4LCB0eXBlIENsYXNzVmFsdWUgfSBmcm9tICdjbHN4JztcXG5pbXBvcnQgeyB0d01lcmdlIH0gZnJvbSAndGFpbHdpbmQtbWVyZ2UnO1xcbmltcG9ydCB7IFxcbiAgVmlkZW8sIEJvb2ssIENhdGVnb3J5LCBTdWJzY3JpcHRpb25QbGFuLCBWaWV3LCBGb3J1bU1lc3NhZ2UsIFxcbiAgQXBwTm90aWZpY2F0aW9uLCBDb21tZW50LCBQb3N0LCBEdXJhdGlvblVuaXQsIFNlYXNvbiwgdHJhbnNsYXRpb25zIFxcbn0gZnJvbSAnLi90eXBlcyc7XFxuaW1wb3J0IHsgXFxuICBIb21lLCBGbGFtZSwgTWVzc2FnZVNxdWFyZSwgTG9jaywgU2V0dGluZ3MsIFRyYXNoMiwgWCwgU2VuZCwgQm9va09wZW4sIFxcbiAgQ2hldnJvbkxlZnQsIEJlbGwsIFNoaWVsZENoZWNrLCBQbGF5LCBQaG9uZUNhbGwsIEluZm8sIEdsb2JlMiwgU2hpZWxkQWxlcnQsIE1lc3NhZ2VDaXJjbGUsIEV4dGVybmFsTGluaywgVXNlclBsdXMsIENhbGVuZGFyLCBFZGl0MywgTmV3c3BhcGVyLCBSZXBseSwgTG9nT3V0LCBIYXJkRHJpdmUsIENhbWVyYSxcXG4gIFZpZGVvIGFzIFZpZGVvSWNvbiwgVXNlckNpcmNsZSwgU2VhcmNoLCBEb3dubG9hZCwgU2hhcmUyLCBMYXllcnNcXG59IGZyb20gJ2x1Y2lkZS1yZWFjdCc7XFxuXFxuLy8gU2FmZXR5IGNoZWNrIGZvciBwcm9jZXNzLmVudlxcbmlmICh0eXBlb2YgcHJvY2VzcyA9PT0gJ3VuZGVmaW5lZCcpIHtcXG4gICh3aW5kb3cgYXMgYW55KS5wcm9jZXNzID0geyBlbnY6IHt9IH07XFxufVxcblxcbmNvbnN0IExPR09fVVJMID0gXFxcImh0dHBzOi8vaW1hZ2VzLnVuc3BsYXNoLmNvbS9waG90by0xNTc4NjMyMjkyMzM1LWRmM2FiYmIwZDU4Nj9hdXRvPWZvcm1hdCZmaXQ9Y3JvcCZxPTgwJnc9NDAwXFxcIjsgXFxuXFxuY29uc3QgZm9ybWF0RW1iZWRVcmwgPSAodXJsOiBzdHJpbmcpID0+IHtcXG4gIGlmICghdXJsKSByZXR1cm4gJyc7XFxuICBpZiAodXJsLnN0YXJ0c1dpdGgoJ2RhdGE6JykpIHJldHVybiB1cmw7XFxuICBcXG4gIHRyeSB7XFxuICAgIC8vIElmIGl0J3MgYWxyZWFkeSBhbiBlbWJlZCBVUkwsIHJldHVybiBpdFxcbiAgICBpZiAodXJsLmluY2x1ZGVzKCcvZW1iZWQvJykgfHwgdXJsLmluY2x1ZGVzKCcvcHJldmlldycpIHx8IHVybC5pbmNsdWRlcygncGxheWVyLicpIHx8IHVybC5pbmNsdWRlcygndmlkZW9lbWJlZCcpKSByZXR1cm4gdXJsO1xcblxcbiAgICBjb25zdCB1cmkgPSBuZXcgVVJMKHVybCk7XFxuICAgIFxcbiAgICAvLyBZb3VUdWJlXFxuICAgIGlmICh1cmkuaG9zdG5hbWUuaW5jbHVkZXMoJ3lvdXR1YmUuY29tJykgfHwgdXJpLmhvc3RuYW1lLmluY2x1ZGVzKCd5b3V0dS5iZScpKSB7XFxuICAgICAgbGV0IHZpZGVvSWQgPSAnJztcXG4gICAgICBpZiAodXJpLnBhdGhuYW1lLmluY2x1ZGVzKCcvc2hvcnRzLycpKSB7XFxuICAgICAgICB2aWRlb0lkID0gdXJpLnBhdGhuYW1lLnNwbGl0KCcvc2hvcnRzLycpWzFdLnNwbGl0KCcvJylbMF0uc3BsaXQoJz8nKVswXTtcXG4gICAgICB9IGVsc2UgaWYgKHVyaS5zZWFyY2hQYXJhbXMuaGFzKCd2JykpIHtcXG4gICAgICAgIHZpZGVvSWQgPSB1cmkuc2VhcmNoUGFyYW1zLmdldCgndicpITtcXG4gICAgICB9IGVsc2UgaWYgKHVyaS5ob3N0bmFtZS5pbmNsdWRlcygneW91dHUuYmUnKSkge1xcbiAgICAgICAgdmlkZW9JZCA9IHVyaS5wYXRobmFtZS5zcGxpdCgnLycpWzFdO1xcbiAgICAgIH1cXG4gICAgICBpZiAodmlkZW9JZCkgcmV0dXJuIGBodHRwczovL3d3dy55b3V0dWJlLmNvbS9lbWJlZC8ke3ZpZGVvSWR9P2F1dG9wbGF5PTAmcmVsPTAmbW9kZXN0YnJhbmRpbmc9MSZlbmFibGVqc2FwaT0xJm9yaWdpbj0ke3dpbmRvdy5sb2NhdGlvbi5vcmlnaW59YDtcXG4gICAgfVxcbiAgICBcXG4gICAgLy8gRmFjZWJvb2tcXG4gICAgaWYgKHVyaS5ob3N0bmFtZS5pbmNsdWRlcygnZmFjZWJvb2suY29tJykpIHtcXG4gICAgICByZXR1cm4gYGh0dHBzOi8vd3d3LmZhY2Vib29rLmNvbS9wbHVnaW5zL3ZpZGVvLnBocD9ocmVmPSR7ZW5jb2RlVVJJQ29tcG9uZW50KHVybCl9JnNob3dfdGV4dD0wJndpZHRoPTU2MGA7XFxuICAgIH1cXG4gICAgXFxuICAgIC8vIFRpa1Rva1xcbiAgICBpZiAodXJpLmhvc3RuYW1lLmluY2x1ZGVzKCd0aWt0b2suY29tJykpIHtcXG4gICAgICBjb25zdCBwYXJ0cyA9IHVyaS5wYXRobmFtZS5zcGxpdCgnLycpO1xcbiAgICAgIGNvbnN0IHZpZGVvSWQgPSBwYXJ0c1twYXJ0cy5sZW5ndGggLSAxXSB8fCBwYXJ0c1twYXJ0cy5sZW5ndGggLSAyXTtcXG4gICAgICBpZiAodmlkZW9JZCAmJiAhaXNOYU4oTnVtYmVyKHZpZGVvSWQpKSkge1xcbiAgICAgICAgcmV0dXJuIGBodHRwczovL3d3dy50aWt0b2suY29tL2VtYmVkL3YyLyR7dmlkZW9JZH1gO1xcbiAgICAgIH1cXG4gICAgfVxcbiAgICBcXG4gICAgLy8gSW5zdGFncmFtXFxuICAgIGlmICh1cmkuaG9zdG5hbWUuaW5jbHVkZXMoJ2luc3RhZ3JhbS5jb20nKSkge1xcbiAgICAgIGxldCBjbGVhblVybCA9IHVybC5zcGxpdCgnPycpWzBdO1xcbiAgICAgIGlmICghY2xlYW5VcmwuZW5kc1dpdGgoJy8nKSkgY2xlYW5VcmwgKz0gJy8nO1xcbiAgICAgIHJldHVybiBgJHtjbGVhblVybH1lbWJlZGA7XFxuICAgIH1cXG5cXG4gICAgLy8gR29vZ2xlIERyaXZlXFxuICAgIGlmICh1cmkuaG9zdG5hbWUuaW5jbHVkZXMoJ2RyaXZlLmdvb2dsZS5jb20nKSkge1xcbiAgICAgIHJldHVybiB1cmwucmVwbGFjZSgvXFxcXC92aWV3KFxcXFw/LiopPyQvLCAnL3ByZXZpZXcnKS5yZXBsYWNlKC9cXFxcL2VkaXQoXFxcXD8uKik/JC8sICcvcHJldmlldycpO1xcbiAgICB9XFxuICAgIFxcbiAgICAvLyBEYWlseW1vdGlvblxcbiAgICBpZiAodXJpLmhvc3RuYW1lLmluY2x1ZGVzKCdkYWlseW1vdGlvbi5jb20nKSB8fCB1cmkuaG9zdG5hbWUuaW5jbHVkZXMoJ2RhaS5seScpKSB7XFxuICAgICAgIGNvbnN0IHZpZGVvSWQgPSB1cmkuaG9zdG5hbWUuaW5jbHVkZXMoJ2RhaS5seScpID8gdXJpLnBhdGhuYW1lLnNwbGl0KCcvJylbMV0gOiB1cmkucGF0aG5hbWUuc3BsaXQoJy92aWRlby8nKVsxXT8uc3BsaXQoJ18nKVswXTtcXG4gICAgICAgaWYgKHZpZGVvSWQpIHJldHVybiBgaHR0cHM6Ly93d3cuZGFpbHltb3Rpb24uY29tL2VtYmVkL3ZpZGVvLyR7dmlkZW9JZH1gO1xcbiAgICB9XFxuXFxuICAgIC8vIFZpbWVvXFxuICAgIGlmICh1cmkuaG9zdG5hbWUuaW5jbHVkZXMoJ3ZpbWVvLmNvbScpKSB7XFxuICAgICAgY29uc3QgdmlkZW9JZCA9IHVyaS5wYXRobmFtZS5zcGxpdCgnLycpLnBvcCgpO1xcbiAgICAgIGlmICh2aWRlb0lkKSByZXR1cm4gYGh0dHBzOi8vcGxheWVyLnZpbWVvLmNvbS92aWRlby8ke3ZpZGVvSWR9YDtcXG4gICAgfVxcblxcbiAgICAvLyBPSy5ydVxcbiAgICBpZiAodXJpLmhvc3RuYW1lLmluY2x1ZGVzKCdvay5ydScpKSB7XFxuICAgICAgY29uc3QgdmlkZW9JZCA9IHVyaS5wYXRobmFtZS5zcGxpdCgnLycpLnBvcCgpO1xcbiAgICAgIGlmICh2aWRlb0lkKSByZXR1cm4gYGh0dHBzOi8vb2sucnUvdmlkZW9lbWJlZC8ke3ZpZGVvSWR9YDtcXG4gICAgfVxcblxcbiAgfSBjYXRjaCAoZSkge1xcbiAgICByZXR1cm4gdXJsO1xcbiAgfVxcbiAgcmV0dXJuIHVybDtcXG59O1xcblxcbmZ1bmN0aW9uIGNuKC4uLmlucHV0czogQ2xhc3NWYWx1ZVtdKSB7XFxuICByZXR1cm4gdHdNZXJnZShjbHN4KGlucHV0cykpO1xcbn1cXG5cXG5jb25zdCBBcHBDb250ZXh0ID0gY3JlYXRlQ29udGV4dDxhbnk+KG51bGwpO1xcblxcbmNvbnN0IHVzZUZpbGVUb0Jhc2U2NCA9ICgpID0+IHtcXG4gIHJldHVybiAoZmlsZTogRmlsZSk6IFByb21pc2U8c3RyaW5nPiA9PiB7XFxuICAgIHJldHVybiBuZXcgUHJvbWlzZSgocmVzb2x2ZSwgcmVqZWN0KSA9PiB7XFxuICAgICAgY29uc3QgcmVhZGVyID0gbmV3IEZpbGVSZWFkZXIoKTtcXG4gICAgICByZWFkZXIub25sb2FkID0gKCkgPT4gcmVzb2x2ZShyZWFkZXIucmVzdWx0IGFzIHN0cmluZyk7XFxuICAgICAgcmVhZGVyLm9uZXJyb3IgPSByZWplY3Q7XFxuICAgICAgcmVhZGVyLnJlYWRBc0RhdGFVUkwoZmlsZSk7XFxuICAgIH0pO1xcbiAgfTtcXG59O1xcblxcbmNvbnN0IExvYWRpbmdHaWFudCA9ICgpID0+IChcXG4gIDxkaXYgY2xhc3NOYW1lPVxcXCJmaXhlZCBpbnNldC0wIGJnLVsjMDUwNTA1XSB6LVs5OTk5XSBmbGV4IGZsZXgtY29sIGl0ZW1zLWNlbnRlciBqdXN0aWZ5LWNlbnRlciBzcGFjZS15LThcXFwiPlxcbiAgICA8bW90aW9uLmRpdiBcXG4gICAgICBpbml0aWFsPXt7IHNjYWxlOiAwLjgsIG9wYWNpdHk6IDAgfX1cXG4gICAgICBhbmltYXRlPXt7IHNjYWxlOiBbMC44LCAxLjEsIDFdLCBvcGFjaXR5OiAxIH19XFxuICAgICAgdHJhbnNpdGlvbj17eyBkdXJhdGlvbjogMSwgcmVwZWF0OiBJbmZpbml0eSwgcmVwZWF0VHlwZTogXFxcInJldmVyc2VcXFwiIH19XFxuICAgICAgY2xhc3NOYW1lPVxcXCJyZWxhdGl2ZVxcXCJcXG4gICAgPlxcbiAgICAgIDxpbWcgc3JjPXtMT0dPX1VSTH0gcmVmZXJyZXJQb2xpY3k9XFxcIm5vLXJlZmVycmVyXFxcIiBjbGFzc05hbWU9XFxcInctMzIgaC0zMiByb3VuZGVkLTN4bCBib3JkZXItNCBib3JkZXItcmVkLTYwMCBzaGFkb3ctWzBfMF81MHB4X3JnYmEoMjM5LDY4LDY4LDAuNSldIG9iamVjdC1jb3ZlclxcXCIgLz5cXG4gICAgICA8bW90aW9uLmRpdiBcXG4gICAgICAgIGFuaW1hdGU9e3sgcm90YXRlOiAzNjAgfX1cXG4gICAgICAgIHRyYW5zaXRpb249e3sgZHVyYXRpb246IDQsIHJlcGVhdDogSW5maW5pdHksIGVhc2U6IFxcXCJsaW5lYXJcXFwiIH19XFxuICAgICAgICBjbGFzc05hbWU9XFxcImFic29sdXRlIC1pbnNldC00IGJvcmRlci0yIGJvcmRlci1kYXNoZWQgYm9yZGVyLXJlZC02MDAvMzAgcm91bmRlZC1mdWxsXFxcIlxcbiAgICAgIC8+XFxuICAgIDwvbW90aW9uLmRpdj5cXG4gICAgPGRpdiBjbGFzc05hbWU9XFxcImZsZXggZmxleC1jb2wgaXRlbXMtY2VudGVyIHNwYWNlLXktMlxcXCI+XFxuICAgICAgPGgyIGNsYXNzTmFtZT1cXFwidGV4dC0zeGwgZm9udC1ibGFjayB0ZXh0LXdoaXRlIGxvZ28tdGV4dC1nbG93IHRyYWNraW5nLXRpZ2h0ZXJcXFwiPti52YXZhNin2YI02KfZhNin2YbZitmF2Yo8L2gyPlxcbiAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IHNwYWNlLXgtMVxcXCI+XFxuICAgICAgICB7WzAsIDEsIDJdLm1hcCgoaSkgPT4gKFxcbiAgICAgICAgICA8bW90aW9uLmRpdlxcbiAgICAgICAgICAgIGtleT17aX1cXG4gICAgICAgICAgICBhbmltYXRlPXt7IHk6IFswLCAtMTAsIDBdIH19XFxuICAgICAgICAgICAgdHJhbnNpdGlvbj17eyBkdXJhdGlvbjogMC42LCByZXBlYXQ6IEluZmluaXR5LCBkZWxheTogaSAqIDAuMSB9fVxcbiAgICAgICAgICAgIGNsYXNzTmFtZT1cXFwidy0yIGgtMiBiZy1yZWQtNjAwIHJvdW5kZWQtZnVsbFxcXCJcXG4gICAgICAgICAgLz5cXG4gICAgICAgICkpfVxcbiAgICAgIDwvZGl2PlxcbiAgICA8L2Rpdj5cXG4gIDwvZGl2Plxcbik7XFxuXFxuY29uc3QgQXBwUHJvdmlkZXI6IFJlYWN0LkZDPHsgY2hpbGRyZW46IFJlYWN0LlJlYWN0Tm9kZSB9PiA9ICh7IGNoaWxkcmVuIH0pID0+IHtcXG4gIGNvbnN0IFt1c2VyLCBzZXRVc2VyXSA9IHVzZVN0YXRlPGFueSB8IG51bGw+KG51bGwpO1xcbiAgY29uc3QgW3ZpZGVvcywgc2V0VmlkZW9zXSA9IHVzZVN0YXRlPFZpZGVvW10+KFtdKTtcXG4gIGNvbnN0IFtib29rcywgc2V0Qm9va3NdID0gdXNlU3RhdGU8Qm9va1tdPihbXSk7XFxuICBjb25zdCBbc2Vhc29ucywgc2V0U2Vhc29uc10gPSB1c2VTdGF0ZTxTZWFzb25bXT4oW10pO1xcbiAgY29uc3QgW3BsYW5zLCBzZXRQbGFuc10gPSB1c2VTdGF0ZTxTdWJzY3JpcHRpb25QbGFuW10+KFtdKTtcXG4gIGNvbnN0IFtub3RpZmljYXRpb25zLCBzZXROb3RpZmljYXRpb25zXSA9IHVzZVN0YXRlPEFwcE5vdGlmaWNhdGlvbltdPihbXSk7XFxuICBjb25zdCBbcG9zdHMsIHNldFBvc3RzXSA9IHVzZVN0YXRlPFBvc3RbXT4oW10pO1xcbiAgY29uc3QgW2N1cnJlbnRWaWV3LCBzZXRDdXJyZW50Vmlld10gPSB1c2VTdGF0ZTxWaWV3PignaG9tZScpO1xcbiAgY29uc3QgW2lzQWRtaW4sIHNldElzQWRtaW5dID0gdXNlU3RhdGUoZmFsc2UpO1xcbiAgY29uc3QgW2xvYWRpbmcsIHNldExvYWRpbmddID0gdXNlU3RhdGUodHJ1ZSk7XFxuICBjb25zdCBbc2VsZWN0ZWRNZWRpYSwgc2V0U2VsZWN0ZWRNZWRpYV0gPSB1c2VTdGF0ZTxhbnk+KG51bGwpO1xcbiAgY29uc3QgW3NlbGVjdGVkU2Vhc29uLCBzZXRTZWxlY3RlZFNlYXNvbl0gPSB1c2VTdGF0ZTxTZWFzb24gfCBudWxsPihudWxsKTtcXG4gIGNvbnN0IFtsYW5ndWFnZSwgc2V0TGFuZ3VhZ2VdID0gdXNlU3RhdGU8J2FyJyB8ICdlbic+KCdhcicpO1xcbiAgY29uc3QgW3JlbWFpbmluZ01zLCBzZXRSZW1haW5pbmdNc10gPSB1c2VTdGF0ZTxudW1iZXI+KDApO1xcbiAgY29uc3QgW3Nob3dMb2dpbiwgc2V0U2hvd0xvZ2luXSA9IHVzZVN0YXRlKGZhbHNlKTtcXG4gIGNvbnN0IFtpc0xvZ2dlZCwgc2V0SXNMb2dnZWRdID0gdXNlU3RhdGUoZmFsc2UpO1xcbiAgY29uc3QgW2lzTWVudU9wZW4sIHNldElzTWVudU9wZW5dID0gdXNlU3RhdGUoZmFsc2UpO1xcbiAgY29uc3QgW2Nvb2tpZUFjY2VwdGVkLCBzZXRDb29raWVBY2NlcHRlZF0gPSB1c2VTdGF0ZShsb2NhbFN0b3JhZ2UuZ2V0SXRlbSgnY29va2llX2FjY2VwdGVkJykgPT09ICd0cnVlJyk7XFxuICBjb25zdCBbc2VhcmNoUXVlcnksIHNldFNlYXJjaFF1ZXJ5XSA9IHVzZVN0YXRlKFxcXCJcXFwiKTtcXG4gIGNvbnN0IFthZG1pbk5hbWUsIHNldEFkbWluTmFtZV0gPSB1c2VTdGF0ZSgn2YrYs9mJINmB2LHYrSDZhdmE2YMg2KfZhNi52YXYp9mE2YLZhycpO1xcblxcbiAgY29uc3QgdCA9IHVzZU1lbW8oKCkgPT4gKHRyYW5zbGF0aW9ucyBhcyBhbnkpW2xhbmd1YWdlXSwgW2xhbmd1YWdlXSk7XFxuXFxuICBjb25zdCBsb2dpbldpdGhMaW5rS2V5ID0gYXN5bmMgKGtleTogc3RyaW5nKSA9PiB7XFxuICAgIGNvbnN0IHEgPSBxdWVyeShjb2xsZWN0aW9uKGRiLCAndXNlcnMnKSwgd2hlcmUoJ2xpbmtLZXknLCAnPT0nLCBrZXkpKTtcXG4gICAgY29uc3Qgc25hcCA9IGF3YWl0IGdldERvY3MocSk7XFxuICAgIGlmICghc25hcC5lbXB0eSkge1xcbiAgICAgIGNvbnN0IHVzZXJEYXRhID0gc25hcC5kb2NzWzBdLmRhdGEoKTtcXG4gICAgICBjb25zdCB1c2VySWQgPSBzbmFwLmRvY3NbMF0uaWQ7XFxuICAgICAgbG9jYWxTdG9yYWdlLnNldEl0ZW0oJ2dpYW50X3VzZXJfaWQnLCB1c2VySWQpO1xcbiAgICAgIGxvY2FsU3RvcmFnZS5zZXRJdGVtKCdnaWFudF9sb2dnZWQnLCAndHJ1ZScpO1xcbiAgICAgIHdpbmRvdy5sb2NhdGlvbi5yZWxvYWQoKTsgLy8gUmVsb2FkIHRvIGFwcGx5IG5ldyB1c2VyIElEXFxuICAgICAgcmV0dXJuIHRydWU7XFxuICAgIH1cXG4gICAgcmV0dXJuIGZhbHNlO1xcbiAgfTtcXG5cXG4gIHVzZUVmZmVjdCgoKSA9PiB7XFxuICAgIGNvbnN0IGN1cnJlbnRMYW5nID0gKHRyYW5zbGF0aW9ucyBhcyBhbnkpW2xhbmd1YWdlXTtcXG4gICAgZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LmRpciA9IGN1cnJlbnRMYW5nLmRpcjtcXG4gICAgZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LmxhbmcgPSBsYW5ndWFnZTtcXG4gIH0sIFtsYW5ndWFnZV0pO1xcblxcbiAgdXNlRWZmZWN0KCgpID0+IHtcXG4gICAgbGV0IHNhdmVkSWQgPSBsb2NhbFN0b3JhZ2UuZ2V0SXRlbSgnZ2lhbnRfdXNlcl9pZCcpO1xcbiAgICBpZiAobG9jYWxTdG9yYWdlLmdldEl0ZW0oJ2dpYW50X2xvZ2dlZCcpID09PSAndHJ1ZScpIHNldElzTG9nZ2VkKHRydWUpO1xcbiAgICBpZiAoIXNhdmVkSWQpIHsgc2F2ZWRJZCA9IFxcXCJ1c2VyX1xcXCIgKyBEYXRlLm5vdygpOyBsb2NhbFN0b3JhZ2Uuc2V0SXRlbSgnZ2lhbnRfdXNlcl9pZCcsIHNhdmVkSWQpOyB9XFxuXFxuICAgIGNvbnN0IHVuc3ViVXNlciA9IG9uU25hcHNob3QoZG9jKGRiLCAndXNlcnMnLCBzYXZlZElkKSwgYXN5bmMgKHNuYXApID0+IHtcXG4gICAgICBpZiAoc25hcC5leGlzdHMoKSkge1xcbiAgICAgICAgY29uc3QgZGF0YSA9IHNuYXAuZGF0YSgpO1xcbiAgICAgICAgaWYgKGRhdGEuaXNCYW5uZWQpIHsgXFxuICAgICAgICAgIGFsZXJ0KFxcXCLYo9mG2Kog2YXYt9ix2YjYryDZhdmGINmH2LDZhyDZhdmF2YTZg9ipLlxcXCIpOyBcXG4gICAgICAgICAgc2V0SXNMb2dnZWQoZmFsc2UpOyBcXG4gICAgICAgICAgbG9jYWxTdG9yYWdlLnNldEl0ZW0oJ2dpYW50X2xvZ2dlZCcsICdmYWxzZScpO1xcbiAgICAgICAgICByZXR1cm47IFxcbiAgICAgICAgfVxcbiAgICAgICAgXFxuICAgICAgICAvLyBFbnN1cmUgbGlua0tleSBleGlzdHMgZm9yIGV4aXN0aW5nIHVzZXJzXFxuICAgICAgICBpZiAoIWRhdGEubGlua0tleSkge1xcbiAgICAgICAgICBjb25zdCBsaW5rS2V5ID0gXFxcIkdLLVxcXCIgKyBNYXRoLnJhbmRvbSgpLnRvU3RyaW5nKDM2KS5zdWJzdHJpbmcoMiwgMTApLnRvVXBwZXJDYXNlKCk7XFxuICAgICAgICAgIGF3YWl0IHVwZGF0ZURvYyhkb2MoZGIsICd1c2VycycsIHNhdmVkSWQpLCB7IGxpbmtLZXkgfSk7XFxuICAgICAgICB9XFxuXFxuICAgICAgICBzZXRVc2VyKHsgaWQ6IHNuYXAuaWQsIC4uLmRhdGEgfSk7XFxuICAgICAgICBpZiAoZGF0YS5uYW1lID09PSBhZG1pbk5hbWUgfHwgZGF0YS5uYW1lID09PSAn2YrYs9mJINmB2LHYrSDZhdmE2YMg2KfZhNi52YXYp9mE2YLZhycpIHNldElzQWRtaW4odHJ1ZSk7XFxuICAgICAgICBlbHNlIHNldElzQWRtaW4oZmFsc2UpO1xcblxcbiAgICAgICAgaWYgKGRhdGEuaXNTdWJzY3JpYmVkICYmIGRhdGEuc3Vic2NyaXB0aW9uRW5kRGF0ZSAmJiBOdW1iZXIoZGF0YS5zdWJzY3JpcHRpb25FbmREYXRlKSA8IERhdGUubm93KCkpIHtcXG4gICAgICAgICAgYXdhaXQgdXBkYXRlRG9jKGRvYyhkYiwgJ3VzZXJzJywgc2F2ZWRJZCksIHsgaXNTdWJzY3JpYmVkOiBmYWxzZSwgc3Vic2NyaXB0aW9uRW5kRGF0ZTogMCB9KTtcXG4gICAgICAgIH1cXG4gICAgICB9IGVsc2Uge1xcbiAgICAgICAgY29uc3QgbGlua0tleSA9IFxcXCJHSy1cXFwiICsgTWF0aC5yYW5kb20oKS50b1N0cmluZygzNikuc3Vic3RyaW5nKDIsIDEwKS50b1VwcGVyQ2FzZSgpO1xcbiAgICAgICAgY29uc3QgbmV3VXNlciA9IHsgaWQ6IHNhdmVkSWQsIG5hbWU6ICfYudmF2YTYp9mCINis2K/ZitivJywgcGhvdG9Vcmw6IExPR09fVVJMLCBpc1N1YnNjcmliZWQ6IGZhbHNlLCBjcmVhdGVkQXQ6IERhdGUubm93KCksIGRpc21pc3NlZE5vdGlmaWNhdGlvbnM6IFtdLCBsaW5rS2V5IH07XFxuICAgICAgICBzZXRVc2VyKG5ld1VzZXIgYXMgYW55KTtcXG4gICAgICAgIGF3YWl0IHNldERvYyhkb2MoZGIsICd1c2VycycsIHNhdmVkSWQpLCBuZXdVc2VyKTtcXG4gICAgICB9XFxuICAgICAgc2V0TG9hZGluZyhmYWxzZSk7XFxuICAgIH0sIChlcnJvcikgPT4ge1xcbiAgICAgIGNvbnNvbGUuZXJyb3IoXFxcIkZpcmViYXNlIEVycm9yOlxcXCIsIGVycm9yKTtcXG4gICAgICBzZXRMb2FkaW5nKGZhbHNlKTsgLy8gU3RvcCBsb2FkaW5nIG9uIGVycm9yXFxuICAgIH0pO1xcblxcbiAgICBjb25zdCB1bnN1YlNldHRpbmdzID0gb25TbmFwc2hvdChkb2MoZGIsICdzZXR0aW5ncycsICdhZG1pbicpLCAoc25hcCkgPT4ge1xcbiAgICAgIGlmIChzbmFwLmV4aXN0cygpKSB7XFxuICAgICAgICBzZXRBZG1pbk5hbWUoc25hcC5kYXRhKCkubmFtZSk7XFxuICAgICAgfVxcbiAgICB9KTtcXG5cXG4gICAgb25TbmFwc2hvdChxdWVyeShjb2xsZWN0aW9uKGRiLCAndmlkZW9zJyksIG9yZGVyQnkoJ2NyZWF0ZWRBdCcsICdkZXNjJykpLCBzID0+IHNldFZpZGVvcyhzLmRvY3MubWFwKGQgPT4gKHtpZDpkLmlkLCAuLi5kLmRhdGEoKX0gYXMgYW55KSkpKTtcXG4gICAgb25TbmFwc2hvdChxdWVyeShjb2xsZWN0aW9uKGRiLCAnYm9va3MnKSwgb3JkZXJCeSgnY3JlYXRlZEF0JywgJ2Rlc2MnKSksIHMgPT4gc2V0Qm9va3Mocy5kb2NzLm1hcChkID0+ICh7aWQ6ZC5pZCwgLi4uZC5kYXRhKCl9IGFzIGFueSkpKSk7XFxuICAgIG9uU25hcHNob3QocXVlcnkoY29sbGVjdGlvbihkYiwgJ3NlYXNvbnMnKSwgb3JkZXJCeSgnY3JlYXRlZEF0JywgJ2Rlc2MnKSksIHMgPT4gc2V0U2Vhc29ucyhzLmRvY3MubWFwKGQgPT4gKHtpZDpkLmlkLCAuLi5kLmRhdGEoKX0gYXMgYW55KSkpKTtcXG4gICAgb25TbmFwc2hvdChjb2xsZWN0aW9uKGRiLCAnc3Vic2NyaXB0aW9uX3BsYW5zJyksIHMgPT4gc2V0UGxhbnMocy5kb2NzLm1hcChkID0+ICh7aWQ6ZC5pZCwgLi4uZC5kYXRhKCl9IGFzIGFueSkpKSk7XFxuICAgIG9uU25hcHNob3QocXVlcnkoY29sbGVjdGlvbihkYiwgJ25vdGlmaWNhdGlvbnMnKSwgb3JkZXJCeSgndGltZXN0YW1wJywgJ2Rlc2MnKSksIHMgPT4gc2V0Tm90aWZpY2F0aW9ucyhzLmRvY3MubWFwKGQgPT4gKHtpZDpkLmlkLCAuLi5kLmRhdGEoKX0gYXMgYW55KSkpKTtcXG4gICAgb25TbmFwc2hvdChxdWVyeShjb2xsZWN0aW9uKGRiLCAncG9zdHMnKSwgb3JkZXJCeSgndGltZXN0YW1wJywgJ2Rlc2MnKSksIHMgPT4gc2V0UG9zdHMocy5kb2NzLm1hcChkID0+ICh7aWQ6ZC5pZCwgLi4uZC5kYXRhKCl9IGFzIGFueSkpKSk7XFxuXFxuICAgIHJldHVybiAoKSA9PiB7IHVuc3ViVXNlcigpOyB1bnN1YlNldHRpbmdzKCk7IH07XFxuICB9LCBbYWRtaW5OYW1lXSk7XFxuXFxuICB1c2VFZmZlY3QoKCkgPT4ge1xcbiAgICBsZXQgaW50ZXJ2YWw6IGFueTtcXG4gICAgaWYgKHVzZXI/LmlzU3Vic2NyaWJlZCAmJiB0eXBlb2YgdXNlcj8uc3Vic2NyaXB0aW9uRW5kRGF0ZSA9PT0gJ251bWJlcicgJiYgdXNlci5zdWJzY3JpcHRpb25FbmREYXRlID4gMCkge1xcbiAgICAgIGludGVydmFsID0gc2V0SW50ZXJ2YWwoKCkgPT4ge1xcbiAgICAgICAgY29uc3QgZGlmZiA9IE51bWJlcih1c2VyLnN1YnNjcmlwdGlvbkVuZERhdGUpIC0gRGF0ZS5ub3coKTtcXG4gICAgICAgIGlmIChkaWZmIDw9IDApIHsgXFxuICAgICAgICAgIHNldFJlbWFpbmluZ01zKDApOyBcXG4gICAgICAgICAgaWYgKGludGVydmFsKSBjbGVhckludGVydmFsKGludGVydmFsKTsgXFxuICAgICAgICB9IGVsc2UgeyBcXG4gICAgICAgICAgc2V0UmVtYWluaW5nTXMoZGlmZik7IFxcbiAgICAgICAgfVxcbiAgICAgIH0sIDEwMDApO1xcbiAgICB9IGVsc2UgeyBcXG4gICAgICBzZXRSZW1haW5pbmdNcygwKTsgXFxuICAgIH1cXG4gICAgcmV0dXJuICgpID0+IHsgaWYgKGludGVydmFsKSBjbGVhckludGVydmFsKGludGVydmFsKTsgfTtcXG4gIH0sIFt1c2VyXSk7XFxuXFxuICByZXR1cm4gKFxcbiAgICA8QXBwQ29udGV4dC5Qcm92aWRlciB2YWx1ZT17eyBcXG4gICAgICB1c2VyLCB2aWRlb3MsIGJvb2tzLCBzZWFzb25zLCBwbGFucywgbm90aWZpY2F0aW9ucywgY3VycmVudFZpZXcsIHNldFZpZXc6IHNldEN1cnJlbnRWaWV3LCBcXG4gICAgICBpc0FkbWluLCBsb2FkaW5nLCB0LCBzZWxlY3RlZE1lZGlhLCBzZXRTZWxlY3RlZE1lZGlhLFxcbiAgICAgIHNlbGVjdGVkU2Vhc29uLCBzZXRTZWxlY3RlZFNlYXNvbixcXG4gICAgICBsYW5ndWFnZSwgc2V0TGFuZ3VhZ2UsIHJlbWFpbmluZ01zLCBzaG93TG9naW4sIHNldFNob3dMb2dpbiwgaXNMb2dnZWQsIHNldElzTG9nZ2VkLCBcXG4gICAgICBwb3N0cywgaXNNZW51T3Blbiwgc2V0SXNNZW51T3BlbiwgY29va2llQWNjZXB0ZWQsIHNldENvb2tpZUFjY2VwdGVkLCBsb2dpbldpdGhMaW5rS2V5LFxcbiAgICAgIHNlYXJjaFF1ZXJ5LCBzZXRTZWFyY2hRdWVyeSwgYWRtaW5OYW1lXFxuICAgIH19PlxcbiAgICAgIDxBbmltYXRlUHJlc2VuY2UgbW9kZT1cXFwid2FpdFxcXCI+XFxuICAgICAgICB7bG9hZGluZyA/IDxMb2FkaW5nR2lhbnQga2V5PVxcXCJsb2FkZXJcXFwiIC8+IDogY2hpbGRyZW59XFxuICAgICAgPC9BbmltYXRlUHJlc2VuY2U+XFxuICAgIDwvQXBwQ29udGV4dC5Qcm92aWRlcj5cXG4gICk7XFxufTtcXG5cXG5jb25zdCBZb3VyQWNjb3VudCA9ICgpID0+IHtcXG4gIGNvbnN0IHsgdCwgdXNlciwgaXNBZG1pbiwgcmVtYWluaW5nTXMgfSA9IHVzZUNvbnRleHQoQXBwQ29udGV4dCk7XFxuICBjb25zdCBbY29waWVkLCBzZXRDb3BpZWRdID0gdXNlU3RhdGUoZmFsc2UpO1xcblxcbiAgY29uc3QgY29weVRvQ2xpcGJvYXJkID0gKCkgPT4ge1xcbiAgICBuYXZpZ2F0b3IuY2xpcGJvYXJkLndyaXRlVGV4dCh1c2VyPy5saW5rS2V5IHx8IFxcXCJcXFwiKTtcXG4gICAgc2V0Q29waWVkKHRydWUpO1xcbiAgICBzZXRUaW1lb3V0KCgpID0+IHNldENvcGllZChmYWxzZSksIDIwMDApO1xcbiAgfTtcXG5cXG4gIGNvbnN0IGZvcm1hdFRpbWUgPSAobXM6IG51bWJlcikgPT4ge1xcbiAgICBjb25zdCBzID0gTWF0aC5mbG9vcihtcyAvIDEwMDApO1xcbiAgICBjb25zdCBkID0gTWF0aC5mbG9vcihzIC8gODY0MDApO1xcbiAgICBjb25zdCBoID0gTWF0aC5mbG9vcigocyAlIDg2NDAwKSAvIDM2MDApO1xcbiAgICBjb25zdCBtID0gTWF0aC5mbG9vcigocyAlIDM2MDApIC8gNjApO1xcbiAgICBjb25zdCBzZWMgPSBzICUgNjA7XFxuICAgIHJldHVybiBgJHtkfSR7dC5kYXlzfSAke2h9OiR7bX06JHtzZWN9YDtcXG4gIH07XFxuXFxuICByZXR1cm4gKFxcbiAgICA8ZGl2IGNsYXNzTmFtZT1cXFwibWF4LXctMnhsIG14LWF1dG8gc3BhY2UteS04IGFuaW1hdGUtZmFkZS1pbiBwYi0yMCBweC00XFxcIj5cXG4gICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwidGV4dC1jZW50ZXIgc3BhY2UteS02XFxcIj5cXG4gICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJyZWxhdGl2ZSBpbmxpbmUtYmxvY2tcXFwiPlxcbiAgICAgICAgICA8aW1nIHNyYz17dXNlcj8ucGhvdG9VcmwgfHwgTE9HT19VUkx9IHJlZmVycmVyUG9saWN5PVxcXCJuby1yZWZlcnJlclxcXCIgY2xhc3NOYW1lPVxcXCJ3LTMyIGgtMzIgc206dy00OCBzbTpoLTQ4IHJvdW5kZWQtWzJyZW1dIHNtOnJvdW5kZWQtWzNyZW1dIGJvcmRlci00IGJvcmRlci1yZWQtNjAwIHNoYWRvdy0yeGwgb2JqZWN0LWNvdmVyIG14LWF1dG9cXFwiIC8+XFxuICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJhYnNvbHV0ZSAtYm90dG9tLTIgLXJpZ2h0LTIgYmctcmVkLTYwMCB0ZXh0LXdoaXRlIHAtMiByb3VuZGVkLXhsIHNoYWRvdy1sZ1xcXCI+XFxuICAgICAgICAgICAgPFNoaWVsZENoZWNrIHNpemU9ezIwfSAvPlxcbiAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgIDwvZGl2PlxcbiAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInNwYWNlLXktMlxcXCI+XFxuICAgICAgICAgIDxoMiBjbGFzc05hbWU9XFxcInRleHQtMnhsIHNtOnRleHQtNXhsIGZvbnQtYmxhY2sgdGV4dC13aGl0ZSBsb2dvLXRleHQtZ2xvd1xcXCI+e3VzZXI/Lm5hbWV9PC9oMj5cXG4gICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJ0ZXh0LXJlZC01MDAgZm9udC1ibGFjayB1cHBlcmNhc2UgdHJhY2tpbmctd2lkZXN0IHRleHQteHMgc206dGV4dC1zbVxcXCI+e2lzQWRtaW4gPyB0LmFkbWluUmFuayA6IHQudXNlclJhbmt9PC9wPlxcbiAgICAgICAgPC9kaXY+XFxuICAgICAgPC9kaXY+XFxuXFxuICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImdyaWQgZ2FwLTRcXFwiPlxcbiAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImJnLXdoaXRlLzUgYm9yZGVyIGJvcmRlci13aGl0ZS8xMCBwLTYgcm91bmRlZC0zeGwgc3BhY2UteS00XFxcIj5cXG4gICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImZsZXgganVzdGlmeS1iZXR3ZWVuIGl0ZW1zLWNlbnRlclxcXCI+XFxuICAgICAgICAgICAgPHNwYW4gY2xhc3NOYW1lPVxcXCJ0ZXh0LWdyYXktNTAwIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHRleHQtWzEwcHhdXFxcIj57dC5zdWJTdGF0dXN9PC9zcGFuPlxcbiAgICAgICAgICAgIDxzcGFuIGNsYXNzTmFtZT17YHB4LTMgcHktMSByb3VuZGVkLWZ1bGwgdGV4dC1bMTBweF0gZm9udC1ibGFjayB1cHBlcmNhc2UgJHt1c2VyPy5pc1N1YnNjcmliZWQgPyAnYmctZ3JlZW4tNjAwLzIwIHRleHQtZ3JlZW4tNTAwJyA6ICdiZy1yZWQtNjAwLzIwIHRleHQtcmVkLTUwMCd9YH0+XFxuICAgICAgICAgICAgICB7dXNlcj8uaXNTdWJzY3JpYmVkID8gdC5hY3RpdmUgOiB0LmV4cGlyZWR9XFxuICAgICAgICAgICAgPC9zcGFuPlxcbiAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAge3VzZXI/LmlzU3Vic2NyaWJlZCAmJiAoXFxuICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInNwYWNlLXktMlxcXCI+XFxuICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZmxleCBqdXN0aWZ5LWJldHdlZW4gaXRlbXMtY2VudGVyXFxcIj5cXG4gICAgICAgICAgICAgICAgPHNwYW4gY2xhc3NOYW1lPVxcXCJ0ZXh0LWdyYXktNTAwIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHRleHQtWzEwcHhdXFxcIj57dC5zdWJUeXBlfTwvc3Bhbj5cXG4gICAgICAgICAgICAgICAgPHNwYW4gY2xhc3NOYW1lPVxcXCJ0ZXh0LXdoaXRlIGZvbnQtYmxhY2sgdGV4dC1zbVxcXCI+e3VzZXIuc3Vic2NyaXB0aW9uVHlwZX08L3NwYW4+XFxuICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGp1c3RpZnktYmV0d2VlbiBpdGVtcy1jZW50ZXJcXFwiPlxcbiAgICAgICAgICAgICAgICA8c3BhbiBjbGFzc05hbWU9XFxcInRleHQtZ3JheS01MDAgZm9udC1ibGFjayB1cHBlcmNhc2UgdGV4dC1bMTBweF1cXFwiPnt0LnRpbWVMZWZ0fTwvc3Bhbj5cXG4gICAgICAgICAgICAgICAgPHNwYW4gY2xhc3NOYW1lPVxcXCJ0ZXh0LXdoaXRlIGZvbnQtbW9ubyB0ZXh0LXNtXFxcIj57cmVtYWluaW5nTXMgPiAwID8gZm9ybWF0VGltZShyZW1haW5pbmdNcykgOiBcXFwiMDA6MDA6MDBcXFwifTwvc3Bhbj5cXG4gICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICApfVxcbiAgICAgICAgPC9kaXY+XFxuXFxuICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiYmctd2hpdGUvNSBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIHAtNiByb3VuZGVkLTN4bCBzcGFjZS15LTRcXFwiPlxcbiAgICAgICAgICA8bGFiZWwgY2xhc3NOYW1lPVxcXCJ0ZXh0LWdyYXktNTAwIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHRleHQtWzEwcHhdIGJsb2NrXFxcIj57dC5saW5rS2V5fTwvbGFiZWw+XFxuICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGdhcC0yXFxcIj5cXG4gICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZmxleC0xIGJnLWJsYWNrLzQwIGJvcmRlciBib3JkZXItd2hpdGUvNSBwLTQgcm91bmRlZC14bCB0ZXh0LXdoaXRlIGZvbnQtbW9ubyB0ZXh0LXhzIHNtOnRleHQtc20gYnJlYWstYWxsIGZsZXggaXRlbXMtY2VudGVyIGp1c3RpZnktY2VudGVyXFxcIj5cXG4gICAgICAgICAgICAgIHt1c2VyPy5saW5rS2V5fVxcbiAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgIDxidXR0b24gb25DbGljaz17Y29weVRvQ2xpcGJvYXJkfSBjbGFzc05hbWU9XFxcImJnLXJlZC02MDAgdGV4dC13aGl0ZSBweC00IHJvdW5kZWQteGwgaG92ZXI6YmctcmVkLTcwMCB0cmFuc2l0aW9uLWFsbCBhY3RpdmU6c2NhbGUtOTVcXFwiPlxcbiAgICAgICAgICAgICAge2NvcGllZCA/IDxTaGllbGRDaGVjayBzaXplPXsxOH0gLz4gOiA8RXh0ZXJuYWxMaW5rIHNpemU9ezE4fSAvPn1cXG4gICAgICAgICAgICA8L2J1dHRvbj5cXG4gICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgIDxwIGNsYXNzTmFtZT1cXFwidGV4dC1bOXB4XSB0ZXh0LWdyYXktNjAwIGZvbnQtbWVkaXVtIHRleHQtY2VudGVyIGxlYWRpbmctcmVsYXhlZFxcXCI+XFxuICAgICAgICAgICAge3QuZGlyID09PSAncnRsJyBcXG4gICAgICAgICAgICAgID8gXFxcItin2LPYqtiu2K/ZhSDZh9iw2Kcg2KfZhNmF2YHYqtin2K0g2YTZhNiv2K7ZiNmEINil2YTZiSDYrdiz2KfYqNmDINmF2YYg2KPZiiDYrNmH2KfYsiDYotiu2LEuINit2KfZgdi4INi52YTZitmHINiz2LHYp9mLIVxcXCIgXFxuICAgICAgICAgICAgICA6IFxcXCJVc2UgdGhpcyBrZXkgdG8gYWNjZXNzIHlvdXIgYWNjb3VudCBmcm9tIGFueSBvdGhlciBkZXZpY2UuIEtlZXAgaXQgc2VjcmV0IVxcXCJ9XFxuICAgICAgICAgIDwvcD5cXG4gICAgICAgIDwvZGl2PlxcbiAgICAgIDwvZGl2PlxcbiAgICA8L2Rpdj5cXG4gICk7XFxufTtcXG5cXG5jb25zdCBGaWxlSW5wdXQgPSAoeyBsYWJlbCwgb25WYWx1ZUNoYW5nZSwgcGxhY2Vob2xkZXIsIHZhbHVlIH06IHsgbGFiZWw6IHN0cmluZywgb25WYWx1ZUNoYW5nZTogKHZhbDogc3RyaW5nKSA9PiB2b2lkLCBwbGFjZWhvbGRlcjogc3RyaW5nLCB2YWx1ZT86IHN0cmluZyB9KSA9PiB7XFxuICBjb25zdCBbbW9kZSwgc2V0TW9kZV0gPSB1c2VTdGF0ZTwndXJsJyB8ICdkZXZpY2UnPigndXJsJyk7XFxuICBjb25zdCBmaWxlUmVmID0gdXNlUmVmPEhUTUxJbnB1dEVsZW1lbnQ+KG51bGwpO1xcbiAgY29uc3QgZmlsZVRvQmFzZTY0ID0gdXNlRmlsZVRvQmFzZTY0KCk7XFxuXFxuICBjb25zdCBoYW5kbGVEZXZpY2UgPSBhc3luYyAoZTogUmVhY3QuQ2hhbmdlRXZlbnQ8SFRNTElucHV0RWxlbWVudD4pID0+IHtcXG4gICAgY29uc3QgZmlsZSA9IGUudGFyZ2V0LmZpbGVzPy5bMF07XFxuICAgIGlmIChmaWxlKSB7XFxuICAgICAgY29uc3QgYjY0ID0gYXdhaXQgZmlsZVRvQmFzZTY0KGZpbGUgYXMgRmlsZSk7XFxuICAgICAgb25WYWx1ZUNoYW5nZShiNjQpO1xcbiAgICB9XFxuICB9O1xcblxcbiAgcmV0dXJuIChcXG4gICAgPGRpdiBjbGFzc05hbWU9XFxcInNwYWNlLXktMlxcXCI+XFxuICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImZsZXgganVzdGlmeS1iZXR3ZWVuIGl0ZW1zLWNlbnRlciBweC0xXFxcIj5cXG4gICAgICAgIDxsYWJlbCBjbGFzc05hbWU9XFxcInRleHQteHMgZm9udC1ibGFjayB1cHBlcmNhc2UgdGV4dC1ncmF5LTUwMFxcXCI+e2xhYmVsfTwvbGFiZWw+XFxuICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZmxleCBnYXAtMlxcXCI+XFxuICAgICAgICAgIDxidXR0b24gb25DbGljaz17KCkgPT4gc2V0TW9kZSgndXJsJyl9IGNsYXNzTmFtZT17YHAtMSBweC0zIHJvdW5kZWQtbGcgdGV4dC1bOXB4XSBmb250LWJsYWNrIHVwcGVyY2FzZSB0cmFuc2l0aW9uLWFsbCAke21vZGUgPT09ICd1cmwnID8gJ2JnLXJlZC02MDAgdGV4dC13aGl0ZScgOiAnYmctd2hpdGUvNSB0ZXh0LWdyYXktNjAwJ31gfT48R2xvYmUyIHNpemU9ezEyfSBjbGFzc05hbWU9XFxcImlubGluZSBtci0xXFxcIi8+IFVSTDwvYnV0dG9uPlxcbiAgICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9eygpID0+IHNldE1vZGUoJ2RldmljZScpfSBjbGFzc05hbWU9e2BwLTEgcHgtMyByb3VuZGVkLWxnIHRleHQtWzlweF0gZm9udC1ibGFjayB1cHBlcmNhc2UgdHJhbnNpdGlvbi1hbGwgJHttb2RlID09PSAnZGV2aWNlJyA/ICdiZy1yZWQtNjAwIHRleHQtd2hpdGUnIDogJ2JnLXdoaXRlLzUgdGV4dC1ncmF5LTYwMCd9YH0+PEhhcmREcml2ZSBzaXplPXsxMn0gY2xhc3NOYW1lPVxcXCJpbmxpbmUgbXItMVxcXCIvPiBEZXZpY2U8L2J1dHRvbj5cXG4gICAgICAgIDwvZGl2PlxcbiAgICAgIDwvZGl2PlxcbiAgICAgIHttb2RlID09PSAndXJsJyA/IChcXG4gICAgICAgIDxpbnB1dCB2YWx1ZT17dmFsdWV9IHBsYWNlaG9sZGVyPXtwbGFjZWhvbGRlcn0gb25DaGFuZ2U9e2UgPT4gb25WYWx1ZUNoYW5nZShlLnRhcmdldC52YWx1ZSl9IGNsYXNzTmFtZT1cXFwidy1mdWxsIGJnLXdoaXRlLzUgYm9yZGVyIGJvcmRlci13aGl0ZS8xMCBwLTQgcm91bmRlZC14bCB0ZXh0LXdoaXRlIG91dGxpbmUtbm9uZSBmb2N1czpib3JkZXItcmVkLTYwMCB0cmFuc2l0aW9uLWFsbCB0ZXh0LXhzXFxcIiAvPlxcbiAgICAgICkgOiAoXFxuICAgICAgICA8ZGl2IG9uQ2xpY2s9eygpID0+IGZpbGVSZWYuY3VycmVudD8uY2xpY2soKX0gY2xhc3NOYW1lPVxcXCJ3LWZ1bGwgYmctd2hpdGUvNSBib3JkZXItMiBib3JkZXItZGFzaGVkIGJvcmRlci13aGl0ZS8xMCBwLTQgcm91bmRlZC14bCB0ZXh0LWNlbnRlciBjdXJzb3ItcG9pbnRlciBob3Zlcjpib3JkZXItcmVkLTYwMC81MCB0cmFuc2l0aW9uLWFsbCB0ZXh0LWdyYXktNTAwIHRleHQtWzEwcHhdXFxcIj5cXG4gICAgICAgICAge3ZhbHVlID8gXFxcItiq2YUg2KfYrtiq2YrYp9ixINmF2YTZgVxcXCIgOiBcXFwiQ2xpY2sgdG8gVXBsb2FkIEZyb20gRGV2aWNlXFxcIn1cXG4gICAgICAgICAgPGlucHV0IHR5cGU9XFxcImZpbGVcXFwiIHJlZj17ZmlsZVJlZn0gY2xhc3NOYW1lPVxcXCJoaWRkZW5cXFwiIG9uQ2hhbmdlPXtoYW5kbGVEZXZpY2V9IC8+XFxuICAgICAgICA8L2Rpdj5cXG4gICAgICApfVxcbiAgICA8L2Rpdj5cXG4gICk7XFxufTtcXG5cXG5jb25zdCBBZG1pblBhbmVsID0gKCkgPT4ge1xcbiAgY29uc3QgeyB0LCB2aWRlb3MsIGJvb2tzLCBwbGFucywgaXNBZG1pbiwgcG9zdHMsIG5vdGlmaWNhdGlvbnMsIHNlYXNvbnMsIGFkbWluTmFtZSB9ID0gdXNlQ29udGV4dChBcHBDb250ZXh0KTtcXG4gIGNvbnN0IFt0YWIsIHNldFRhYl0gPSB1c2VTdGF0ZTwncmVxdWVzdHMnIHwgJ2NvbnRlbnQnIHwgJ3BsYW5zJyB8ICd1c2VycycgfCAncG9zdHMnIHwgJ2NvbW1lbnRzJyB8ICdub3RpZnMnIHwgJ3NlYXNvbnMnIHwgJ3NldHRpbmdzJyB8ICdjb2RlJz4oJ3JlcXVlc3RzJyk7XFxuICBjb25zdCBbc291cmNlQ29kZSwgc2V0U291cmNlQ29kZV0gPSB1c2VTdGF0ZTx7IFtrZXk6IHN0cmluZ106IHN0cmluZyB9Pih7fSk7XFxuICBjb25zdCBbbG9hZGluZ0NvZGUsIHNldExvYWRpbmdDb2RlXSA9IHVzZVN0YXRlKGZhbHNlKTtcXG5cXG4gIHVzZUVmZmVjdCgoKSA9PiB7XFxuICAgIGlmICh0YWIgPT09ICdjb2RlJyAmJiBPYmplY3Qua2V5cyhzb3VyY2VDb2RlKS5sZW5ndGggPT09IDApIHtcXG4gICAgICBmZXRjaENvZGUoKTtcXG4gICAgfVxcbiAgfSwgW3RhYl0pO1xcblxcbiAgY29uc3QgZmV0Y2hDb2RlID0gYXN5bmMgKCkgPT4ge1xcbiAgICBzZXRMb2FkaW5nQ29kZSh0cnVlKTtcXG4gICAgY29uc3QgZmlsZXMgPSBbJ0FwcC50c3gnLCAnZmlyZWJhc2UudHMnLCAndHlwZXMudHMnXTtcXG4gICAgY29uc3QgY29kZTogeyBba2V5OiBzdHJpbmddOiBzdHJpbmcgfSA9IHt9O1xcbiAgICBmb3IgKGNvbnN0IGYgb2YgZmlsZXMpIHtcXG4gICAgICB0cnkge1xcbiAgICAgICAgY29uc3QgcmVzID0gYXdhaXQgZmV0Y2goYC8ke2Z9P3Jhd2ApO1xcbiAgICAgICAgaWYgKHJlcy5vaykgY29kZVtmXSA9IGF3YWl0IHJlcy50ZXh0KCk7XFxuICAgICAgfSBjYXRjaCAoZSkge1xcbiAgICAgICAgY29uc29sZS5lcnJvcihlKTtcXG4gICAgICB9XFxuICAgIH1cXG4gICAgc2V0U291cmNlQ29kZShjb2RlKTtcXG4gICAgc2V0TG9hZGluZ0NvZGUoZmFsc2UpO1xcbiAgfTtcXG4gIGNvbnN0IFtyZXFzLCBzZXRSZXFzXSA9IHVzZVN0YXRlPGFueVtdPihbXSk7XFxuICBjb25zdCBbdXNlcnMsIHNldFVzZXJzXSA9IHVzZVN0YXRlPGFueVtdPihbXSk7XFxuICBjb25zdCBmaWxlVG9CYXNlNjQgPSB1c2VGaWxlVG9CYXNlNjQoKTtcXG4gIFxcbiAgY29uc3QgW2VkaXRpbmdQb3N0SWQsIHNldEVkaXRpbmdQb3N0SWRdID0gdXNlU3RhdGU8c3RyaW5nIHwgbnVsbD4obnVsbCk7XFxuICBjb25zdCBbbmV3UG9zdCwgc2V0TmV3UG9zdF0gPSB1c2VTdGF0ZTx7dGl0bGU6IHN0cmluZywgY29udGVudDogc3RyaW5nLCBpbWFnZXM6IHN0cmluZ1tdLCBzb3VyY2VVcmw6IHN0cmluZ30+KHsgdGl0bGU6IFxcXCJcXFwiLCBjb250ZW50OiBcXFwiXFxcIiwgaW1hZ2VzOiBbXSwgc291cmNlVXJsOiBcXFwiXFxcIiB9KTtcXG4gIGNvbnN0IFtlZGl0aW5nVmlkSWQsIHNldEVkaXRpbmdWaWRJZF0gPSB1c2VTdGF0ZTxzdHJpbmcgfCBudWxsPihudWxsKTtcXG4gIGNvbnN0IFtuZXdWaWQsIHNldE5ld1ZpZF0gPSB1c2VTdGF0ZSh7IHRpdGxlOiBcXFwiXFxcIiwgZGVzY3JpcHRpb246IFxcXCJcXFwiLCB0aHVtYm5haWxVcmw6IFxcXCJcXFwiLCB2aWRlb1VybDogXFxcIlxcXCIsIHNvdXJjZVVybDogXFxcIlxcXCIsIGNhdGVnb3J5OiAnb3BlbicgYXMgQ2F0ZWdvcnksIGFsbG93RG93bmxvYWQ6IGZhbHNlIH0pO1xcbiAgY29uc3QgW2VkaXRpbmdCb29rSWQsIHNldEVkaXRpbmdCb29rSWRdID0gdXNlU3RhdGU8c3RyaW5nIHwgbnVsbD4obnVsbCk7XFxuICBjb25zdCBbbmV3Qm9vaywgc2V0TmV3Qm9va10gPSB1c2VTdGF0ZSh7IHRpdGxlOiBcXFwiXFxcIiwgZGVzY3JpcHRpb246IFxcXCJcXFwiLCB0aHVtYm5haWxVcmw6IFxcXCJcXFwiLCBib29rVXJsOiBcXFwiXFxcIiwgc291cmNlVXJsOiBcXFwiXFxcIiwgY2F0ZWdvcnk6ICdvcGVuJyBhcyBDYXRlZ29yeSwgYWxsb3dEb3dubG9hZDogZmFsc2UgfSk7XFxuICBjb25zdCBbZWRpdGluZ1BsYW5JZCwgc2V0RWRpdGluZ1BsYW5JZF0gPSB1c2VTdGF0ZTxzdHJpbmcgfCBudWxsPihudWxsKTtcXG4gIGNvbnN0IFtuZXdQbGFuLCBzZXROZXdQbGFuXSA9IHVzZVN0YXRlKHsgbmFtZTogXFxcIlxcXCIsIHByaWNlOiAwLCB3aGF0c2FwcDogXFxcIlxcXCIsIGR1cmF0aW9uOiAzMCwgdW5pdDogJ2RheXMnIGFzIER1cmF0aW9uVW5pdCB9KTtcXG4gIGNvbnN0IFtlZGl0aW5nU2Vhc29uSWQsIHNldEVkaXRpbmdTZWFzb25JZF0gPSB1c2VTdGF0ZTxzdHJpbmcgfCBudWxsPihudWxsKTtcXG4gIGNvbnN0IFtuZXdTZWFzb24sIHNldE5ld1NlYXNvbl0gPSB1c2VTdGF0ZSh7IHRpdGxlOiBcXFwiXFxcIiwgZGVzY3JpcHRpb246IFxcXCJcXFwiLCB0aHVtYm5haWxVcmw6IFxcXCJcXFwiLCBjYXRlZ29yeTogJ29wZW4nIGFzIENhdGVnb3J5LCB2aWRlb0lkczogW10gYXMgc3RyaW5nW10gfSk7XFxuICBjb25zdCBbYWxsQ29tbWVudHMsIHNldEFsbENvbW1lbnRzXSA9IHVzZVN0YXRlPGFueVtdPihbXSk7XFxuICBjb25zdCBbbmV3QWRtaW5OYW1lLCBzZXROZXdBZG1pbk5hbWVdID0gdXNlU3RhdGUoYWRtaW5OYW1lKTtcXG5cXG4gIHVzZUVmZmVjdCgoKSA9PiB7XFxuICAgIHNldE5ld0FkbWluTmFtZShhZG1pbk5hbWUpO1xcbiAgfSwgW2FkbWluTmFtZV0pO1xcblxcbiAgY29uc3QgW2lzRG93bmxvYWRpbmcsIHNldElzRG93bmxvYWRpbmddID0gdXNlU3RhdGUoZmFsc2UpO1xcbiAgY29uc3QgW2Rvd25sb2FkU3RhdHVzLCBzZXREb3dubG9hZFN0YXR1c10gPSB1c2VTdGF0ZTxzdHJpbmcgfCBudWxsPihudWxsKTtcXG5cXG4gIGNvbnN0IGRvd25sb2FkUHJvamVjdEZpbGVzID0gYXN5bmMgKCkgPT4ge1xcbiAgICBzZXRJc0Rvd25sb2FkaW5nKHRydWUpO1xcbiAgICBzZXREb3dubG9hZFN0YXR1cyhcXFwi2KzYp9ix2Yog2KrYrdi22YrYsSDYp9mE2YXZhNmB2KfYqi4uLlxcXCIpO1xcbiAgICBjb25zdCB6aXAgPSBuZXcgSlNaaXAoKTtcXG4gICAgY29uc3QgZmlsZXMgPSBbXFxuICAgICAgeyBuYW1lOiAnQXBwLnRzeCcsIHBhdGg6ICcvQXBwLnRzeCcgfSxcXG4gICAgICB7IG5hbWU6ICdmaXJlYmFzZS50cycsIHBhdGg6ICcvZmlyZWJhc2UudHMnIH0sXFxuICAgICAgeyBuYW1lOiAnaW5kZXguaHRtbCcsIHBhdGg6ICcvaW5kZXguaHRtbCcgfSxcXG4gICAgICB7IG5hbWU6ICdpbmRleC50c3gnLCBwYXRoOiAnL2luZGV4LnRzeCcgfSxcXG4gICAgICB7IG5hbWU6ICdtZXRhZGF0YS5qc29uJywgcGF0aDogJy9tZXRhZGF0YS5qc29uJyB9LFxcbiAgICAgIHsgbmFtZTogJ3BhY2thZ2UuanNvbicsIHBhdGg6ICcvcGFja2FnZS5qc29uJyB9LFxcbiAgICAgIHsgbmFtZTogJ3RzY29uZmlnLmpzb24nLCBwYXRoOiAnL3RzY29uZmlnLmpzb24nIH0sXFxuICAgICAgeyBuYW1lOiAndHlwZXMudHMnLCBwYXRoOiAnL3R5cGVzLnRzJyB9LFxcbiAgICAgIHsgbmFtZTogJ3ZpdGUuY29uZmlnLnRzJywgcGF0aDogJy92aXRlLmNvbmZpZy50cycgfSxcXG4gICAgICB7IG5hbWU6ICcuZ2l0aWdub3JlJywgcGF0aDogJy8uZ2l0aWdub3JlJyB9LFxcbiAgICAgIHsgbmFtZTogJ25ldGxpZnkudG9tbCcsIHBhdGg6ICcvbmV0bGlmeS50b21sJyB9LFxcbiAgICAgIHsgbmFtZTogJy5udm1yYycsIHBhdGg6ICcvLm52bXJjJyB9XFxuICAgIF07XFxuICAgIFxcbiAgICBsZXQgYXBwQ29udGVudCA9ICcnO1xcbiAgICBsZXQgZmlyZWJhc2VDb250ZW50ID0gJyc7XFxuICAgIGxldCB0eXBlc0NvbnRlbnQgPSAnJztcXG4gICAgbGV0IGluZGV4SHRtbENvbnRlbnQgPSAnJztcXG5cXG4gICAgZm9yIChjb25zdCBmaWxlIG9mIGZpbGVzKSB7XFxuICAgICAgdHJ5IHtcXG4gICAgICAgIGNvbnN0IHJlc3BvbnNlID0gYXdhaXQgZmV0Y2goYCR7ZmlsZS5wYXRofSR7ZmlsZS5wYXRoLm1hdGNoKC9cXFxcLih0c3g/fGpzeD98Y3NzKSQvKSA/ICc/cmF3JyA6ICcnfWApO1xcbiAgICAgICAgaWYgKHJlc3BvbnNlLm9rKSB7XFxuICAgICAgICAgIGxldCBjb250ZW50ID0gYXdhaXQgcmVzcG9uc2UudGV4dCgpO1xcbiAgICAgICAgICBpZiAoY29udGVudC5zdGFydHNXaXRoKCdleHBvcnQgZGVmYXVsdCBcXFwiJykgJiYgY29udGVudC5lbmRzV2l0aCgnXFxcIicpKSB7XFxuICAgICAgICAgICAgIHRyeSB7XFxuICAgICAgICAgICAgICAgY29uc3Qgc3RyaW5nTGl0ZXJhbCA9IGNvbnRlbnQucmVwbGFjZSgvXmV4cG9ydCBkZWZhdWx0IC8sICcnKS5yZXBsYWNlKC87JC8sICcnKTtcXG4gICAgICAgICAgICAgICBjb250ZW50ID0gSlNPTi5wYXJzZShzdHJpbmdMaXRlcmFsKTtcXG4gICAgICAgICAgICAgfSBjYXRjaCAoZSkge1xcbiAgICAgICAgICAgICAgIGNvbnRlbnQgPSBjb250ZW50LnJlcGxhY2UoL15leHBvcnQgZGVmYXVsdCBcXFwiLywgJycpLnJlcGxhY2UoL1xcXCIkLywgJycpLnJlcGxhY2UoL1xcXFxcXFxcbi9nLCAnXFxcXG4nKS5yZXBsYWNlKC9cXFxcXFxcXFxcXCIvZywgJ1xcXCInKTtcXG4gICAgICAgICAgICAgfVxcbiAgICAgICAgICB9XFxuICAgICAgICAgIFxcbiAgICAgICAgICBpZiAoZmlsZS5uYW1lID09PSAnQXBwLnRzeCcpIGFwcENvbnRlbnQgPSBjb250ZW50O1xcbiAgICAgICAgICBpZiAoZmlsZS5uYW1lID09PSAnZmlyZWJhc2UudHMnKSBmaXJlYmFzZUNvbnRlbnQgPSBjb250ZW50O1xcbiAgICAgICAgICBpZiAoZmlsZS5uYW1lID09PSAndHlwZXMudHMnKSB0eXBlc0NvbnRlbnQgPSBjb250ZW50O1xcbiAgICAgICAgICBpZiAoZmlsZS5uYW1lID09PSAnaW5kZXguaHRtbCcpIGluZGV4SHRtbENvbnRlbnQgPSBjb250ZW50O1xcblxcbiAgICAgICAgICAvLyBBZGQgc291cmNlIGZpbGVzIHRvIGEgJ3NvdXJjZScgZGlyZWN0b3J5IGluIHRoZSB6aXBcXG4gICAgICAgICAgemlwLmZpbGUoYHNvdXJjZS8ke2ZpbGUubmFtZX1gLCBjb250ZW50KTtcXG4gICAgICAgIH1cXG4gICAgICB9IGNhdGNoIChlcnIpIHtcXG4gICAgICAgIGNvbnNvbGUuZXJyb3IoYEZhaWxlZCB0byBmZXRjaCAke2ZpbGUubmFtZX1gLCBlcnIpO1xcbiAgICAgIH1cXG4gICAgfVxcblxcbiAgICAvLyBDcmVhdGUgU3RhbmRhbG9uZSBWZXJzaW9uXFxuICAgIGNvbnN0IGNsZWFuVHlwZXMgPSB0eXBlc0NvbnRlbnQucmVwbGFjZSgvZXhwb3J0XFxcXHMrL2csICcnKTtcXG4gICAgY29uc3QgY2xlYW5GaXJlYmFzZSA9IGZpcmViYXNlQ29udGVudFxcbiAgICAgIC5yZXBsYWNlKC9pbXBvcnRbXFxcXHNcXFxcU10qP2Zyb21cXFxccytbXFxcIiddZmlyZWJhc2VcXFxcLy4qW1xcXCInXTs/L2csICcnKVxcbiAgICAgIC5yZXBsYWNlKC9leHBvcnRcXFxccysvZywgJycpO1xcbiAgICBjb25zdCBjbGVhbkFwcCA9IGFwcENvbnRlbnRcXG4gICAgICAucmVwbGFjZSgvaW1wb3J0W1xcXFxzXFxcXFNdKj9mcm9tXFxcXHMrWydcXFwiXVxcXFwuXFxcXC8uKlsnXFxcIl07Py9nLCAnJylcXG4gICAgICAucmVwbGFjZSgvaW1wb3J0W1xcXFxzXFxcXFNdKj9mcm9tXFxcXHMrWydcXFwiXWZpcmViYXNlXFxcXC8uKlsnXFxcIl07Py9nLCAnJylcXG4gICAgICAucmVwbGFjZSgvaW1wb3J0W1xcXFxzXFxcXFNdKj9mcm9tXFxcXHMrWydcXFwiXWx1Y2lkZS1yZWFjdFsnXFxcIl07Py9nLCAnJylcXG4gICAgICAucmVwbGFjZSgvaW1wb3J0W1xcXFxzXFxcXFNdKj9mcm9tXFxcXHMrWydcXFwiXWZyYW1lci1tb3Rpb25bJ1xcXCJdOz8vZywgJycpXFxuICAgICAgLnJlcGxhY2UoL2ltcG9ydFtcXFxcc1xcXFxTXSo/ZnJvbVxcXFxzK1snXFxcIl1jbHN4WydcXFwiXTs/L2csICcnKVxcbiAgICAgIC5yZXBsYWNlKC9pbXBvcnRbXFxcXHNcXFxcU10qP2Zyb21cXFxccytbJ1xcXCJddGFpbHdpbmQtbWVyZ2VbJ1xcXCJdOz8vZywgJycpXFxuICAgICAgLnJlcGxhY2UoL2ltcG9ydFtcXFxcc1xcXFxTXSo/ZnJvbVxcXFxzK1snXFxcIl1qc3ppcFsnXFxcIl07Py9nLCAnJylcXG4gICAgICAucmVwbGFjZSgvaW1wb3J0W1xcXFxzXFxcXFNdKj9mcm9tXFxcXHMrWydcXFwiXWZpbGUtc2F2ZXJbJ1xcXCJdOz8vZywgJycpXFxuICAgICAgLnJlcGxhY2UoL2ltcG9ydFtcXFxcc1xcXFxTXSo/UmVhY3QsP1xcXFxzKlxcXFx7W1xcXFxzXFxcXFNdKj9cXFxcfVxcXFxzK2Zyb21cXFxccytbJ1xcXCJdcmVhY3RbJ1xcXCJdOz8vZywgJycpXFxuICAgICAgLnJlcGxhY2UoL2V4cG9ydFxcXFxzK2RlZmF1bHRcXFxccytmdW5jdGlvblxcXFxzK0FwcFxcXFwoXFxcXClcXFxccytcXFxcey9nLCAnZnVuY3Rpb24gQXBwKCkgeycpXFxuICAgICAgLnJlcGxhY2UoL2V4cG9ydFxcXFxzK2NvbnN0XFxcXHMrL2csICdjb25zdCAnKVxcbiAgICAgIC5yZXBsYWNlKC9leHBvcnRcXFxccytpbnRlcmZhY2VcXFxccysvZywgJ2ludGVyZmFjZSAnKVxcbiAgICAgIC5yZXBsYWNlKC9leHBvcnRcXFxccyt0eXBlXFxcXHMrL2csICd0eXBlICcpO1xcblxcbiAgICBjb25zdCBzdGFuZGFsb25lSHRtbCA9IGA8IURPQ1RZUEUgaHRtbD5cXG48aHRtbCBsYW5nPVxcXCJhclxcXCIgZGlyPVxcXCJydGxcXFwiPlxcbjxoZWFkPlxcbiAgICA8bWV0YSBjaGFyc2V0PVxcXCJVVEYtOFxcXCIgLz5cXG4gICAgPG1ldGEgbmFtZT1cXFwidmlld3BvcnRcXFwiIGNvbnRlbnQ9XFxcIndpZHRoPWRldmljZS13aWR0aCwgaW5pdGlhbC1zY2FsZT0xLjBcXFwiIC8+XFxuICAgIDx0aXRsZT5BbmltZTRHaWFudCAtINi52YXZhNin2YIg2KfZhNin2YbZitmF2Yo8L3RpdGxlPlxcbiAgICA8c2NyaXB0IHNyYz1cXFwiaHR0cHM6Ly9jZG4udGFpbHdpbmRjc3MuY29tXFxcIj48L3NjcmlwdD5cXG4gICAgPHNjcmlwdCBzcmM9XFxcImh0dHBzOi8vdW5wa2cuY29tL0BiYWJlbC9zdGFuZGFsb25lL2JhYmVsLm1pbi5qc1xcXCI+PC9zY3JpcHQ+XFxuICAgIDxzY3JpcHQgdHlwZT1cXFwiaW1wb3J0bWFwXFxcIj5cXG4gICAge1xcbiAgICAgIFxcXCJpbXBvcnRzXFxcIjoge1xcbiAgICAgICAgXFxcInJlYWN0XFxcIjogXFxcImh0dHBzOi8vZXNtLnNoL3JlYWN0QDE4XFxcIixcXG4gICAgICAgIFxcXCJyZWFjdC1kb21cXFwiOiBcXFwiaHR0cHM6Ly9lc20uc2gvcmVhY3QtZG9tQDE4XFxcIixcXG4gICAgICAgIFxcXCJyZWFjdC1kb20vY2xpZW50XFxcIjogXFxcImh0dHBzOi8vZXNtLnNoL3JlYWN0LWRvbUAxOC9jbGllbnRcXFwiLFxcbiAgICAgICAgXFxcImZpcmViYXNlL2FwcFxcXCI6IFxcXCJodHRwczovL2VzbS5zaC9maXJlYmFzZUAxMC9hcHBcXFwiLFxcbiAgICAgICAgXFxcImZpcmViYXNlL2ZpcmVzdG9yZVxcXCI6IFxcXCJodHRwczovL2VzbS5zaC9maXJlYmFzZUAxMC9maXJlc3RvcmVcXFwiLFxcbiAgICAgICAgXFxcImx1Y2lkZS1yZWFjdFxcXCI6IFxcXCJodHRwczovL2VzbS5zaC9sdWNpZGUtcmVhY3RcXFwiLFxcbiAgICAgICAgXFxcImZyYW1lci1tb3Rpb25cXFwiOiBcXFwiaHR0cHM6Ly9lc20uc2gvZnJhbWVyLW1vdGlvblxcXCIsXFxuICAgICAgICBcXFwiY2xzeFxcXCI6IFxcXCJodHRwczovL2VzbS5zaC9jbHN4XFxcIixcXG4gICAgICAgIFxcXCJ0YWlsd2luZC1tZXJnZVxcXCI6IFxcXCJodHRwczovL2VzbS5zaC90YWlsd2luZC1tZXJnZVxcXCIsXFxuICAgICAgICBcXFwianN6aXBcXFwiOiBcXFwiaHR0cHM6Ly9lc20uc2gvanN6aXBcXFwiLFxcbiAgICAgICAgXFxcImZpbGUtc2F2ZXJcXFwiOiBcXFwiaHR0cHM6Ly9lc20uc2gvZmlsZS1zYXZlclxcXCJcXG4gICAgICB9XFxuICAgIH1cXG4gICAgPC9zY3JpcHQ+XFxuICAgIDxsaW5rIGhyZWY9XFxcImh0dHBzOi8vZm9udHMuZ29vZ2xlYXBpcy5jb20vY3NzMj9mYW1pbHk9Q2Fpcm86d2dodEA0MDA7NzAwOzkwMCZkaXNwbGF5PXN3YXBcXFwiIHJlbD1cXFwic3R5bGVzaGVldFxcXCI+XFxuICAgIDxzdHlsZT5cXG4gICAgICBib2R5IHsgZm9udC1mYW1pbHk6ICdDYWlybycsIHNhbnMtc2VyaWY7IGJhY2tncm91bmQtY29sb3I6ICMwNTA1MDU7IGNvbG9yOiB3aGl0ZTsgbWFyZ2luOiAwOyBvdmVyZmxvdy14OiBoaWRkZW47IH1cXG4gICAgICAuZ2xhc3MtZWZmZWN0IHsgYmFja2dyb3VuZDogcmdiYSgwLCAwLCAwLCAwLjQpOyBiYWNrZHJvcC1maWx0ZXI6IGJsdXIoMjVweCk7IC13ZWJraXQtYmFja2Ryb3AtZmlsdGVyOiBibHVyKDI1cHgpOyBib3JkZXI6IDFweCBzb2xpZCByZ2JhKDI1NSwgMjU1LCAyNTUsIDAuMDUpOyB9XFxuICAgICAgLmxvZ28tdGV4dC1nbG93IHsgdGV4dC1zaGFkb3c6IDAgMCAxMHB4IHJnYmEoMjM5LCA2OCwgNjgsIDAuOCksIDAgMCAyMHB4IHJnYmEoMjM5LCA2OCwgNjgsIDAuNCk7IH1cXG4gICAgICBAa2V5ZnJhbWVzIGZhZGUtaW4geyBmcm9tIHsgb3BhY2l0eTogMDsgdHJhbnNmb3JtOiB0cmFuc2xhdGVZKDEwcHgpOyB9IHRvIHsgb3BhY2l0eTogMTsgdHJhbnNmb3JtOiB0cmFuc2xhdGVZKDApOyB9IH1cXG4gICAgICAuYW5pbWF0ZS1mYWRlLWluIHsgYW5pbWF0aW9uOiBmYWRlLWluIDAuNHMgZWFzZS1vdXQgZm9yd2FyZHM7IH1cXG4gICAgICAjZXJyb3ItZGlzcGxheSB7IGRpc3BsYXk6IG5vbmU7IHBvc2l0aW9uOiBmaXhlZDsgaW5zZXQ6IDA7IGJhY2tncm91bmQ6ICMwMDA7IGNvbG9yOiAjZmY0NDQ0OyBwYWRkaW5nOiAyMHB4OyBmb250LWZhbWlseTogbW9ub3NwYWNlOyB6LWluZGV4OiA5OTk5OyBvdmVyZmxvdzogYXV0bzsgfVxcbiAgICA8L3N0eWxlPlxcbjwvaGVhZD5cXG48Ym9keT5cXG4gICAgPGRpdiBpZD1cXFwicm9vdFxcXCI+PC9kaXY+XFxuICAgIDxkaXYgaWQ9XFxcImVycm9yLWRpc3BsYXlcXFwiPlxcbiAgICAgIDxoMT7Yrti32KMg2YHZiiDYqtit2YXZitmEINin2YTZhdmI2YLYuTwvaDE+XFxuICAgICAgPHA+2K3Yr9irINiu2LfYoyDYo9ir2YbYp9ihINmF2K3Yp9mI2YTYqSDYqti02LrZitmEINin2YTZhdmI2YLYuS4g2YrYsdis2Ykg2KfZhNiq2KPZg9ivINmF2YYg2KPZhtmDINmC2YXYqiDYqNil2LbYp9mB2Kkg2LHYp9io2Lcg2YfYsNinINin2YTZhdmI2YLYuSDYpdmE2YkgPGI+QXV0aG9yaXplZCBEb21haW5zPC9iPiDZgdmKINil2LnYr9in2K/Yp9iqIEZpcmViYXNlLjwvcD5cXG4gICAgICA8cHJlIGlkPVxcXCJlcnJvci1kZXRhaWxzXFxcIj48L3ByZT5cXG4gICAgPC9kaXY+XFxuICAgIDxzY3JpcHQgdHlwZT1cXFwidGV4dC9iYWJlbFxcXCIgZGF0YS10eXBlPVxcXCJtb2R1bGVcXFwiIGRhdGEtcHJlc2V0cz1cXFwicmVhY3QsdHlwZXNjcmlwdFxcXCI+XFxuICAgICAgICBpbXBvcnQgUmVhY3QsIHsgdXNlU3RhdGUsIHVzZUVmZmVjdCwgY3JlYXRlQ29udGV4dCwgdXNlQ29udGV4dCwgdXNlUmVmLCB1c2VNZW1vIH0gZnJvbSAncmVhY3QnO1xcbiAgICAgICAgaW1wb3J0IFJlYWN0RE9NIGZyb20gJ3JlYWN0LWRvbS9jbGllbnQnO1xcbiAgICAgICAgaW1wb3J0IHsgaW5pdGlhbGl6ZUFwcCB9IGZyb20gXFxcImZpcmViYXNlL2FwcFxcXCI7XFxuICAgICAgICBpbXBvcnQgeyBnZXRGaXJlc3RvcmUsIGNvbGxlY3Rpb24sIG9uU25hcHNob3QsIHF1ZXJ5LCBvcmRlckJ5LCBhZGREb2MsIGRvYywgZGVsZXRlRG9jLCB1cGRhdGVEb2MsIGxpbWl0LCBzZXREb2MsIHdoZXJlLCBnZXREb2NzIH0gZnJvbSBcXFwiZmlyZWJhc2UvZmlyZXN0b3JlXFxcIjtcXG4gICAgICAgIGltcG9ydCAqIGFzIEx1Y2lkZUljb25zIGZyb20gJ2x1Y2lkZS1yZWFjdCc7XFxuICAgICAgICBpbXBvcnQgeyBtb3Rpb24sIEFuaW1hdGVQcmVzZW5jZSB9IGZyb20gJ2ZyYW1lci1tb3Rpb24nO1xcbiAgICAgICAgaW1wb3J0IHsgY2xzeCB9IGZyb20gJ2Nsc3gnO1xcbiAgICAgICAgaW1wb3J0IHsgdHdNZXJnZSB9IGZyb20gJ3RhaWx3aW5kLW1lcmdlJztcXG4gICAgICAgIGltcG9ydCBKU1ppcCBmcm9tICdqc3ppcCc7XFxuICAgICAgICBpbXBvcnQgeyBzYXZlQXMgfSBmcm9tICdmaWxlLXNhdmVyJztcXG5cXG4gICAgICAgIC8vIERlc3RydWN0dXJlIEx1Y2lkZSBJY29uc1xcbiAgICAgICAgY29uc3QgeyBIb21lLCBGbGFtZSwgTWVzc2FnZVNxdWFyZSwgTG9jaywgU2V0dGluZ3MsIFRyYXNoMiwgWCwgU2VuZCwgQm9va09wZW4sIENoZXZyb25MZWZ0LCBCZWxsLCBTaGllbGRDaGVjaywgUGxheSwgUGhvbmVDYWxsLCBJbmZvLCBHbG9iZTIsIFNoaWVsZEFsZXJ0LCBNZXNzYWdlQ2lyY2xlLCBFeHRlcm5hbExpbmssIFVzZXJQbHVzLCBDYWxlbmRhciwgRWRpdDMsIE5ld3NwYXBlciwgUmVwbHksIExvZ091dCwgSGFyZERyaXZlLCBDYW1lcmEsIFZpZGVvOiBWaWRlb0ljb24sIFVzZXJDaXJjbGUsIFNlYXJjaCwgRG93bmxvYWQsIFNoYXJlMiwgTGF5ZXJzIH0gPSBMdWNpZGVJY29ucztcXG5cXG4gICAgICAgIC8vIEdsb2JhbCBDb25zdGFudHNcXG4gICAgICAgIGNvbnN0IExPR09fVVJMID0gXFxcIiR7TE9HT19VUkx9XFxcIjtcXG5cXG4gICAgICAgIC8vIEhlbHBlcjogY25cXG4gICAgICAgIGZ1bmN0aW9uIGNuKC4uLmlucHV0cykge1xcbiAgICAgICAgICByZXR1cm4gdHdNZXJnZShjbHN4KGlucHV0cykpO1xcbiAgICAgICAgfVxcblxcbiAgICAgICAgLy8gVHlwZXNcXG4gICAgICAgICR7Y2xlYW5UeXBlc31cXG5cXG4gICAgICAgIC8vIEZpcmViYXNlXFxuICAgICAgICAke2NsZWFuRmlyZWJhc2V9XFxuXFxuICAgICAgICAvLyBBcHBcXG4gICAgICAgICR7Y2xlYW5BcHB9XFxuXFxuICAgICAgICAvLyBNb3VudFxcbiAgICAgICAgdHJ5IHtcXG4gICAgICAgICAgY29uc3Qgcm9vdCA9IFJlYWN0RE9NLmNyZWF0ZVJvb3QoZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3Jvb3QnKSk7XFxuICAgICAgICAgIHJvb3QucmVuZGVyKDxBcHAgLz4pO1xcbiAgICAgICAgfSBjYXRjaCAoZXJyKSB7XFxuICAgICAgICAgIGNvbnNvbGUuZXJyb3IoXFxcIk1vdW50IEVycm9yOlxcXCIsIGVycik7XFxuICAgICAgICAgIGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdlcnJvci1kaXNwbGF5Jykuc3R5bGUuZGlzcGxheSA9ICdibG9jayc7XFxuICAgICAgICAgIGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdlcnJvci1kZXRhaWxzJykuaW5uZXJUZXh0ID0gZXJyLnN0YWNrIHx8IGVyci5tZXNzYWdlO1xcbiAgICAgICAgfVxcbiAgICA8L3NjcmlwdD5cXG48L2JvZHk+XFxuPC9odG1sPmA7XFxuXFxuICAgIHppcC5maWxlKCdkaXN0L2luZGV4Lmh0bWwnLCBzdGFuZGFsb25lSHRtbCk7XFxuICAgIHppcC5maWxlKCdkaXN0L19yZWRpcmVjdHMnLCAnLyogL2luZGV4Lmh0bWwgMjAwJyk7XFxuICAgIHppcC5maWxlKCdpbmRleC5odG1sJywgc3RhbmRhbG9uZUh0bWwpO1xcbiAgICB6aXAuZmlsZSgnbmV0bGlmeS50b21sJywgYFtidWlsZF1cXFxcbiAgcHVibGlzaCA9IFxcXCJkaXN0XFxcIlxcXFxuXFxcXG5bW3JlZGlyZWN0c11dXFxcXG4gIGZyb20gPSBcXFwiLypcXFwiXFxcXG4gIHRvID0gXFxcIi9pbmRleC5odG1sXFxcIlxcXFxuICBzdGF0dXMgPSAyMDBgKTtcXG5cXG4gICAgLy8gQWRkIFJFQURNRS5tZCB3aXRoIGluc3RydWN0aW9uc1xcbiAgICBjb25zdCByZWFkbWUgPSBgIyBBbmltZTRHaWFudCAtINi52YXZhNin2YIg2KfZhNin2YbZitmF2YogKNmG2LPYrtipINis2KfZh9iy2Kkg2YTZhNix2YHYuSlcXG5cXG7Zh9iw2Kcg2KfZhNmF2YTZgSDZitit2KrZiNmKINi52YTZiSDZhtiz2K7YqSAqKtmF2KjZhtmK2Kkg2YXYs9io2YLYp9mLIChQcmUtYnVpbHQpKiog2YjYrNin2YfYstipINmE2YTYsdmB2Lkg2YXYqNin2LTYsdipINi52YTZiSBOZXRsaWZ5INij2Ygg2KPZiiDYp9iz2KrYttin2YHYqSDYo9iu2LHZiS5cXG5cXG4jIyDwn5qAINmD2YrZgSDYqtix2YHYuSDYp9mE2YXZiNmC2Lkg2YHZiiDYq9mI2KfZhtmN2J9cXG5cXG4jIyMg2KfZhNiu2YrYp9ixINin2YTYo9iz2YfZhCAoTmV0bGlmeSk6XFxuMS4g2KfYsNmH2Kgg2KXZhNmJIFtOZXRsaWZ5IERyb3BdKGh0dHBzOi8vYXBwLm5ldGxpZnkuY29tL2Ryb3ApLlxcbjIuINmC2YUg2KjYs9it2Kgg2YjYpdmB2YTYp9iqINmH2LDYpyDYp9mE2YXYrNmE2K8g2KfZhNmF2LbYutmI2LcgKNin2YTZgCBaSVApINio2KfZhNmD2KfZhdmELlxcbjMuINiz2YrZgtmI2YUgTmV0bGlmeSDYqtmE2YLYp9im2YrYp9mLINio2KfZhNiq2LnYsdmBINi52YTZiSDZhdis2YTYryBcXFxcYGRpc3RcXFxcYCDZiNix2YHYuSDYp9mE2YXZiNmC2LkuXFxuXFxuIyMjINin2YTYrtmK2KfYsSDYp9mE2YrYr9mI2Yo6XFxuMS4g2YLZhSDYqNmB2YMg2KfZhNi22LrYtyDYudmGINmH2LDYpyDYp9mE2YXZhNmBLlxcbjIuINin2LHZgdi5INmF2K3YqtmI2YrYp9iqINmF2KzZhNivICoqXFxcXGBkaXN0XFxcXGAqKiDZgdmC2Lcg2KXZhNmJINij2Yog2KfYs9iq2LbYp9mB2KkuXFxuMy4gKirZh9in2YUg2KzYr9in2Ys6Kiog2YrYrNioINi52YTZitmDINil2LbYp9mB2Kkg2LHYp9io2Lcg2YXZiNmC2LnZgyDYp9mE2KzYr9mK2K8g2KXZhNmJINmC2KfYptmF2KkgKipcXFwiQXV0aG9yaXplZCBEb21haW5zXFxcIioqINmB2Yog2KXYudiv2KfYr9in2KogRmlyZWJhc2Ug2KfZhNiu2KfYtdipINio2YMuXFxuXFxuIyMg8J+TgiDZhdit2KrZiNmK2KfYqiDYp9mE2YXZhNmBOlxcbi0gKipkaXN0LyoqOiDYp9mE2YXYrNmE2K8g2KfZhNiw2Yog2YrYrdiq2YjZiiDYudmE2Ykg2KfZhNmF2YjZgti5IFxcXCLYp9mE2YXYqNmG2YpcXFwiINmI2KfZhNis2KfZh9iyINmE2YTYqti02LrZitmELlxcbi0gKipzb3VyY2UvKio6INmK2K3YqtmI2Yog2LnZhNmJINij2YPZiNin2K8g2KfZhNmF2LXYr9ixIChcXFxcYC50c3hcXFxcYCkg2KXYsNinINij2LHYr9iqINin2YTYqti52K/ZitmEINi52YTZitmH2Kcg2YXYs9iq2YLYqNmE2KfZiy5cXG5cXG4jIyDimqDvuI8g2KrZhtio2YrZhyDZh9in2YU6XFxu2KXYsNinINi42YfYsdiqINi02KfYtNipINiz2YjYr9in2KEg2KjYudivINin2YTYsdmB2LnYjCDZgdmH2LDYpyDZiti52YbZiiDYo9mG2YMg2YTZhSDYqti22YEg2LHYp9io2Lcg2KfZhNmF2YjZgti5INin2YTYrNiv2YrYryDZgdmKIEZpcmViYXNlLlxcbtin2LDZh9ioINil2YTZiTogKipGaXJlYmFzZSBDb25zb2xlIC0+IEF1dGhlbnRpY2F0aW9uIC0+IFNldHRpbmdzIC0+IEF1dGhvcml6ZWQgRG9tYWlucyoqINmI2KPYttmBINin2YTYsdin2KjYty5cXG5gO1xcbiAgICB6aXAuZmlsZSgnUkVBRE1FLm1kJywgcmVhZG1lKTtcXG4gICAgXFxuICAgIGNvbnN0IGNvbnRlbnQgPSBhd2FpdCB6aXAuZ2VuZXJhdGVBc3luYyh7IHR5cGU6ICdibG9iJyB9KTtcXG4gICAgc2F2ZUFzKGNvbnRlbnQsICdhbmltZTRnaWFudF9wcm9qZWN0LnppcCcpO1xcbiAgICBzZXRJc0Rvd25sb2FkaW5nKGZhbHNlKTtcXG4gICAgc2V0RG93bmxvYWRTdGF0dXMoXFxcItiq2YUg2KfZhNiq2K3ZhdmK2YQg2KjZhtis2KfYrSFcXFwiKTtcXG4gICAgc2V0VGltZW91dCgoKSA9PiBzZXREb3dubG9hZFN0YXR1cyhudWxsKSwgMzAwMCk7XFxuICB9O1xcblxcbiAgY29uc3Qgc2F2ZVNldHRpbmdzID0gYXN5bmMgKCkgPT4ge1xcbiAgICBpZiAoIW5ld0FkbWluTmFtZSkgcmV0dXJuO1xcbiAgICBhd2FpdCBzZXREb2MoZG9jKGRiLCAnc2V0dGluZ3MnLCAnYWRtaW4nKSwgeyBuYW1lOiBuZXdBZG1pbk5hbWUgfSk7XFxuICAgIGFsZXJ0KHQuc2F2ZVNldHRpbmdzKTtcXG4gIH07XFxuXFxuICB1c2VFZmZlY3QoKCkgPT4ge1xcbiAgICBpZiAoIWlzQWRtaW4pIHJldHVybjtcXG4gICAgb25TbmFwc2hvdChxdWVyeShjb2xsZWN0aW9uKGRiLCAnc3Vic2NyaXB0aW9uX3JlcXVlc3RzJyksIG9yZGVyQnkoJ3RpbWVzdGFtcCcsICdkZXNjJykpLCBzID0+IHNldFJlcXMocy5kb2NzLm1hcChkID0+ICh7aWQ6ZC5pZCwgLi4uZC5kYXRhKCl9KSkpKTtcXG4gICAgb25TbmFwc2hvdChjb2xsZWN0aW9uKGRiLCAndXNlcnMnKSwgcyA9PiBzZXRVc2VycyhzLmRvY3MubWFwKGQgPT4gKHtpZDpkLmlkLCAuLi5kLmRhdGEoKX0pKSkpO1xcbiAgICBvblNuYXBzaG90KHF1ZXJ5KGNvbGxlY3Rpb24oZGIsICdjb21tZW50cycpLCBvcmRlckJ5KCd0aW1lc3RhbXAnLCAnZGVzYycpKSwgcyA9PiBzZXRBbGxDb21tZW50cyhzLmRvY3MubWFwKGQgPT4gKHtpZDpkLmlkLCAuLi5kLmRhdGEoKX0pKSkpO1xcbiAgfSwgW2lzQWRtaW5dKTtcXG5cXG4gIGNvbnN0IGhhbmRsZVBvc3RJbWFnZXMgPSBhc3luYyAoZTogUmVhY3QuQ2hhbmdlRXZlbnQ8SFRNTElucHV0RWxlbWVudD4pID0+IHtcXG4gICAgY29uc3QgZmlsZXMgPSBBcnJheS5mcm9tKGUudGFyZ2V0LmZpbGVzIHx8IFtdKS5zbGljZSgwLCAzMCk7XFxuICAgIGNvbnN0IGI2NHMgPSBhd2FpdCBQcm9taXNlLmFsbChmaWxlcy5tYXAoZiA9PiBmaWxlVG9CYXNlNjQoZiBhcyBGaWxlKSkpO1xcbiAgICBzZXROZXdQb3N0KHAgPT4gKHsgLi4ucCwgaW1hZ2VzOiBbLi4ucC5pbWFnZXMsIC4uLmI2NHNdLnNsaWNlKDAsIDMwKSB9KSk7XFxuICB9O1xcblxcbiAgY29uc3Qgc2F2ZVBvc3QgPSBhc3luYyAoKSA9PiB7XFxuICAgIGlmICghbmV3UG9zdC50aXRsZSB8fCAhbmV3UG9zdC5jb250ZW50KSByZXR1cm47XFxuICAgIGlmIChlZGl0aW5nUG9zdElkKSB7XFxuICAgICAgYXdhaXQgdXBkYXRlRG9jKGRvYyhkYiwgJ3Bvc3RzJywgZWRpdGluZ1Bvc3RJZCksIHsgLi4ubmV3UG9zdCB9KTtcXG4gICAgICBzZXRFZGl0aW5nUG9zdElkKG51bGwpO1xcbiAgICB9IGVsc2Uge1xcbiAgICAgIGF3YWl0IGFkZERvYyhjb2xsZWN0aW9uKGRiLCAncG9zdHMnKSwgeyAuLi5uZXdQb3N0LCB0aW1lc3RhbXA6IERhdGUubm93KCksIGFkbWluTmFtZTogdC5hZG1pblJhbmsgfSk7XFxuICAgIH1cXG4gICAgc2V0TmV3UG9zdCh7IHRpdGxlOiBcXFwiXFxcIiwgY29udGVudDogXFxcIlxcXCIsIGltYWdlczogW10sIHNvdXJjZVVybDogXFxcIlxcXCIgfSk7XFxuICAgIGFsZXJ0KFxcXCLYqtmFINin2YTYrdmB2Lgg2KjZhtis2KfYrSFcXFwiKTtcXG4gIH07XFxuXFxuICBjb25zdCBzYXZlVmlkZW8gPSBhc3luYyAoKSA9PiB7XFxuICAgIGlmICghbmV3VmlkLnRpdGxlIHx8ICFuZXdWaWQudmlkZW9VcmwpIHJldHVybjtcXG4gICAgaWYgKGVkaXRpbmdWaWRJZCkge1xcbiAgICAgIGF3YWl0IHVwZGF0ZURvYyhkb2MoZGIsICd2aWRlb3MnLCBlZGl0aW5nVmlkSWQpLCB7IC4uLm5ld1ZpZCB9KTtcXG4gICAgICBzZXRFZGl0aW5nVmlkSWQobnVsbCk7XFxuICAgIH0gZWxzZSB7XFxuICAgICAgYXdhaXQgYWRkRG9jKGNvbGxlY3Rpb24oZGIsICd2aWRlb3MnKSwgeyAuLi5uZXdWaWQsIGNyZWF0ZWRBdDogRGF0ZS5ub3coKSB9KTtcXG4gICAgfVxcbiAgICBzZXROZXdWaWQoeyB0aXRsZTogXFxcIlxcXCIsIGRlc2NyaXB0aW9uOiBcXFwiXFxcIiwgdGh1bWJuYWlsVXJsOiBcXFwiXFxcIiwgdmlkZW9Vcmw6IFxcXCJcXFwiLCBzb3VyY2VVcmw6IFxcXCJcXFwiLCBjYXRlZ29yeTogJ29wZW4nLCBhbGxvd0Rvd25sb2FkOiBmYWxzZSB9KTtcXG4gICAgYWxlcnQoXFxcItiq2YUg2KfZhNit2YHYuCFcXFwiKTtcXG4gIH07XFxuXFxuICBjb25zdCBzYXZlQm9vayA9IGFzeW5jICgpID0+IHtcXG4gICAgaWYgKCFuZXdCb29rLnRpdGxlIHx8ICFuZXdCb29rLmJvb2tVcmwpIHJldHVybjtcXG4gICAgaWYgKGVkaXRpbmdCb29rSWQpIHtcXG4gICAgICBhd2FpdCB1cGRhdGVEb2MoZG9jKGRiLCAnYm9va3MnLCBlZGl0aW5nQm9va0lkKSwgeyAuLi5uZXdCb29rIH0pO1xcbiAgICAgIHNldEVkaXRpbmdCb29rSWQobnVsbCk7XFxuICAgIH0gZWxzZSB7XFxuICAgICAgYXdhaXQgYWRkRG9jKGNvbGxlY3Rpb24oZGIsICdib29rcycpLCB7IC4uLm5ld0Jvb2ssIGNyZWF0ZWRBdDogRGF0ZS5ub3coKSB9KTtcXG4gICAgfVxcbiAgICBzZXROZXdCb29rKHsgdGl0bGU6IFxcXCJcXFwiLCBkZXNjcmlwdGlvbjogXFxcIlxcXCIsIHRodW1ibmFpbFVybDogXFxcIlxcXCIsIGJvb2tVcmw6IFxcXCJcXFwiLCBzb3VyY2VVcmw6IFxcXCJcXFwiLCBjYXRlZ29yeTogJ29wZW4nLCBhbGxvd0Rvd25sb2FkOiBmYWxzZSB9KTtcXG4gICAgYWxlcnQoXFxcItiq2YUg2KfZhNit2YHYuCFcXFwiKTtcXG4gIH07XFxuXFxuICBjb25zdCBzYXZlUGxhbiA9IGFzeW5jICgpID0+IHtcXG4gICAgaWYgKCFuZXdQbGFuLm5hbWUgfHwgIW5ld1BsYW4ucHJpY2UpIHJldHVybjtcXG4gICAgaWYgKGVkaXRpbmdQbGFuSWQpIHtcXG4gICAgICBhd2FpdCB1cGRhdGVEb2MoZG9jKGRiLCAnc3Vic2NyaXB0aW9uX3BsYW5zJywgZWRpdGluZ1BsYW5JZCksIHsgLi4ubmV3UGxhbiB9KTtcXG4gICAgICBzZXRFZGl0aW5nUGxhbklkKG51bGwpO1xcbiAgICB9IGVsc2Uge1xcbiAgICAgIGF3YWl0IGFkZERvYyhjb2xsZWN0aW9uKGRiLCAnc3Vic2NyaXB0aW9uX3BsYW5zJyksIHsgLi4ubmV3UGxhbiwgY3JlYXRlZEF0OiBEYXRlLm5vdygpIH0pO1xcbiAgICB9XFxuICAgIHNldE5ld1BsYW4oeyBuYW1lOiBcXFwiXFxcIiwgcHJpY2U6IDAsIHdoYXRzYXBwOiBcXFwiXFxcIiwgZHVyYXRpb246IDMwLCB1bml0OiAnZGF5cycgfSk7XFxuICAgIGFsZXJ0KFxcXCLYqtmFINin2YTYrdmB2LghXFxcIik7XFxuICB9O1xcblxcbiAgY29uc3Qgc2F2ZVNlYXNvbiA9IGFzeW5jICgpID0+IHtcXG4gICAgaWYgKCFuZXdTZWFzb24udGl0bGUgfHwgIW5ld1NlYXNvbi50aHVtYm5haWxVcmwpIHJldHVybjtcXG4gICAgaWYgKGVkaXRpbmdTZWFzb25JZCkge1xcbiAgICAgIGF3YWl0IHVwZGF0ZURvYyhkb2MoZGIsICdzZWFzb25zJywgZWRpdGluZ1NlYXNvbklkKSwgeyAuLi5uZXdTZWFzb24gfSk7XFxuICAgICAgc2V0RWRpdGluZ1NlYXNvbklkKG51bGwpO1xcbiAgICB9IGVsc2Uge1xcbiAgICAgIGF3YWl0IGFkZERvYyhjb2xsZWN0aW9uKGRiLCAnc2Vhc29ucycpLCB7IC4uLm5ld1NlYXNvbiwgY3JlYXRlZEF0OiBEYXRlLm5vdygpIH0pO1xcbiAgICB9XFxuICAgIHNldE5ld1NlYXNvbih7IHRpdGxlOiBcXFwiXFxcIiwgZGVzY3JpcHRpb246IFxcXCJcXFwiLCB0aHVtYm5haWxVcmw6IFxcXCJcXFwiLCBjYXRlZ29yeTogJ29wZW4nLCB2aWRlb0lkczogW10gfSk7XFxuICAgIGFsZXJ0KFxcXCLYqtmFINit2YHYuCDYp9mE2YXZiNiz2YUhXFxcIik7XFxuICB9O1xcblxcbiAgY29uc3QgYXBwcm92ZVVzZXIgPSBhc3luYyAocmVxOiBhbnkpID0+IHtcXG4gICAgY29uc3QgcGxhbiA9IHBsYW5zLmZpbmQoKHA6IGFueSkgPT4gcC5uYW1lID09PSByZXEucGxhblR5cGUpO1xcbiAgICBpZiAoIXBsYW4pIHJldHVybjtcXG4gICAgbGV0IGVuZCA9IERhdGUubm93KCk7XFxuICAgIGNvbnN0IG11bHQgPSBwbGFuLnVuaXQgPT09ICdtb250aHMnID8gMjU5MjAwMDAwMCA6IHBsYW4udW5pdCA9PT0gJ2RheXMnID8gODY0MDAwMDAgOiBwbGFuLnVuaXQgPT09ICdob3VycycgPyAzNjAwMDAwIDogNjAwMDA7XFxuICAgIGVuZCArPSBwbGFuLmR1cmF0aW9uICogbXVsdDtcXG4gICAgYXdhaXQgdXBkYXRlRG9jKGRvYyhkYiwgJ3VzZXJzJywgcmVxLnVzZXJJZCksIHsgaXNTdWJzY3JpYmVkOiB0cnVlLCBzdWJzY3JpcHRpb25UeXBlOiBwbGFuLm5hbWUsIHN1YnNjcmlwdGlvbkVuZERhdGU6IGVuZCB9KTtcXG4gICAgYXdhaXQgZGVsZXRlRG9jKGRvYyhkYiwgJ3N1YnNjcmlwdGlvbl9yZXF1ZXN0cycsIHJlcS5pZCkpO1xcbiAgICBhd2FpdCBhZGREb2MoY29sbGVjdGlvbihkYiwgJ25vdGlmaWNhdGlvbnMnKSwgeyB0aXRsZTogXFxcItiq2YHYudmK2YQg2KfZhNi52YXZhNin2YIhXFxcIiwgbWVzc2FnZTogYNiq2YUg2KrZgdi52YrZhCDYqNin2YLYqSAke3BsYW4ubmFtZX0g2KjZhtis2KfYrS4g2KfYs9iq2YXYqti5INmK2Kcg2KjYt9mEIWAsIHRhcmdldElkOiBcXFwiaG9tZVxcXCIsIHRhcmdldFR5cGU6IFxcXCJwb3N0XFxcIiwgdGltZXN0YW1wOiBEYXRlLm5vdygpIH0pO1xcbiAgfTtcXG5cXG4gIGlmICghaXNBZG1pbikgcmV0dXJuIDxkaXYgY2xhc3NOYW1lPVxcXCJoLTYwIGZsZXggaXRlbXMtY2VudGVyIGp1c3RpZnktY2VudGVyIGZvbnQtYmxhY2sgdGV4dC1yZWQtNjAwIHVwcGVyY2FzZSB0cmFja2luZy13aWRlc3QgYW5pbWF0ZS1zaGFrZVxcXCI+R29kIE1vZGUgUmVxdWlyZWQ8L2Rpdj47XFxuXFxuICByZXR1cm4gKFxcbiAgICA8ZGl2IGNsYXNzTmFtZT1cXFwibWF4LXctN3hsIG14LWF1dG8gc3BhY2UteS0xMiBwYi0zMiBwdC00IHB4LTIgYW5pbWF0ZS1mYWRlLWluXFxcIj5cXG4gICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZ3JpZCBncmlkLWNvbHMtMyBzbTpncmlkLWNvbHMtNCBtZDpncmlkLWNvbHMtOSBnYXAtMlxcXCI+XFxuICAgICAgICB7KFsncmVxdWVzdHMnLCAnY29udGVudCcsICdzZWFzb25zJywgJ3BsYW5zJywgJ3Bvc3RzJywgJ3VzZXJzJywgJ2NvbW1lbnRzJywgJ25vdGlmcycsICdzZXR0aW5ncycsICdjb2RlJ10gYXMgY29uc3QpLm1hcChrID0+IChcXG4gICAgICAgICAgPGJ1dHRvbiBrZXk9e2t9IG9uQ2xpY2s9eygpID0+IHNldFRhYihrKX0gY2xhc3NOYW1lPXtgcHktMyBweC0xIHJvdW5kZWQteGwgZm9udC1ibGFjayB0ZXh0LVs5cHhdIHVwcGVyY2FzZSB0cmFuc2l0aW9uLWFsbCBkdXJhdGlvbi0zMDAgYm9yZGVyIGJvcmRlci13aGl0ZS8xMCAke3RhYiA9PT0gayA/ICdiZy1yZWQtNjAwIHRleHQtd2hpdGUgc2hhZG93LWxnIGJvcmRlci1yZWQtNTAwIHNjYWxlLTEwNScgOiAnYmctYmxhY2svMjAgdGV4dC1ncmF5LTUwMCBob3ZlcjpiZy13aGl0ZS81J31gfT5cXG4gICAgICAgICAgICB7ayA9PT0gJ3JlcXVlc3RzJyAmJiA8UGhvbmVDYWxsIHNpemU9ezEyfSBjbGFzc05hbWU9XFxcImlubGluZSBtYi0xIGJsb2NrIG14LWF1dG9cXFwiLz59XFxuICAgICAgICAgICAge2sgPT09ICdjb250ZW50JyAmJiA8VmlkZW9JY29uIHNpemU9ezEyfSBjbGFzc05hbWU9XFxcImlubGluZSBtYi0xIGJsb2NrIG14LWF1dG9cXFwiLz59XFxuICAgICAgICAgICAge2sgPT09ICdwbGFucycgJiYgPFNoaWVsZENoZWNrIHNpemU9ezEyfSBjbGFzc05hbWU9XFxcImlubGluZSBtYi0xIGJsb2NrIG14LWF1dG9cXFwiLz59XFxuICAgICAgICAgICAge2sgPT09ICd1c2VycycgJiYgPFVzZXJDaXJjbGUgc2l6ZT17MTJ9IGNsYXNzTmFtZT1cXFwiaW5saW5lIG1iLTEgYmxvY2sgbXgtYXV0b1xcXCIvPn1cXG4gICAgICAgICAgICB7ayA9PT0gJ3Bvc3RzJyAmJiA8TmV3c3BhcGVyIHNpemU9ezEyfSBjbGFzc05hbWU9XFxcImlubGluZSBtYi0xIGJsb2NrIG14LWF1dG9cXFwiLz59XFxuICAgICAgICAgICAge2sgPT09ICdjb21tZW50cycgJiYgPE1lc3NhZ2VTcXVhcmUgc2l6ZT17MTJ9IGNsYXNzTmFtZT1cXFwiaW5saW5lIG1iLTEgYmxvY2sgbXgtYXV0b1xcXCIvPn1cXG4gICAgICAgICAgICB7ayA9PT0gJ25vdGlmcycgJiYgPEJlbGwgc2l6ZT17MTJ9IGNsYXNzTmFtZT1cXFwiaW5saW5lIG1iLTEgYmxvY2sgbXgtYXV0b1xcXCIvPn1cXG4gICAgICAgICAgICB7ayA9PT0gJ3NlYXNvbnMnICYmIDxMYXllcnMgc2l6ZT17MTJ9IGNsYXNzTmFtZT1cXFwiaW5saW5lIG1iLTEgYmxvY2sgbXgtYXV0b1xcXCIvPn1cXG4gICAgICAgICAgICB7ayA9PT0gJ3NldHRpbmdzJyAmJiA8U2V0dGluZ3Mgc2l6ZT17MTJ9IGNsYXNzTmFtZT1cXFwiaW5saW5lIG1iLTEgYmxvY2sgbXgtYXV0b1xcXCIvPn1cXG4gICAgICAgICAgICB7ayA9PT0gJ2NvZGUnICYmIDxFZGl0MyBzaXplPXsxMn0gY2xhc3NOYW1lPVxcXCJpbmxpbmUgbWItMSBibG9jayBteC1hdXRvXFxcIi8+fVxcbiAgICAgICAgICAgIHt0W2Ake2t9VGFiYF0gfHwga31cXG4gICAgICAgICAgPC9idXR0b24+XFxuICAgICAgICApKX1cXG4gICAgICA8L2Rpdj5cXG5cXG4gICAgICB7dGFiID09PSAncmVxdWVzdHMnICYmIChcXG4gICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJncmlkIGdhcC00XFxcIj5cXG4gICAgICAgICAgPGgyIGNsYXNzTmFtZT1cXFwidGV4dC14bCBmb250LWJsYWNrIHVwcGVyY2FzZSB0ZXh0LXdoaXRlIG1iLTQgYm9yZGVyLXItNCBib3JkZXItcmVkLTYwMCBwci00XFxcIj57dC5yZXF1ZXN0c1RhYn08L2gyPlxcbiAgICAgICAgICB7cmVxcy5sZW5ndGggPT09IDAgPyAoXFxuICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInAtMTAgdGV4dC1jZW50ZXIgb3BhY2l0eS0zMCBmb250LWJsYWNrIHRleHQteHMgdXBwZXJjYXNlXFxcIj57dC5ub1JlcXVlc3RzfTwvZGl2PlxcbiAgICAgICAgICApIDogcmVxcy5tYXAociA9PiAoXFxuICAgICAgICAgICAgPGRpdiBrZXk9e3IuaWR9IGNsYXNzTmFtZT1cXFwiYmctd2hpdGUvNSBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIHAtNSByb3VuZGVkLTN4bCBmbGV4IGZsZXgtY29sIHNtOmZsZXgtcm93IGp1c3RpZnktYmV0d2VlbiBpdGVtcy1jZW50ZXIgZ2FwLTRcXFwiPlxcbiAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInRleHQtY2VudGVyIHNtOnRleHQtcmlnaHRcXFwiPlxcbiAgICAgICAgICAgICAgICA8cCBjbGFzc05hbWU9XFxcImZvbnQtYmxhY2sgdGV4dC13aGl0ZSB0ZXh0LWxnXFxcIj57ci51c2VyTmFtZX08L3A+XFxuICAgICAgICAgICAgICAgIDxwIGNsYXNzTmFtZT1cXFwidGV4dC1yZWQtNTAwIHRleHQtWzEwcHhdIGZvbnQtYmxhY2sgdXBwZXJjYXNlXFxcIj57ci5wbGFuVHlwZX08L3A+XFxuICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGdhcC0yXFxcIj5cXG4gICAgICAgICAgICAgICAgPGJ1dHRvbiBvbkNsaWNrPXsoKSA9PiBhcHByb3ZlVXNlcihyKX0gY2xhc3NOYW1lPVxcXCJiZy1ncmVlbi02MDAgcHgtNiBweS0yIHJvdW5kZWQteGwgdGV4dC1bMTBweF0gZm9udC1ibGFjayB1cHBlcmNhc2Ugc2hhZG93LWxnXFxcIj7ZhdmI2KfZgdmC2Kk8L2J1dHRvbj5cXG4gICAgICAgICAgICAgICAgPGJ1dHRvbiBvbkNsaWNrPXsoKSA9PiBkZWxldGVEb2MoZG9jKGRiLCAnc3Vic2NyaXB0aW9uX3JlcXVlc3RzJywgci5pZCkpfSBjbGFzc05hbWU9XFxcImJnLXJlZC02MDAvMjAgdGV4dC1yZWQtNjAwIGJvcmRlciBib3JkZXItcmVkLTYwMC8zMCBweC02IHB5LTIgcm91bmRlZC14bCB0ZXh0LVsxMHB4XSBmb250LWJsYWNrIHVwcGVyY2FzZVxcXCI+2LHZgdi2PC9idXR0b24+XFxuICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgKSl9XFxuICAgICAgICA8L2Rpdj5cXG4gICAgICApfVxcblxcbiAgICAgIHt0YWIgPT09ICd1c2VycycgJiYgKFxcbiAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImdyaWQgZ2FwLTRcXFwiPlxcbiAgICAgICAgICA8aDIgY2xhc3NOYW1lPVxcXCJ0ZXh0LXhsIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHRleHQtd2hpdGUgbWItNCBib3JkZXItci00IGJvcmRlci1yZWQtNjAwIHByLTRcXFwiPnt0LnVzZXJzVGFifTwvaDI+XFxuICAgICAgICAgIHt1c2Vycy5tYXAodSA9PiAoXFxuICAgICAgICAgICAgPGRpdiBrZXk9e3UuaWR9IGNsYXNzTmFtZT1cXFwiYmctYmxhY2svNDAgYmFja2Ryb3AtYmx1ci14bCBwLTUgcm91bmRlZC1bMnJlbV0gYm9yZGVyIGJvcmRlci13aGl0ZS81IGZsZXggZmxleC1jb2wgc206ZmxleC1yb3cgaXRlbXMtY2VudGVyIGp1c3RpZnktYmV0d2VlbiBnYXAtNCBncm91cCBob3Zlcjpib3JkZXItcmVkLTYwMC8zMCB0cmFuc2l0aW9uLWFsbCBzaGFkb3cteGxcXFwiPlxcbiAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImZsZXggaXRlbXMtY2VudGVyIGdhcC00XFxcIj5cXG4gICAgICAgICAgICAgICAgPGltZyBzcmM9e3UucGhvdG9Vcmx9IGNsYXNzTmFtZT1cXFwidy0xMiBoLTEyIHJvdW5kZWQteGwgYm9yZGVyLTIgYm9yZGVyLXJlZC02MDAvMjAgb2JqZWN0LWNvdmVyXFxcIiAvPlxcbiAgICAgICAgICAgICAgICA8ZGl2PlxcbiAgICAgICAgICAgICAgICAgIDxoNCBjbGFzc05hbWU9XFxcImZvbnQtYmxhY2sgdGV4dC13aGl0ZSB0ZXh0LWJhc2VcXFwiPnt1Lm5hbWV9PC9oND5cXG4gICAgICAgICAgICAgICAgICA8cCBjbGFzc05hbWU9XFxcInRleHQtWzlweF0gdGV4dC1yZWQtNTAwIHVwcGVyY2FzZVxcXCI+e3UuaXNTdWJzY3JpYmVkID8gYCR7dS5zdWJzY3JpcHRpb25UeXBlfWAgOiB0LmZyZWV9PC9wPlxcbiAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImZsZXggZ2FwLTIgZmxleC13cmFwIGp1c3RpZnktY2VudGVyXFxcIj5cXG4gICAgICAgICAgICAgICAgPGJ1dHRvbiBvbkNsaWNrPXsoKSA9PiB1cGRhdGVEb2MoZG9jKGRiLCAndXNlcnMnLCB1LmlkKSwgeyBpc011dGVkOiAhdS5pc011dGVkIH0pfSBjbGFzc05hbWU9e2BwLTIgcHgtNCByb3VuZGVkLWxnIHRleHQtWzlweF0gZm9udC1ibGFjayB1cHBlcmNhc2UgdHJhbnNpdGlvbi1hbGwgJHt1LmlzTXV0ZWQgPyAnYmctZ3JheS02MDAgdGV4dC13aGl0ZScgOiAnYmcteWVsbG93LTYwMC8yMCB0ZXh0LXllbGxvdy02MDAgYm9yZGVyIGJvcmRlci15ZWxsb3ctNjAwLzMwJ31gfT5cXG4gICAgICAgICAgICAgICAgICAge3UuaXNNdXRlZCA/IHQudW5tdXRlIDogdC5tdXRlfVxcbiAgICAgICAgICAgICAgICA8L2J1dHRvbj5cXG4gICAgICAgICAgICAgICAgPGJ1dHRvbiBvbkNsaWNrPXsoKSA9PiB1cGRhdGVEb2MoZG9jKGRiLCAndXNlcnMnLCB1LmlkKSwgeyBpc0Jhbm5lZDogIXUuaXNCYW5uZWQgfSl9IGNsYXNzTmFtZT17YHAtMiBweC00IHJvdW5kZWQtbGcgdGV4dC1bOXB4XSBmb250LWJsYWNrIHVwcGVyY2FzZSB0cmFuc2l0aW9uLWFsbCAke3UuaXNCYW5uZWQgPyAnYmctd2hpdGUvNSB0ZXh0LWdyZWVuLTUwMCcgOiAnYmctcmVkLTYwMC8yMCB0ZXh0LXJlZC02MDAgYm9yZGVyIGJvcmRlci1yZWQtNjAwLzMwJ31gfT5cXG4gICAgICAgICAgICAgICAgICAge3UuaXNCYW5uZWQgPyB0LnVuYmFuIDogdC5iYW59XFxuICAgICAgICAgICAgICAgIDwvYnV0dG9uPlxcbiAgICAgICAgICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9eygpID0+IGRlbGV0ZURvYyhkb2MoZGIsICd1c2VycycsIHUuaWQpKX0gY2xhc3NOYW1lPVxcXCJiZy13aGl0ZS81IHAtMiByb3VuZGVkLWxnIHRleHQtZ3JheS01MDAgaG92ZXI6dGV4dC1yZWQtNjAwIHRyYW5zaXRpb24tYWxsXFxcIj5cXG4gICAgICAgICAgICAgICAgICAgPFRyYXNoMiBzaXplPXsxNn0vPlxcbiAgICAgICAgICAgICAgICA8L2J1dHRvbj5cXG4gICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICApKX1cXG4gICAgICAgIDwvZGl2PlxcbiAgICAgICl9XFxuXFxuICAgICAge3RhYiA9PT0gJ2NvbnRlbnQnICYmIChcXG4gICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJzcGFjZS15LTE2XFxcIj5cXG4gICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImdyaWQgbWQ6Z3JpZC1jb2xzLTIgZ2FwLTEwXFxcIj5cXG4gICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZ2xhc3MtZWZmZWN0IHAtNiBzbTpwLTggcm91bmRlZC1bMi41cmVtXSBzcGFjZS15LTZcXFwiPlxcbiAgICAgICAgICAgICAgPGgzIGNsYXNzTmFtZT1cXFwidGV4dC14bCBmb250LWJsYWNrIHRleHQtd2hpdGUgZmxleCBpdGVtcy1jZW50ZXIgZ2FwLTMgYm9yZGVyLWIgYm9yZGVyLXdoaXRlLzEwIHBiLTRcXFwiPjxWaWRlb0ljb24gY2xhc3NOYW1lPVxcXCJ0ZXh0LXJlZC02MDBcXFwiLz4ge2VkaXRpbmdWaWRJZCA/IFxcXCLYqti52K/ZitmEINmB2YrYr9mK2YhcXFwiIDogXFxcItil2LbYp9mB2Kkg2YHZitiv2YrZiCDYrNiv2YrYr1xcXCJ9PC9oMz5cXG4gICAgICAgICAgICAgIDxpbnB1dCBwbGFjZWhvbGRlcj1cXFwi2KfZhNi52YbZiNin2YZcXFwiIHZhbHVlPXtuZXdWaWQudGl0bGV9IG9uQ2hhbmdlPXtlID0+IHNldE5ld1ZpZCh7Li4ubmV3VmlkLCB0aXRsZTogZS50YXJnZXQudmFsdWV9KX0gY2xhc3NOYW1lPVxcXCJ3LWZ1bGwgYmctd2hpdGUvNSBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIHAtMyByb3VuZGVkLXhsIHRleHQtd2hpdGUgdGV4dC14cyBvdXRsaW5lLW5vbmVcXFwiIC8+XFxuICAgICAgICAgICAgICA8dGV4dGFyZWEgcGxhY2Vob2xkZXI9XFxcItin2YTZiNi12YFcXFwiIHZhbHVlPXtuZXdWaWQuZGVzY3JpcHRpb259IG9uQ2hhbmdlPXtlID0+IHNldE5ld1ZpZCh7Li4ubmV3VmlkLCBkZXNjcmlwdGlvbjogZS50YXJnZXQudmFsdWV9KX0gY2xhc3NOYW1lPVxcXCJ3LWZ1bGwgYmctd2hpdGUvNSBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIHAtMyByb3VuZGVkLXhsIGgtMjAgdGV4dC13aGl0ZSB0ZXh0LXhzIG91dGxpbmUtbm9uZVxcXCIgLz5cXG4gICAgICAgICAgICAgIDxGaWxlSW5wdXQgbGFiZWw9XFxcItin2YTZgdmK2K/ZitmIIChZb3VUdWJlL0V4dGVybmFsKVxcXCIgcGxhY2Vob2xkZXI9XFxcItix2KfYqNi3INin2YTZgdmK2K/ZitmIXFxcIiB2YWx1ZT17bmV3VmlkLnZpZGVvVXJsfSBvblZhbHVlQ2hhbmdlPXsodmFsKSA9PiBzZXROZXdWaWQoey4uLm5ld1ZpZCwgdmlkZW9Vcmw6IHZhbH0pfSAvPlxcbiAgICAgICAgICAgICAgPEZpbGVJbnB1dCBsYWJlbD1cXFwi2KfZhNi12YjYsdipINin2YTZhdi12LrYsdipXFxcIiBwbGFjZWhvbGRlcj1cXFwi2LHYp9io2Lcg2KfZhNi12YjYsdipXFxcIiB2YWx1ZT17bmV3VmlkLnRodW1ibmFpbFVybH0gb25WYWx1ZUNoYW5nZT17KHZhbCkgPT4gc2V0TmV3VmlkKHsuLi5uZXdWaWQsIHRodW1ibmFpbFVybDogdmFsfSl9IC8+XFxuICAgICAgICAgICAgICA8aW5wdXQgcGxhY2Vob2xkZXI9e3Quc291cmNlVXJsfSB2YWx1ZT17bmV3VmlkLnNvdXJjZVVybH0gb25DaGFuZ2U9e2UgPT4gc2V0TmV3VmlkKHsuLi5uZXdWaWQsIHNvdXJjZVVybDogZS50YXJnZXQudmFsdWV9KX0gY2xhc3NOYW1lPVxcXCJ3LWZ1bGwgYmctd2hpdGUvNSBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIHAtMyByb3VuZGVkLXhsIHRleHQtd2hpdGUgdGV4dC14c1xcXCIgLz5cXG4gICAgICAgICAgICAgIDxzZWxlY3QgdmFsdWU9e25ld1ZpZC5jYXRlZ29yeX0gb25DaGFuZ2U9e2UgPT4gc2V0TmV3VmlkKHsuLi5uZXdWaWQsIGNhdGVnb3J5OiBlLnRhcmdldC52YWx1ZSBhcyBhbnl9KX0gY2xhc3NOYW1lPVxcXCJ3LWZ1bGwgYmctYmxhY2sgYm9yZGVyIGJvcmRlci13aGl0ZS8xMCBwLTMgcm91bmRlZC14bCB0ZXh0LXdoaXRlIHRleHQteHNcXFwiPlxcbiAgICAgICAgICAgICAgICA8b3B0aW9uIHZhbHVlPVxcXCJvcGVuXFxcIj7Zhdiq2KfYrSDZhNmE2KzZhdmK2Lk8L29wdGlvbj5cXG4gICAgICAgICAgICAgICAgPG9wdGlvbiB2YWx1ZT1cXFwic3VwZXJcXFwiPtiu2KfYtSDYqNin2YTZhtiu2KjYqTwvb3B0aW9uPlxcbiAgICAgICAgICAgICAgPC9zZWxlY3Q+XFxuICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZmxleCBpdGVtcy1jZW50ZXIgZ2FwLTIgcHgtMlxcXCI+XFxuICAgICAgICAgICAgICAgIDxpbnB1dCB0eXBlPVxcXCJjaGVja2JveFxcXCIgY2hlY2tlZD17bmV3VmlkLmFsbG93RG93bmxvYWR9IG9uQ2hhbmdlPXtlID0+IHNldE5ld1ZpZCh7Li4ubmV3VmlkLCBhbGxvd0Rvd25sb2FkOiBlLnRhcmdldC5jaGVja2VkfSl9IGNsYXNzTmFtZT1cXFwiYWNjZW50LXJlZC02MDBcXFwiIC8+XFxuICAgICAgICAgICAgICAgIDxzcGFuIGNsYXNzTmFtZT1cXFwidGV4dC14cyB0ZXh0LWdyYXktNDAwXFxcIj57dC5hbGxvd0Rvd25sb2FkfTwvc3Bhbj5cXG4gICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImZsZXggZ2FwLTJcXFwiPlxcbiAgICAgICAgICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9e3NhdmVWaWRlb30gY2xhc3NOYW1lPVxcXCJmbGV4LTEgYmctcmVkLTYwMCBweS0zIHJvdW5kZWQteGwgZm9udC1ibGFjayB1cHBlcmNhc2UgdGV4dC1bMTBweF0gc2hhZG93LWxnIHNoYWRvdy1yZWQtNjAwLzIwIHRleHQtd2hpdGVcXFwiPntlZGl0aW5nVmlkSWQgPyBcXFwi2K3Zgdi4INin2YTYqti52K/ZitmE2KfYqlxcXCIgOiBcXFwi2KXYttin2YHYqSDZgdmK2K/ZitmIXFxcIn08L2J1dHRvbj5cXG4gICAgICAgICAgICAgICAge2VkaXRpbmdWaWRJZCAmJiA8YnV0dG9uIG9uQ2xpY2s9eygpID0+IHsgc2V0RWRpdGluZ1ZpZElkKG51bGwpOyBzZXROZXdWaWQoeyB0aXRsZTogXFxcIlxcXCIsIGRlc2NyaXB0aW9uOiBcXFwiXFxcIiwgdGh1bWJuYWlsVXJsOiBcXFwiXFxcIiwgdmlkZW9Vcmw6IFxcXCJcXFwiLCBzb3VyY2VVcmw6IFxcXCJcXFwiLCBjYXRlZ29yeTogJ29wZW4nLCBhbGxvd0Rvd25sb2FkOiBmYWxzZSB9KTsgfX0gY2xhc3NOYW1lPVxcXCJiZy13aGl0ZS8xMCBweC00IHJvdW5kZWQteGwgdGV4dC1bMTBweF0gZm9udC1ibGFjayB1cHBlcmNhc2UgdGV4dC13aGl0ZVxcXCI+2KXZhNi62KfYoTwvYnV0dG9uPn1cXG4gICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJnbGFzcy1lZmZlY3QgcC02IHNtOnAtOCByb3VuZGVkLVsyLjVyZW1dIHNwYWNlLXktNlxcXCI+XFxuICAgICAgICAgICAgICA8aDMgY2xhc3NOYW1lPVxcXCJ0ZXh0LXhsIGZvbnQtYmxhY2sgdGV4dC13aGl0ZSBmbGV4IGl0ZW1zLWNlbnRlciBnYXAtMyBib3JkZXItYiBib3JkZXItd2hpdGUvMTAgcGItNFxcXCI+PEJvb2tPcGVuIGNsYXNzTmFtZT1cXFwidGV4dC1yZWQtNjAwXFxcIi8+IHtlZGl0aW5nQm9va0lkID8gXFxcItiq2LnYr9mK2YQg2LHZiNin2YrYqVxcXCIgOiBcXFwi2KXYttin2YHYqSDYsdmI2KfZitipINis2K/Zitiv2KlcXFwifTwvaDM+XFxuICAgICAgICAgICAgICA8aW5wdXQgcGxhY2Vob2xkZXI9XFxcItin2YTYudmG2YjYp9mGXFxcIiB2YWx1ZT17bmV3Qm9vay50aXRsZX0gb25DaGFuZ2U9e2UgPT4gc2V0TmV3Qm9vayh7Li4ubmV3Qm9vaywgdGl0bGU6IGUudGFyZ2V0LnZhbHVlfSl9IGNsYXNzTmFtZT1cXFwidy1mdWxsIGJnLXdoaXRlLzUgYm9yZGVyIGJvcmRlci13aGl0ZS8xMCBwLTMgcm91bmRlZC14bCB0ZXh0LXdoaXRlIHRleHQteHMgb3V0bGluZS1ub25lXFxcIiAvPlxcbiAgICAgICAgICAgICAgPHRleHRhcmVhIHBsYWNlaG9sZGVyPVxcXCLYp9mE2YjYtdmBXFxcIiB2YWx1ZT17bmV3Qm9vay5kZXNjcmlwdGlvbn0gb25DaGFuZ2U9e2UgPT4gc2V0TmV3Qm9vayh7Li4ubmV3Qm9vaywgZGVzY3JpcHRpb246IGUudGFyZ2V0LnZhbHVlfSl9IGNsYXNzTmFtZT1cXFwidy1mdWxsIGJnLXdoaXRlLzUgYm9yZGVyIGJvcmRlci13aGl0ZS8xMCBwLTMgcm91bmRlZC14bCBoLTIwIHRleHQtd2hpdGUgdGV4dC14cyBvdXRsaW5lLW5vbmVcXFwiIC8+XFxuICAgICAgICAgICAgICA8RmlsZUlucHV0IGxhYmVsPVxcXCLYp9mE2LHZiNin2YrYqSAoR29vZ2xlIERyaXZlL1BERilcXFwiIHBsYWNlaG9sZGVyPVxcXCLYsdin2KjYtyDYp9mE2LHZiNin2YrYqVxcXCIgdmFsdWU9e25ld0Jvb2suYm9va1VybH0gb25WYWx1ZUNoYW5nZT17KHZhbCkgPT4gc2V0TmV3Qm9vayh7Li4ubmV3Qm9vaywgYm9va1VybDogdmFsfSl9IC8+XFxuICAgICAgICAgICAgICA8RmlsZUlucHV0IGxhYmVsPVxcXCLYp9mE2LXZiNix2Kkg2KfZhNmF2LXYutix2KlcXFwiIHBsYWNlaG9sZGVyPVxcXCLYsdin2KjYtyDYp9mE2LXZiNix2KlcXFwiIHZhbHVlPXtuZXdCb29rLnRodW1ibmFpbFVybH0gb25WYWx1ZUNoYW5nZT17KHZhbCkgPT4gc2V0TmV3Qm9vayh7Li4ubmV3Qm9vaywgdGh1bWJuYWlsVXJsOiB2YWx9KX0gLz5cXG4gICAgICAgICAgICAgIDxpbnB1dCBwbGFjZWhvbGRlcj17dC5zb3VyY2VVcmx9IHZhbHVlPXtuZXdCb29rLnNvdXJjZVVybH0gb25DaGFuZ2U9e2UgPT4gc2V0TmV3Qm9vayh7Li4ubmV3Qm9vaywgc291cmNlVXJsOiBlLnRhcmdldC52YWx1ZX0pfSBjbGFzc05hbWU9XFxcInctZnVsbCBiZy13aGl0ZS81IGJvcmRlciBib3JkZXItd2hpdGUvMTAgcC0zIHJvdW5kZWQteGwgdGV4dC13aGl0ZSB0ZXh0LXhzXFxcIiAvPlxcbiAgICAgICAgICAgICAgPHNlbGVjdCB2YWx1ZT17bmV3Qm9vay5jYXRlZ29yeX0gb25DaGFuZ2U9e2UgPT4gc2V0TmV3Qm9vayh7Li4ubmV3Qm9vaywgY2F0ZWdvcnk6IGUudGFyZ2V0LnZhbHVlIGFzIGFueX0pfSBjbGFzc05hbWU9XFxcInctZnVsbCBiZy1ibGFjayBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIHAtMyByb3VuZGVkLXhsIHRleHQtd2hpdGUgdGV4dC14c1xcXCI+XFxuICAgICAgICAgICAgICAgIDxvcHRpb24gdmFsdWU9XFxcIm9wZW5cXFwiPtmF2KrYp9itINmE2YTYrNmF2YrYuTwvb3B0aW9uPlxcbiAgICAgICAgICAgICAgICA8b3B0aW9uIHZhbHVlPVxcXCJzdXBlclxcXCI+2K7Yp9i1INio2KfZhNmG2K7YqNipPC9vcHRpb24+XFxuICAgICAgICAgICAgICA8L3NlbGVjdD5cXG4gICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGl0ZW1zLWNlbnRlciBnYXAtMiBweC0yXFxcIj5cXG4gICAgICAgICAgICAgICAgPGlucHV0IHR5cGU9XFxcImNoZWNrYm94XFxcIiBjaGVja2VkPXtuZXdCb29rLmFsbG93RG93bmxvYWR9IG9uQ2hhbmdlPXtlID0+IHNldE5ld0Jvb2soey4uLm5ld0Jvb2ssIGFsbG93RG93bmxvYWQ6IGUudGFyZ2V0LmNoZWNrZWR9KX0gY2xhc3NOYW1lPVxcXCJhY2NlbnQtcmVkLTYwMFxcXCIgLz5cXG4gICAgICAgICAgICAgICAgPHNwYW4gY2xhc3NOYW1lPVxcXCJ0ZXh0LXhzIHRleHQtZ3JheS00MDBcXFwiPnt0LmFsbG93RG93bmxvYWR9PC9zcGFuPlxcbiAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZmxleCBnYXAtMlxcXCI+XFxuICAgICAgICAgICAgICAgIDxidXR0b24gb25DbGljaz17c2F2ZUJvb2t9IGNsYXNzTmFtZT1cXFwiZmxleC0xIGJnLXJlZC02MDAgcHktMyByb3VuZGVkLXhsIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHRleHQtWzEwcHhdIHNoYWRvdy1sZyBzaGFkb3ctcmVkLTYwMC8yMCB0ZXh0LXdoaXRlXFxcIj57ZWRpdGluZ0Jvb2tJZCA/IFxcXCLYrdmB2Lgg2KfZhNiq2LnYr9mK2YTYp9iqXFxcIiA6IFxcXCLYpdi22KfZgdipINix2YjYp9mK2KlcXFwifTwvYnV0dG9uPlxcbiAgICAgICAgICAgICAgICB7ZWRpdGluZ0Jvb2tJZCAmJiA8YnV0dG9uIG9uQ2xpY2s9eygpID0+IHsgc2V0RWRpdGluZ0Jvb2tJZChudWxsKTsgc2V0TmV3Qm9vayh7IHRpdGxlOiBcXFwiXFxcIiwgZGVzY3JpcHRpb246IFxcXCJcXFwiLCB0aHVtYm5haWxVcmw6IFxcXCJcXFwiLCBib29rVXJsOiBcXFwiXFxcIiwgc291cmNlVXJsOiBcXFwiXFxcIiwgY2F0ZWdvcnk6ICdvcGVuJywgYWxsb3dEb3dubG9hZDogZmFsc2UgfSk7IH19IGNsYXNzTmFtZT1cXFwiYmctd2hpdGUvMTAgcHgtNCByb3VuZGVkLXhsIHRleHQtWzEwcHhdIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHRleHQtd2hpdGVcXFwiPtil2YTYutin2KE8L2J1dHRvbj59XFxuICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJzcGFjZS15LThcXFwiPlxcbiAgICAgICAgICAgIDxoMyBjbGFzc05hbWU9XFxcInRleHQteGwgZm9udC1ibGFjayB1cHBlcmNhc2UgYm9yZGVyLXItNCBib3JkZXItcmVkLTYwMCBwci00IHRleHQtd2hpdGVcXFwiPtil2K/Yp9ix2Kkg2KfZhNmF2K3YqtmI2Ykg2KfZhNit2KfZhNmKPC9oMz5cXG4gICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZ3JpZCBncmlkLWNvbHMtMiBzbTpncmlkLWNvbHMtMiBsZzpncmlkLWNvbHMtMyBnYXAtNFxcXCI+XFxuICAgICAgICAgICAgICB7Wy4uLnZpZGVvcywgLi4uYm9va3NdLm1hcCgoaXRlbTogYW55KSA9PiAoXFxuICAgICAgICAgICAgICAgIDxkaXYga2V5PXtpdGVtLmlkfSBjbGFzc05hbWU9XFxcImJnLXdoaXRlLzUgYm9yZGVyIGJvcmRlci13aGl0ZS8xMCBwLTQgcm91bmRlZC0yeGwgZmxleCBmbGV4LWNvbCBqdXN0aWZ5LWJldHdlZW4gZ3JvdXBcXFwiPlxcbiAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGl0ZW1zLWNlbnRlciBnYXAtMyBvdmVyZmxvdy1oaWRkZW4gbWItM1xcXCI+XFxuICAgICAgICAgICAgICAgICAgICA8aW1nIHNyYz17aXRlbS50aHVtYm5haWxVcmwgfHwgTE9HT19VUkx9IGNsYXNzTmFtZT1cXFwidy0xMCBoLTEwIHJvdW5kZWQtbGcgb2JqZWN0LWNvdmVyIGJvcmRlciBib3JkZXItd2hpdGUvMTBcXFwiIC8+XFxuICAgICAgICAgICAgICAgICAgICA8c3BhbiBjbGFzc05hbWU9XFxcInRleHQtWzEwcHhdIGZvbnQtYmxhY2sgdGV4dC13aGl0ZSB0cnVuY2F0ZVxcXCI+e2l0ZW0udGl0bGV9PC9zcGFuPlxcbiAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGdhcC0xIGp1c3RpZnktZW5kXFxcIj5cXG4gICAgICAgICAgICAgICAgICAgIDxidXR0b24gb25DbGljaz17KCkgPT4ge1xcbiAgICAgICAgICAgICAgICAgICAgICBpZiAoJ3ZpZGVvVXJsJyBpbiBpdGVtKSB7XFxuICAgICAgICAgICAgICAgICAgICAgICAgc2V0RWRpdGluZ1ZpZElkKGl0ZW0uaWQpO1xcbiAgICAgICAgICAgICAgICAgICAgICAgIHNldE5ld1ZpZCh7Li4uaXRlbX0pO1xcbiAgICAgICAgICAgICAgICAgICAgICB9IGVsc2Uge1xcbiAgICAgICAgICAgICAgICAgICAgICAgIHNldEVkaXRpbmdCb29rSWQoaXRlbS5pZCk7XFxuICAgICAgICAgICAgICAgICAgICAgICAgc2V0TmV3Qm9vayh7Li4uaXRlbX0pO1xcbiAgICAgICAgICAgICAgICAgICAgICB9XFxuICAgICAgICAgICAgICAgICAgICAgIHdpbmRvdy5zY3JvbGxUbyh7IHRvcDogMCwgYmVoYXZpb3I6ICdzbW9vdGgnIH0pO1xcbiAgICAgICAgICAgICAgICAgICAgfX0gY2xhc3NOYW1lPVxcXCJwLTIgdGV4dC1ibHVlLTUwMCBob3ZlcjpiZy1ibHVlLTUwMC8xMCByb3VuZGVkLWxnIHRyYW5zaXRpb24tY29sb3JzXFxcIj48RWRpdDMgc2l6ZT17MTR9Lz48L2J1dHRvbj5cXG4gICAgICAgICAgICAgICAgICAgIDxidXR0b24gb25DbGljaz17KCkgPT4gZGVsZXRlRG9jKGRvYyhkYiwgJ3ZpZGVvVXJsJyBpbiBpdGVtID8gJ3ZpZGVvcycgOiAnYm9va3MnLCBpdGVtLmlkKSl9IGNsYXNzTmFtZT1cXFwicC0yIHRleHQtcmVkLTUwMCBob3ZlcjpiZy1yZWQtNTAwLzEwIHJvdW5kZWQtbGcgdHJhbnNpdGlvbi1jb2xvcnNcXFwiPjxUcmFzaDIgc2l6ZT17MTR9Lz48L2J1dHRvbj5cXG4gICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICApKX1cXG4gICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgPC9kaXY+XFxuICAgICAgICA8L2Rpdj5cXG4gICAgICApfVxcblxcbiAgICAgIHt0YWIgPT09ICdwb3N0cycgJiYgKFxcbiAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInNwYWNlLXktMTJcXFwiPlxcbiAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImJnLWJsYWNrLzQwIGJhY2tkcm9wLWJsdXItM3hsIHAtNiBzbTpwLTEwIHJvdW5kZWQtWzIuNXJlbV0gc206cm91bmRlZC1bNHJlbV0gYm9yZGVyIGJvcmRlci13aGl0ZS81IHNwYWNlLXktNlxcXCI+XFxuICAgICAgICAgICAgICA8aDMgY2xhc3NOYW1lPVxcXCJ0ZXh0LTJ4bCBmb250LWJsYWNrIHRleHQtd2hpdGUgZmxleCBpdGVtcy1jZW50ZXIgZ2FwLTNcXFwiPjxOZXdzcGFwZXIgY2xhc3NOYW1lPVxcXCJ0ZXh0LXJlZC02MDBcXFwiLz4ge2VkaXRpbmdQb3N0SWQgPyBcXFwi2KrYudiv2YrZhCDZhdmG2LTZiNixXFxcIiA6IFxcXCLZhti02LEg2KrYrdiv2YrYqyDZhNmE2LnZhdin2YTZgtipXFxcIn08L2gzPlxcbiAgICAgICAgICAgICAgPGlucHV0IHBsYWNlaG9sZGVyPVxcXCLYp9mE2LnZhtmI2KfZhlxcXCIgdmFsdWU9e25ld1Bvc3QudGl0bGV9IG9uQ2hhbmdlPXtlID0+IHNldE5ld1Bvc3Qoey4uLm5ld1Bvc3QsIHRpdGxlOiBlLnRhcmdldC52YWx1ZX0pfSBjbGFzc05hbWU9XFxcInctZnVsbCBiZy13aGl0ZS81IGJvcmRlciBib3JkZXItd2hpdGUvMTAgcC00IHJvdW5kZWQteGwgdGV4dC13aGl0ZSBvdXRsaW5lLW5vbmUgZm9udC1ib2xkIHRleHQtc21cXFwiIC8+XFxuICAgICAgICAgICAgICA8dGV4dGFyZWEgcGxhY2Vob2xkZXI9XFxcItin2YTZhdit2KrZiNmJXFxcIiB2YWx1ZT17bmV3UG9zdC5jb250ZW50fSBvbkNoYW5nZT17ZSA9PiBzZXROZXdQb3N0KHsuLi5uZXdQb3N0LCBjb250ZW50OiBlLnRhcmdldC52YWx1ZX0pfSBjbGFzc05hbWU9XFxcInctZnVsbCBiZy13aGl0ZS81IGJvcmRlciBib3JkZXItd2hpdGUvMTAgcC00IHJvdW5kZWQteGwgdGV4dC13aGl0ZSBvdXRsaW5lLW5vbmUgaC00MCB0ZXh0LXNtXFxcIiAvPlxcbiAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInNwYWNlLXktNFxcXCI+XFxuICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZmxleCBqdXN0aWZ5LWJldHdlZW4gaXRlbXMtY2VudGVyXFxcIj5cXG4gICAgICAgICAgICAgICAgICAgIDxzcGFuIGNsYXNzTmFtZT1cXFwidGV4dC1bMTBweF0gZm9udC1ibGFjayB1cHBlcmNhc2UgdGV4dC1ncmF5LTUwMFxcXCI+2KfZhNi12YjYsSAo2K3YqtmJIDMwINi12YjYsdipKTwvc3Bhbj5cXG4gICAgICAgICAgICAgICAgICAgIDxidXR0b24gb25DbGljaz17KCkgPT4gc2V0TmV3UG9zdCh7Li4ubmV3UG9zdCwgaW1hZ2VzOiBbXX0pfSBjbGFzc05hbWU9XFxcInRleHQtWzlweF0gdGV4dC1yZWQtNTAwIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHVuZGVybGluZVxcXCI+2KXYudin2K/YqSDYqti52YrZitmGPC9idXR0b24+XFxuICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJncmlkIGdyaWQtY29scy0xIHNtOmdyaWQtY29scy0yIGdhcC00XFxcIj5cXG4gICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJzcGFjZS15LTJcXFwiPlxcbiAgICAgICAgICAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJ0ZXh0LVs5cHhdIHRleHQtZ3JheS02MDAgdXBwZXJjYXNlIGZvbnQtYmxhY2tcXFwiPtix2YHYuSDZhdmGINin2YTYrNmH2KfYsjwvcD5cXG4gICAgICAgICAgICAgICAgICAgICAgIDxpbnB1dCB0eXBlPVxcXCJmaWxlXFxcIiBtdWx0aXBsZSBhY2NlcHQ9XFxcImltYWdlLypcXFwiIG9uQ2hhbmdlPXtoYW5kbGVQb3N0SW1hZ2VzfSBjbGFzc05hbWU9XFxcInctZnVsbCB0ZXh0LVsxMHB4XSB0ZXh0LWdyYXktNTAwIGZpbGU6bXItNCBmaWxlOnB5LTIgZmlsZTpweC00IGZpbGU6cm91bmRlZC1mdWxsIGZpbGU6Ym9yZGVyLTAgZmlsZTp0ZXh0LVs5cHhdIGZpbGU6Zm9udC1ibGFjayBmaWxlOmJnLXJlZC02MDAgZmlsZTp0ZXh0LXdoaXRlXFxcIiAvPlxcbiAgICAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwic3BhY2UteS0yXFxcIj5cXG4gICAgICAgICAgICAgICAgICAgICAgIDxwIGNsYXNzTmFtZT1cXFwidGV4dC1bOXB4XSB0ZXh0LWdyYXktNjAwIHVwcGVyY2FzZSBmb250LWJsYWNrXFxcIj7Ysdin2KjYtyDYtdmI2LHYqSDYrtin2LHYrNmKPC9wPlxcbiAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImZsZXggZ2FwLTJcXFwiPlxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgPGlucHV0IGlkPVxcXCJwb3N0LXVybC1pbWctYWRtaW5cXFwiIHBsYWNlaG9sZGVyPVxcXCLYsdin2KjYtyBVUkxcXFwiIGNsYXNzTmFtZT1cXFwiZmxleC0xIGJnLXdoaXRlLzUgYm9yZGVyIGJvcmRlci13aGl0ZS8xMCBwLTIgcm91bmRlZC14bCB0ZXh0LVsxMHB4XSB0ZXh0LXdoaXRlXFxcIiAvPlxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgPGJ1dHRvbiBvbkNsaWNrPXsoKSA9PiB7IFxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBjb25zdCBpbnB1dCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdwb3N0LXVybC1pbWctYWRtaW4nKSBhcyBIVE1MSW5wdXRFbGVtZW50O1xcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBpZihpbnB1dC52YWx1ZSkgc2V0TmV3UG9zdChwID0+ICh7Li4ucCwgaW1hZ2VzOiBbLi4ucC5pbWFnZXMsIGlucHV0LnZhbHVlXS5zbGljZSgwLCAzMCl9KSk7XFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIGlucHV0LnZhbHVlID0gXFxcIlxcXCI7XFxuICAgICAgICAgICAgICAgICAgICAgICAgICB9fSBjbGFzc05hbWU9XFxcImJnLXJlZC02MDAgcC0yIHB4LTQgcm91bmRlZC14bCB0ZXh0LXhzIHRleHQtd2hpdGUgc2hhZG93LWxnXFxcIj4rPC9idXR0b24+XFxuICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZmxleCBnYXAtMiBvdmVyZmxvdy14LWF1dG8gcGItNCBzY3JvbGxiYXItaGlkZVxcXCI+XFxuICAgICAgICAgICAgICAgICAgICB7bmV3UG9zdC5pbWFnZXMubWFwKChpbWcsIGkpID0+IChcXG4gICAgICAgICAgICAgICAgICAgICAgPGRpdiBrZXk9e2l9IGNsYXNzTmFtZT1cXFwidy0xNiBoLTE2IHNocmluay0wIHJvdW5kZWQtbGcgb3ZlcmZsb3ctaGlkZGVuIGJvcmRlciBib3JkZXItd2hpdGUvMTAgcmVsYXRpdmUgZ3JvdXBcXFwiPlxcbiAgICAgICAgICAgICAgICAgICAgICAgIDxpbWcgc3JjPXtpbWd9IGNsYXNzTmFtZT1cXFwidy1mdWxsIGgtZnVsbCBvYmplY3QtY292ZXJcXFwiIC8+XFxuICAgICAgICAgICAgICAgICAgICAgICAgPGJ1dHRvbiBvbkNsaWNrPXsoKSA9PiBzZXROZXdQb3N0KHAgPT4gKHsuLi5wLCBpbWFnZXM6IHAuaW1hZ2VzLmZpbHRlcigoXywgaWR4KSA9PiBpZHggIT09IGkpfSkpfSBjbGFzc05hbWU9XFxcImFic29sdXRlIGluc2V0LTAgYmctcmVkLTYwMC84MCBpdGVtcy1jZW50ZXIganVzdGlmeS1jZW50ZXIgaGlkZGVuIGdyb3VwLWhvdmVyOmZsZXhcXFwiPjxYIHNpemU9ezEyfS8+PC9idXR0b24+XFxuICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICAgICAgKSl9XFxuICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgPGlucHV0IHBsYWNlaG9sZGVyPXt0LnNvdXJjZVVybH0gdmFsdWU9e25ld1Bvc3Quc291cmNlVXJsfSBvbkNoYW5nZT17ZSA9PiBzZXROZXdQb3N0KHsuLi5uZXdQb3N0LCBzb3VyY2VVcmw6IGUudGFyZ2V0LnZhbHVlfSl9IGNsYXNzTmFtZT1cXFwidy1mdWxsIGJnLXdoaXRlLzUgYm9yZGVyIGJvcmRlci13aGl0ZS8xMCBwLTQgcm91bmRlZC14bCB0ZXh0LXdoaXRlIG91dGxpbmUtbm9uZSB0ZXh0LXhzXFxcIiAvPlxcbiAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImZsZXggZ2FwLTNcXFwiPlxcbiAgICAgICAgICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9e3NhdmVQb3N0fSBjbGFzc05hbWU9XFxcImZsZXgtMSBiZy1yZWQtNjAwIHB5LTQgcm91bmRlZC0yeGwgZm9udC1ibGFjayB1cHBlcmNhc2UgdGV4dC14cyB0cmFja2luZy13aWRlc3Qgc2hhZG93LTJ4bCBzaGFkb3ctcmVkLTYwMC8yMCB0ZXh0LXdoaXRlXFxcIj57ZWRpdGluZ1Bvc3RJZCA/IFxcXCLYrdmB2Lgg2KfZhNiq2LnYr9mK2YTYp9iqXFxcIiA6IFxcXCLZhti02LEg2YTZhNi52YXYp9mE2YLYqVxcXCJ9PC9idXR0b24+XFxuICAgICAgICAgICAgICAgIHtlZGl0aW5nUG9zdElkICYmIDxidXR0b24gb25DbGljaz17KCkgPT4geyBzZXRFZGl0aW5nUG9zdElkKG51bGwpOyBzZXROZXdQb3N0KHsgdGl0bGU6IFxcXCJcXFwiLCBjb250ZW50OiBcXFwiXFxcIiwgaW1hZ2VzOiBbXSwgc291cmNlVXJsOiBcXFwiXFxcIiB9KTsgfX0gY2xhc3NOYW1lPVxcXCJiZy13aGl0ZS8xMCBweC02IHJvdW5kZWQtMnhsIGZvbnQtYmxhY2sgdGV4dC14cyB1cHBlcmNhc2UgdGV4dC13aGl0ZVxcXCI+2KXZhNi62KfYoTwvYnV0dG9uPn1cXG4gICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwic3BhY2UteS02XFxcIj5cXG4gICAgICAgICAgICAgIDxoMyBjbGFzc05hbWU9XFxcInRleHQteGwgZm9udC1ibGFjayB1cHBlcmNhc2UgYm9yZGVyLXItNCBib3JkZXItcmVkLTYwMCBwci00IHRleHQtd2hpdGVcXFwiPtil2K/Yp9ix2Kkg2KfZhNmF2YbYtNmI2LHYp9iqINin2YTYs9in2KjZgtipPC9oMz5cXG4gICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJncmlkIGdhcC00XFxcIj5cXG4gICAgICAgICAgICAgICAge3Bvc3RzLm1hcChwID0+IChcXG4gICAgICAgICAgICAgICAgICA8ZGl2IGtleT17cC5pZH0gY2xhc3NOYW1lPVxcXCJiZy13aGl0ZS81IGJvcmRlciBib3JkZXItd2hpdGUvMTAgcC00IHJvdW5kZWQtM3hsIGZsZXggaXRlbXMtY2VudGVyIGp1c3RpZnktYmV0d2VlbiBnYXAtNCBncm91cFxcXCI+XFxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZmxleCBpdGVtcy1jZW50ZXIgZ2FwLTQgb3ZlcmZsb3ctaGlkZGVuXFxcIj5cXG4gICAgICAgICAgICAgICAgICAgICAge3AuaW1hZ2VzWzBdICYmIDxpbWcgc3JjPXtwLmltYWdlc1swXX0gY2xhc3NOYW1lPVxcXCJ3LTE0IGgtMTQgcm91bmRlZC14bCBvYmplY3QtY292ZXIgYm9yZGVyIGJvcmRlci13aGl0ZS8xMFxcXCIgLz59XFxuICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJvdmVyZmxvdy1oaWRkZW5cXFwiPlxcbiAgICAgICAgICAgICAgICAgICAgICAgIDxwIGNsYXNzTmFtZT1cXFwiZm9udC1ibGFjayB0ZXh0LXdoaXRlIHRleHQtc20gdHJ1bmNhdGVcXFwiPntwLnRpdGxlfTwvcD5cXG4gICAgICAgICAgICAgICAgICAgICAgICA8cCBjbGFzc05hbWU9XFxcInRleHQtWzlweF0gdGV4dC1ncmF5LTUwMCBmb250LWJsYWNrIHVwcGVyY2FzZVxcXCI+e25ldyBEYXRlKHAudGltZXN0YW1wKS50b0xvY2FsZURhdGVTdHJpbmcoKX08L3A+XFxuICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZmxleCBnYXAtMlxcXCI+XFxuICAgICAgICAgICAgICAgICAgICAgIDxidXR0b24gb25DbGljaz17KCkgPT4geyBzZXRFZGl0aW5nUG9zdElkKHAuaWQpOyBzZXROZXdQb3N0KHsuLi5wfSk7IHdpbmRvdy5zY3JvbGxUbyh7IHRvcDogMCwgYmVoYXZpb3I6ICdzbW9vdGgnIH0pOyB9fSBjbGFzc05hbWU9XFxcInAtMyBiZy1ibHVlLTUwMC8xMCB0ZXh0LWJsdWUtNTAwIHJvdW5kZWQteGwgaG92ZXI6YmctYmx1ZS01MDAgaG92ZXI6dGV4dC13aGl0ZSB0cmFuc2l0aW9uLWFsbFxcXCI+PEVkaXQzIHNpemU9ezE2fS8+PC9idXR0b24+XFxuICAgICAgICAgICAgICAgICAgICAgIDxidXR0b24gb25DbGljaz17KCkgPT4gZGVsZXRlRG9jKGRvYyhkYiwgJ3Bvc3RzJywgcC5pZCkpfSBjbGFzc05hbWU9XFxcInAtMyBiZy1yZWQtNjAwLzEwIHRleHQtcmVkLTYwMCByb3VuZGVkLXhsIGhvdmVyOmJnLXJlZC02MDAgaG92ZXI6dGV4dC13aGl0ZSB0cmFuc2l0aW9uLWFsbFxcXCI+PFRyYXNoMiBzaXplPXsxNn0vPjwvYnV0dG9uPlxcbiAgICAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAgICkpfVxcbiAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgIDwvZGl2PlxcbiAgICAgICl9XFxuXFxuICAgICAge3RhYiA9PT0gJ3BsYW5zJyAmJiAoXFxuICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwic3BhY2UteS0xMlxcXCI+XFxuICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiYmctd2hpdGUvNSBwLTYgc206cC0xMCByb3VuZGVkLVsyLjVyZW1dIGJvcmRlciBib3JkZXItd2hpdGUvMTAgc3BhY2UteS02XFxcIj5cXG4gICAgICAgICAgICAgIDxoMyBjbGFzc05hbWU9XFxcInRleHQteGwgZm9udC1ibGFjayB1cHBlcmNhc2UgYm9yZGVyLWIgYm9yZGVyLXdoaXRlLzEwIHBiLTQgdGV4dC13aGl0ZVxcXCI+e2VkaXRpbmdQbGFuSWQgPyBcXFwi2KrYudiv2YrZhCDYqNin2YLYqVxcXCIgOiBcXFwi2KXYttin2YHYqSDYqNin2YLYqSDYrNiv2YrYr9ipXFxcIn08L2gzPlxcbiAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImdyaWQgc206Z3JpZC1jb2xzLTIgZ2FwLTRcXFwiPlxcbiAgICAgICAgICAgICAgICA8aW5wdXQgcGxhY2Vob2xkZXI9XFxcItin2LPZhSDYp9mE2KjYp9mC2KlcXFwiIHZhbHVlPXtuZXdQbGFuLm5hbWV9IG9uQ2hhbmdlPXtlID0+IHNldE5ld1BsYW4oey4uLm5ld1BsYW4sIG5hbWU6IGUudGFyZ2V0LnZhbHVlfSl9IGNsYXNzTmFtZT1cXFwiYmctYmxhY2svNDAgYm9yZGVyIGJvcmRlci13aGl0ZS8xMCBwLTQgcm91bmRlZC14bCB0ZXh0LXdoaXRlIHRleHQteHMgb3V0bGluZS1ub25lXFxcIiAvPlxcbiAgICAgICAgICAgICAgICA8aW5wdXQgcGxhY2Vob2xkZXI9XFxcItin2YTYs9i52LFcXFwiIHR5cGU9XFxcIm51bWJlclxcXCIgdmFsdWU9e25ld1BsYW4ucHJpY2V9IG9uQ2hhbmdlPXtlID0+IHNldE5ld1BsYW4oey4uLm5ld1BsYW4sIHByaWNlOiBOdW1iZXIoZS50YXJnZXQudmFsdWUpfSl9IGNsYXNzTmFtZT1cXFwiYmctYmxhY2svNDAgYm9yZGVyIGJvcmRlci13aGl0ZS8xMCBwLTQgcm91bmRlZC14bCB0ZXh0LXdoaXRlIHRleHQteHMgb3V0bGluZS1ub25lXFxcIiAvPlxcbiAgICAgICAgICAgICAgICA8aW5wdXQgcGxhY2Vob2xkZXI9XFxcItin2YTZhdiv2KkgKNix2YLZhSlcXFwiIHR5cGU9XFxcIm51bWJlclxcXCIgdmFsdWU9e25ld1BsYW4uZHVyYXRpb259IG9uQ2hhbmdlPXtlID0+IHNldE5ld1BsYW4oey4uLm5ld1BsYW4sIGR1cmF0aW9uOiBOdW1iZXIoZS50YXJnZXQudmFsdWUpfSl9IGNsYXNzTmFtZT1cXFwiYmctYmxhY2svNDAgYm9yZGVyIGJvcmRlci13aGl0ZS8xMCBwLTQgcm91bmRlZC14bCB0ZXh0LXdoaXRlIHRleHQteHMgb3V0bGluZS1ub25lXFxcIiAvPlxcbiAgICAgICAgICAgICAgICA8c2VsZWN0IHZhbHVlPXtuZXdQbGFuLnVuaXR9IG9uQ2hhbmdlPXtlID0+IHNldE5ld1BsYW4oey4uLm5ld1BsYW4sIHVuaXQ6IGUudGFyZ2V0LnZhbHVlIGFzIGFueX0pfSBjbGFzc05hbWU9XFxcImJnLWJsYWNrLzQwIGJvcmRlciBib3JkZXItd2hpdGUvMTAgcC00IHJvdW5kZWQteGwgdGV4dC13aGl0ZSB0ZXh0LXhzXFxcIj5cXG4gICAgICAgICAgICAgICAgICAgPG9wdGlvbiB2YWx1ZT1cXFwibWludXRlc1xcXCI+2K/Zgtin2KbZgjwvb3B0aW9uPlxcbiAgICAgICAgICAgICAgICAgICA8b3B0aW9uIHZhbHVlPVxcXCJob3Vyc1xcXCI+2LPYp9i52KfYqjwvb3B0aW9uPlxcbiAgICAgICAgICAgICAgICAgICA8b3B0aW9uIHZhbHVlPVxcXCJkYXlzXFxcIj7Yo9mK2KfZhTwvb3B0aW9uPlxcbiAgICAgICAgICAgICAgICAgICA8b3B0aW9uIHZhbHVlPVxcXCJtb250aHNcXFwiPtij2LTZh9ixPC9vcHRpb24+XFxuICAgICAgICAgICAgICAgIDwvc2VsZWN0PlxcbiAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICA8aW5wdXQgcGxhY2Vob2xkZXI9XFxcItix2YLZhSDZiNin2KrYs9in2Kgg2KfZhNiv2YHYuVxcXCIgdmFsdWU9e25ld1BsYW4ud2hhdHNhcHB9IG9uQ2hhbmdlPXtlID0+IHNldE5ld1BsYW4oey4uLm5ld1BsYW4sIHdoYXRzYXBwOiBlLnRhcmdldC52YWx1ZX0pfSBjbGFzc05hbWU9XFxcInctZnVsbCBiZy1ibGFjay80MCBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIHAtNCByb3VuZGVkLXhsIHRleHQtd2hpdGUgdGV4dC14cyBvdXRsaW5lLW5vbmVcXFwiIC8+XFxuICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZmxleCBnYXAtMlxcXCI+XFxuICAgICAgICAgICAgICAgIDxidXR0b24gb25DbGljaz17c2F2ZVBsYW59IGNsYXNzTmFtZT1cXFwiZmxleC0xIGJnLXJlZC02MDAgcC00IHJvdW5kZWQteGwgZm9udC1ibGFjayB1cHBlcmNhc2UgdGV4dC14cyBzaGFkb3cteGwgdGV4dC13aGl0ZVxcXCI+e2VkaXRpbmdQbGFuSWQgPyBcXFwi2K3Zgdi4INin2YTYqti52K/ZitmE2KfYqlxcXCIgOiBcXFwi2K3Zgdi4INin2YTYqNin2YLYqVxcXCJ9PC9idXR0b24+XFxuICAgICAgICAgICAgICAgIHtlZGl0aW5nUGxhbklkICYmIDxidXR0b24gb25DbGljaz17KCkgPT4geyBzZXRFZGl0aW5nUGxhbklkKG51bGwpOyBzZXROZXdQbGFuKHsgbmFtZTogXFxcIlxcXCIsIHByaWNlOiAwLCB3aGF0c2FwcDogXFxcIlxcXCIsIGR1cmF0aW9uOiAzMCwgdW5pdDogJ2RheXMnIH0pOyB9fSBjbGFzc05hbWU9XFxcImJnLXdoaXRlLzEwIHB4LTYgcm91bmRlZC14bCBmb250LWJsYWNrIHRleHQteHMgdXBwZXJjYXNlIHRleHQtd2hpdGVcXFwiPtil2YTYutin2KE8L2J1dHRvbj59XFxuICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInNwYWNlLXktNlxcXCI+XFxuICAgICAgICAgICAgICA8aDMgY2xhc3NOYW1lPVxcXCJ0ZXh0LXhsIGZvbnQtYmxhY2sgdXBwZXJjYXNlIGJvcmRlci1yLTQgYm9yZGVyLXJlZC02MDAgcHItNCB0ZXh0LXdoaXRlXFxcIj7Ypdiv2KfYsdipINin2YTYqNin2YLYp9iqINin2YTYrdin2YTZitipPC9oMz5cXG4gICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJncmlkIGdyaWQtY29scy0yIHNtOmdyaWQtY29scy0yIGxnOmdyaWQtY29scy0zIGdhcC00XFxcIj5cXG4gICAgICAgICAgICAgICAge3BsYW5zLm1hcChwID0+IChcXG4gICAgICAgICAgICAgICAgICA8ZGl2IGtleT17cC5pZH0gY2xhc3NOYW1lPVxcXCJiZy13aGl0ZS81IGJvcmRlciBib3JkZXItd2hpdGUvMTAgcC01IHJvdW5kZWQtM3hsIGZsZXggZmxleC1jb2wganVzdGlmeS1iZXR3ZWVuIGdhcC00IGdyb3VwXFxcIj5cXG4gICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJvdmVyZmxvdy1oaWRkZW5cXFwiPlxcbiAgICAgICAgICAgICAgICAgICAgICA8cCBjbGFzc05hbWU9XFxcImZvbnQtYmxhY2sgdGV4dC13aGl0ZSB0ZXh0LXNtIHRydW5jYXRlXFxcIj57cC5uYW1lfTwvcD5cXG4gICAgICAgICAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJ0ZXh0LXJlZC01MDAgdGV4dC1bOXB4XSBmb250LWJsYWNrIHVwcGVyY2FzZVxcXCI+e3AucHJpY2V9IHt0LmxlfSAvIHtwLmR1cmF0aW9ufSB7dFtwLnVuaXRdIHx8IHAudW5pdH08L3A+XFxuICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGdhcC0xIGp1c3RpZnktZW5kXFxcIj5cXG4gICAgICAgICAgICAgICAgICAgICAgPGJ1dHRvbiBvbkNsaWNrPXsoKSA9PiB7IHNldEVkaXRpbmdQbGFuSWQocC5pZCk7IHNldE5ld1BsYW4oey4uLnB9KTsgd2luZG93LnNjcm9sbFRvKHsgdG9wOiAwLCBiZWhhdmlvcjogJ3Ntb290aCcgfSk7IH19IGNsYXNzTmFtZT1cXFwicC0yIHRleHQtYmx1ZS01MDAgaG92ZXI6YmctYmx1ZS01MDAvMTAgcm91bmRlZC1sZyB0cmFuc2l0aW9uLWFsbFxcXCI+PEVkaXQzIHNpemU9ezE2fS8+PC9idXR0b24+XFxuICAgICAgICAgICAgICAgICAgICAgIDxidXR0b24gb25DbGljaz17KCkgPT4gZGVsZXRlRG9jKGRvYyhkYiwgJ3N1YnNjcmlwdGlvbl9wbGFucycsIHAuaWQpKX0gY2xhc3NOYW1lPVxcXCJwLTIgdGV4dC1yZWQtNTAwIGhvdmVyOmJnLXJlZC01MDAvMTAgcm91bmRlZC1sZyB0cmFuc2l0aW9uLWFsbFxcXCI+PFRyYXNoMiBzaXplPXsxNn0vPjwvYnV0dG9uPlxcbiAgICAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAgICkpfVxcbiAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgIDwvZGl2PlxcbiAgICAgICl9XFxuXFxuICAgICAge3RhYiA9PT0gJ3NlYXNvbnMnICYmIChcXG4gICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJzcGFjZS15LTEyXFxcIj5cXG4gICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJnbGFzcy1lZmZlY3QgcC02IHNtOnAtMTAgcm91bmRlZC1bMi41cmVtXSBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIHNwYWNlLXktNlxcXCI+XFxuICAgICAgICAgICAgICA8aDMgY2xhc3NOYW1lPVxcXCJ0ZXh0LXhsIGZvbnQtYmxhY2sgdGV4dC13aGl0ZSBmbGV4IGl0ZW1zLWNlbnRlciBnYXAtMyBib3JkZXItYiBib3JkZXItd2hpdGUvMTAgcGItNFxcXCI+PExheWVycyBjbGFzc05hbWU9XFxcInRleHQtcmVkLTYwMFxcXCIvPiB7ZWRpdGluZ1NlYXNvbklkID8gXFxcItiq2LnYr9mK2YQg2YXZiNiz2YVcXFwiIDogXFxcItil2LbYp9mB2Kkg2YXZiNiz2YUg2KzYr9mK2K9cXFwifTwvaDM+XFxuICAgICAgICAgICAgICA8aW5wdXQgcGxhY2Vob2xkZXI9e3Quc2Vhc29uTmFtZX0gdmFsdWU9e25ld1NlYXNvbi50aXRsZX0gb25DaGFuZ2U9e2UgPT4gc2V0TmV3U2Vhc29uKHsuLi5uZXdTZWFzb24sIHRpdGxlOiBlLnRhcmdldC52YWx1ZX0pfSBjbGFzc05hbWU9XFxcInctZnVsbCBiZy13aGl0ZS81IGJvcmRlciBib3JkZXItd2hpdGUvMTAgcC0zIHJvdW5kZWQteGwgdGV4dC13aGl0ZSB0ZXh0LXhzIG91dGxpbmUtbm9uZVxcXCIgLz5cXG4gICAgICAgICAgICAgIDx0ZXh0YXJlYSBwbGFjZWhvbGRlcj17dC5zZWFzb25EZXNjfSB2YWx1ZT17bmV3U2Vhc29uLmRlc2NyaXB0aW9ufSBvbkNoYW5nZT17ZSA9PiBzZXROZXdTZWFzb24oey4uLm5ld1NlYXNvbiwgZGVzY3JpcHRpb246IGUudGFyZ2V0LnZhbHVlfSl9IGNsYXNzTmFtZT1cXFwidy1mdWxsIGJnLXdoaXRlLzUgYm9yZGVyIGJvcmRlci13aGl0ZS8xMCBwLTMgcm91bmRlZC14bCBoLTIwIHRleHQtd2hpdGUgdGV4dC14cyBvdXRsaW5lLW5vbmVcXFwiIC8+XFxuICAgICAgICAgICAgICA8RmlsZUlucHV0IGxhYmVsPXt0LnNlYXNvbkNvdmVyfSBwbGFjZWhvbGRlcj1cXFwi2LHYp9io2Lcg2KfZhNi12YjYsdipXFxcIiB2YWx1ZT17bmV3U2Vhc29uLnRodW1ibmFpbFVybH0gb25WYWx1ZUNoYW5nZT17KHZhbCkgPT4gc2V0TmV3U2Vhc29uKHsuLi5uZXdTZWFzb24sIHRodW1ibmFpbFVybDogdmFsfSl9IC8+XFxuICAgICAgICAgICAgICA8c2VsZWN0IHZhbHVlPXtuZXdTZWFzb24uY2F0ZWdvcnl9IG9uQ2hhbmdlPXtlID0+IHNldE5ld1NlYXNvbih7Li4ubmV3U2Vhc29uLCBjYXRlZ29yeTogZS50YXJnZXQudmFsdWUgYXMgYW55fSl9IGNsYXNzTmFtZT1cXFwidy1mdWxsIGJnLWJsYWNrIGJvcmRlciBib3JkZXItd2hpdGUvMTAgcC0zIHJvdW5kZWQteGwgdGV4dC13aGl0ZSB0ZXh0LXhzXFxcIj5cXG4gICAgICAgICAgICAgICAgPG9wdGlvbiB2YWx1ZT1cXFwib3BlblxcXCI+2YXYqtin2K0g2YTZhNis2YXZiti5PC9vcHRpb24+XFxuICAgICAgICAgICAgICAgIDxvcHRpb24gdmFsdWU9XFxcInN1cGVyXFxcIj7Yrtin2LUg2KjYp9mE2YbYrtio2Kk8L29wdGlvbj5cXG4gICAgICAgICAgICAgIDwvc2VsZWN0PlxcbiAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInNwYWNlLXktMlxcXCI+XFxuICAgICAgICAgICAgICAgIDxsYWJlbCBjbGFzc05hbWU9XFxcInRleHQteHMgZm9udC1ibGFjayB1cHBlcmNhc2UgdGV4dC1ncmF5LTUwMCBweC0yXFxcIj57dC5zZWxlY3RWaWRlb3N9PC9sYWJlbD5cXG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImdyaWQgZ3JpZC1jb2xzLTIgc206Z3JpZC1jb2xzLTMgZ2FwLTIgbWF4LWgtNDAgb3ZlcmZsb3cteS1hdXRvIHAtMiBiZy1ibGFjay80MCByb3VuZGVkLXhsIGJvcmRlciBib3JkZXItd2hpdGUvNSBzY3JvbGxiYXItaGlkZVxcXCI+XFxuICAgICAgICAgICAgICAgICAge3ZpZGVvcy5tYXAodiA9PiAoXFxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGtleT17di5pZH0gb25DbGljaz17KCkgPT4ge1xcbiAgICAgICAgICAgICAgICAgICAgICBjb25zdCBpZHMgPSBuZXdTZWFzb24udmlkZW9JZHMuaW5jbHVkZXModi5pZCkgPyBuZXdTZWFzb24udmlkZW9JZHMuZmlsdGVyKGlkID0+IGlkICE9PSB2LmlkKSA6IFsuLi5uZXdTZWFzb24udmlkZW9JZHMsIHYuaWRdO1xcbiAgICAgICAgICAgICAgICAgICAgICBzZXROZXdTZWFzb24oey4uLm5ld1NlYXNvbiwgdmlkZW9JZHM6IGlkc30pO1xcbiAgICAgICAgICAgICAgICAgICAgfX0gY2xhc3NOYW1lPXtgcC0yIHJvdW5kZWQtbGcgdGV4dC1bOXB4XSBmb250LWJsYWNrIGN1cnNvci1wb2ludGVyIHRyYW5zaXRpb24tYWxsIGJvcmRlciAke25ld1NlYXNvbi52aWRlb0lkcy5pbmNsdWRlcyh2LmlkKSA/ICdiZy1yZWQtNjAwIGJvcmRlci1yZWQtNTAwIHRleHQtd2hpdGUnIDogJ2JnLXdoaXRlLzUgYm9yZGVyLXdoaXRlLzEwIHRleHQtZ3JheS01MDAnfWB9PlxcbiAgICAgICAgICAgICAgICAgICAgICB7di50aXRsZX1cXG4gICAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICAgICkpfVxcbiAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImZsZXggZ2FwLTJcXFwiPlxcbiAgICAgICAgICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9e3NhdmVTZWFzb259IGNsYXNzTmFtZT1cXFwiZmxleC0xIGJnLXJlZC02MDAgcHktMyByb3VuZGVkLXhsIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHRleHQtWzEwcHhdIHNoYWRvdy1sZyBzaGFkb3ctcmVkLTYwMC8yMCB0ZXh0LXdoaXRlXFxcIj57ZWRpdGluZ1NlYXNvbklkID8gXFxcItit2YHYuCDYp9mE2KrYudiv2YrZhNin2KpcXFwiIDogXFxcItil2LbYp9mB2Kkg2YXZiNiz2YVcXFwifTwvYnV0dG9uPlxcbiAgICAgICAgICAgICAgICB7ZWRpdGluZ1NlYXNvbklkICYmIDxidXR0b24gb25DbGljaz17KCkgPT4geyBzZXRFZGl0aW5nU2Vhc29uSWQobnVsbCk7IHNldE5ld1NlYXNvbih7IHRpdGxlOiBcXFwiXFxcIiwgZGVzY3JpcHRpb246IFxcXCJcXFwiLCB0aHVtYm5haWxVcmw6IFxcXCJcXFwiLCBjYXRlZ29yeTogJ29wZW4nLCB2aWRlb0lkczogW10gfSk7IH19IGNsYXNzTmFtZT1cXFwiYmctd2hpdGUvMTAgcHgtNCByb3VuZGVkLXhsIHRleHQtWzEwcHhdIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHRleHQtd2hpdGVcXFwiPtil2YTYutin2KE8L2J1dHRvbj59XFxuICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInNwYWNlLXktNlxcXCI+XFxuICAgICAgICAgICAgICA8aDMgY2xhc3NOYW1lPVxcXCJ0ZXh0LXhsIGZvbnQtYmxhY2sgdXBwZXJjYXNlIGJvcmRlci1yLTQgYm9yZGVyLXJlZC02MDAgcHItNCB0ZXh0LXdoaXRlXFxcIj7Ypdiv2KfYsdipINin2YTZhdmI2KfYs9mFINin2YTYrdin2YTZitipPC9oMz5cXG4gICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJncmlkIGdyaWQtY29scy0yIHNtOmdyaWQtY29scy0yIGxnOmdyaWQtY29scy0zIGdhcC00XFxcIj5cXG4gICAgICAgICAgICAgICAge3NlYXNvbnMubWFwKHMgPT4gKFxcbiAgICAgICAgICAgICAgICAgIDxkaXYga2V5PXtzLmlkfSBjbGFzc05hbWU9XFxcImJnLXdoaXRlLzUgYm9yZGVyIGJvcmRlci13aGl0ZS8xMCBwLTUgcm91bmRlZC0zeGwgZmxleCBmbGV4LWNvbCBqdXN0aWZ5LWJldHdlZW4gZ2FwLTQgZ3JvdXBcXFwiPlxcbiAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImZsZXggaXRlbXMtY2VudGVyIGdhcC0zIG92ZXJmbG93LWhpZGRlblxcXCI+XFxuICAgICAgICAgICAgICAgICAgICAgIDxpbWcgc3JjPXtzLnRodW1ibmFpbFVybCB8fCBMT0dPX1VSTH0gY2xhc3NOYW1lPVxcXCJ3LTEwIGgtMTAgcm91bmRlZC1sZyBvYmplY3QtY292ZXIgYm9yZGVyIGJvcmRlci13aGl0ZS8xMFxcXCIgLz5cXG4gICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcIm92ZXJmbG93LWhpZGRlblxcXCI+XFxuICAgICAgICAgICAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJmb250LWJsYWNrIHRleHQtd2hpdGUgdGV4dC1zbSB0cnVuY2F0ZVxcXCI+e3MudGl0bGV9PC9wPlxcbiAgICAgICAgICAgICAgICAgICAgICAgIDxwIGNsYXNzTmFtZT1cXFwidGV4dC1yZWQtNTAwIHRleHQtWzlweF0gZm9udC1ibGFjayB1cHBlcmNhc2VcXFwiPntzLnZpZGVvSWRzLmxlbmd0aH0g2YHZitiv2YrZiDwvcD5cXG4gICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGdhcC0xIGp1c3RpZnktZW5kXFxcIj5cXG4gICAgICAgICAgICAgICAgICAgICAgPGJ1dHRvbiBvbkNsaWNrPXsoKSA9PiB7IHNldEVkaXRpbmdTZWFzb25JZChzLmlkKTsgc2V0TmV3U2Vhc29uKHsuLi5zfSk7IHdpbmRvdy5zY3JvbGxUbyh7IHRvcDogMCwgYmVoYXZpb3I6ICdzbW9vdGgnIH0pOyB9fSBjbGFzc05hbWU9XFxcInAtMiB0ZXh0LWJsdWUtNTAwIGhvdmVyOmJnLWJsdWUtNTAwLzEwIHJvdW5kZWQtbGcgdHJhbnNpdGlvbi1hbGxcXFwiPjxFZGl0MyBzaXplPXsxNn0vPjwvYnV0dG9uPlxcbiAgICAgICAgICAgICAgICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9eygpID0+IGRlbGV0ZURvYyhkb2MoZGIsICdzZWFzb25zJywgcy5pZCkpfSBjbGFzc05hbWU9XFxcInAtMiB0ZXh0LXJlZC01MDAgaG92ZXI6YmctcmVkLTUwMC8xMCByb3VuZGVkLWxnIHRyYW5zaXRpb24tYWxsXFxcIj48VHJhc2gyIHNpemU9ezE2fS8+PC9idXR0b24+XFxuICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgKSl9XFxuICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgPC9kaXY+XFxuICAgICAgKX1cXG4gICAgICB7dGFiID09PSAnc2V0dGluZ3MnICYmIChcXG4gICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJzcGFjZS15LTEyXFxcIj5cXG4gICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJnbGFzcy1lZmZlY3QgcC02IHNtOnAtMTAgcm91bmRlZC1bMi41cmVtXSBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIHNwYWNlLXktNlxcXCI+XFxuICAgICAgICAgICAgICA8aDMgY2xhc3NOYW1lPVxcXCJ0ZXh0LXhsIGZvbnQtYmxhY2sgdGV4dC13aGl0ZSBmbGV4IGl0ZW1zLWNlbnRlciBnYXAtMyBib3JkZXItYiBib3JkZXItd2hpdGUvMTAgcGItNFxcXCI+PFNldHRpbmdzIGNsYXNzTmFtZT1cXFwidGV4dC1yZWQtNjAwXFxcIi8+IHt0LnNldHRpbmdzVGFifTwvaDM+XFxuICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwic3BhY2UteS0yXFxcIj5cXG4gICAgICAgICAgICAgICAgPGxhYmVsIGNsYXNzTmFtZT1cXFwidGV4dC14cyBmb250LWJsYWNrIHVwcGVyY2FzZSB0ZXh0LWdyYXktNTAwIHB4LTJcXFwiPnt0LmFkbWluTmFtZUxhYmVsfTwvbGFiZWw+XFxuICAgICAgICAgICAgICAgIDxpbnB1dCBwbGFjZWhvbGRlcj17dC5hZG1pbk5hbWVMYWJlbH0gdmFsdWU9e25ld0FkbWluTmFtZX0gb25DaGFuZ2U9e2UgPT4gc2V0TmV3QWRtaW5OYW1lKGUudGFyZ2V0LnZhbHVlKX0gY2xhc3NOYW1lPVxcXCJ3LWZ1bGwgYmctd2hpdGUvNSBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIHAtMyByb3VuZGVkLXhsIHRleHQtd2hpdGUgdGV4dC14cyBvdXRsaW5lLW5vbmVcXFwiIC8+XFxuICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgIDxidXR0b24gb25DbGljaz17c2F2ZVNldHRpbmdzfSBjbGFzc05hbWU9XFxcInctZnVsbCBiZy1yZWQtNjAwIHB5LTMgcm91bmRlZC14bCBmb250LWJsYWNrIHVwcGVyY2FzZSB0ZXh0LVsxMHB4XSBzaGFkb3ctbGcgc2hhZG93LXJlZC02MDAvMjAgdGV4dC13aGl0ZVxcXCI+e3Quc2F2ZVNldHRpbmdzfTwvYnV0dG9uPlxcbiAgICAgICAgICAgICAgXFxuICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwicHQtNiBib3JkZXItdCBib3JkZXItd2hpdGUvMTAgc3BhY2UteS00XFxcIj5cXG4gICAgICAgICAgICAgICAgPGJ1dHRvbiBcXG4gICAgICAgICAgICAgICAgICBvbkNsaWNrPXtkb3dubG9hZFByb2plY3RGaWxlc30gXFxuICAgICAgICAgICAgICAgICAgZGlzYWJsZWQ9e2lzRG93bmxvYWRpbmd9XFxuICAgICAgICAgICAgICAgICAgY2xhc3NOYW1lPXtjbihcXG4gICAgICAgICAgICAgICAgICAgIFxcXCJ3LWZ1bGwgcHktNCByb3VuZGVkLXhsIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHRleHQteHMgZmxleCBpdGVtcy1jZW50ZXIganVzdGlmeS1jZW50ZXIgZ2FwLTIgdHJhbnNpdGlvbi1hbGwgdGV4dC13aGl0ZVxcXCIsXFxuICAgICAgICAgICAgICAgICAgICBpc0Rvd25sb2FkaW5nID8gXFxcImJnLXdoaXRlLzEwIG9wYWNpdHktNTAgY3Vyc29yLW5vdC1hbGxvd2VkXFxcIiA6IFxcXCJiZy13aGl0ZS81IGJvcmRlciBib3JkZXItd2hpdGUvMTAgaG92ZXI6Ymctd2hpdGUvMTBcXFwiXFxuICAgICAgICAgICAgICAgICAgKX1cXG4gICAgICAgICAgICAgICAgPlxcbiAgICAgICAgICAgICAgICAgIDxEb3dubG9hZCBzaXplPXsxOH0gY2xhc3NOYW1lPXtjbihcXFwidGV4dC1yZWQtNjAwXFxcIiwgaXNEb3dubG9hZGluZyAmJiBcXFwiYW5pbWF0ZS1ib3VuY2VcXFwiKX0gLz5cXG4gICAgICAgICAgICAgICAgICB7aXNEb3dubG9hZGluZyA/IFxcXCLYrNin2LHZiiDYp9mE2KrYrdmF2YrZhC4uLlxcXCIgOiB0LmRvd25sb2FkUHJvamVjdH1cXG4gICAgICAgICAgICAgICAgPC9idXR0b24+XFxuICAgICAgICAgICAgICAgIHtkb3dubG9hZFN0YXR1cyAmJiAoXFxuICAgICAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJ0ZXh0LWNlbnRlciB0ZXh0LVsxMHB4XSBmb250LWJsYWNrIHRleHQtcmVkLTUwMCBhbmltYXRlLXB1bHNlXFxcIj57ZG93bmxvYWRTdGF0dXN9PC9wPlxcbiAgICAgICAgICAgICAgICApfVxcbiAgICAgICAgICAgICAgICBcXG4gICAgICAgICAgICAgICAgPGJ1dHRvbiBcXG4gICAgICAgICAgICAgICAgICBvbkNsaWNrPXsoKSA9PiB7XFxuICAgICAgICAgICAgICAgICAgICBsb2NhbFN0b3JhZ2UuY2xlYXIoKTtcXG4gICAgICAgICAgICAgICAgICAgIHdpbmRvdy5sb2NhdGlvbi5yZWxvYWQoKTtcXG4gICAgICAgICAgICAgICAgICB9fVxcbiAgICAgICAgICAgICAgICAgIGNsYXNzTmFtZT1cXFwidy1mdWxsIGJnLXJlZC02MDAvMTAgYm9yZGVyIGJvcmRlci1yZWQtNjAwLzIwIHB5LTMgcm91bmRlZC14bCBmb250LWJsYWNrIHVwcGVyY2FzZSB0ZXh0LVsxMHB4XSB0ZXh0LXJlZC01MDAgaG92ZXI6YmctcmVkLTYwMC8yMCB0cmFuc2l0aW9uLWFsbFxcXCJcXG4gICAgICAgICAgICAgICAgPlxcbiAgICAgICAgICAgICAgICAgIDxTaGllbGRBbGVydCBzaXplPXsxNH0gY2xhc3NOYW1lPVxcXCJpbmxpbmUgbXItMlxcXCIgLz5cXG4gICAgICAgICAgICAgICAgICDYrdmEINmF2LTZg9mE2Kkg2KfZhNi02KfYtNipINin2YTYs9mI2K/Yp9ihICjYpdi52KfYr9ipINi22KjYtylcXG4gICAgICAgICAgICAgICAgPC9idXR0b24+XFxuICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgPC9kaXY+XFxuICAgICAgKX1cXG5cXG4gICAgICB7dGFiID09PSAnY29kZScgJiYgKFxcbiAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInNwYWNlLXktNlxcXCI+XFxuICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGp1c3RpZnktYmV0d2VlbiBpdGVtcy1jZW50ZXJcXFwiPlxcbiAgICAgICAgICAgIDxoMiBjbGFzc05hbWU9XFxcInRleHQteGwgZm9udC1ibGFjayB1cHBlcmNhc2UgdGV4dC13aGl0ZSBib3JkZXItci00IGJvcmRlci1yZWQtNjAwIHByLTRcXFwiPtiu2KfZhtipINin2YTZg9mI2K8gKNin2YTZhdi12KfYr9ixKTwvaDI+XFxuICAgICAgICAgICAgPGJ1dHRvbiBvbkNsaWNrPXtmZXRjaENvZGV9IGNsYXNzTmFtZT1cXFwicC0yIGJnLXdoaXRlLzUgcm91bmRlZC1sZyB0ZXh0LWdyYXktNDAwIGhvdmVyOnRleHQtd2hpdGUgdHJhbnNpdGlvbi1hbGxcXFwiPjxSZXBseSBzaXplPXsxNn0gY2xhc3NOYW1lPVxcXCJyb3RhdGUtMTgwXFxcIi8+PC9idXR0b24+XFxuICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICBcXG4gICAgICAgICAge2xvYWRpbmdDb2RlID8gKFxcbiAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJwLTIwIHRleHQtY2VudGVyIGFuaW1hdGUtcHVsc2UgZm9udC1ibGFjayB0ZXh0LXhzIHVwcGVyY2FzZSBvcGFjaXR5LTMwXFxcIj7YrNin2LHZiiDYrNmE2Kgg2KfZhNmD2YjYry4uLjwvZGl2PlxcbiAgICAgICAgICApIDogKFxcbiAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJzcGFjZS15LThcXFwiPlxcbiAgICAgICAgICAgICAge09iamVjdC5lbnRyaWVzKHNvdXJjZUNvZGUpLm1hcCgoW25hbWUsIGNvZGVdKSA9PiAoXFxuICAgICAgICAgICAgICAgIDxkaXYga2V5PXtuYW1lfSBjbGFzc05hbWU9XFxcImdsYXNzLWVmZmVjdCByb3VuZGVkLTN4bCBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIG92ZXJmbG93LWhpZGRlblxcXCI+XFxuICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImJnLXdoaXRlLzUgcC00IGJvcmRlci1iIGJvcmRlci13aGl0ZS8xMCBmbGV4IGp1c3RpZnktYmV0d2VlbiBpdGVtcy1jZW50ZXJcXFwiPlxcbiAgICAgICAgICAgICAgICAgICAgPHNwYW4gY2xhc3NOYW1lPVxcXCJ0ZXh0LVsxMHB4XSBmb250LWJsYWNrIHVwcGVyY2FzZSB0ZXh0LXJlZC01MDBcXFwiPntuYW1lfTwvc3Bhbj5cXG4gICAgICAgICAgICAgICAgICAgIDxidXR0b24gXFxuICAgICAgICAgICAgICAgICAgICAgIG9uQ2xpY2s9eygpID0+IHtcXG4gICAgICAgICAgICAgICAgICAgICAgICBuYXZpZ2F0b3IuY2xpcGJvYXJkLndyaXRlVGV4dChjb2RlKTtcXG4gICAgICAgICAgICAgICAgICAgICAgICBhbGVydChcXFwi2KrZhSDZhtiz2K4g2KfZhNmD2YjYryFcXFwiKTtcXG4gICAgICAgICAgICAgICAgICAgICAgfX1cXG4gICAgICAgICAgICAgICAgICAgICAgY2xhc3NOYW1lPVxcXCJ0ZXh0LVs5cHhdIGZvbnQtYmxhY2sgdXBwZXJjYXNlIGJnLXJlZC02MDAvMTAgdGV4dC1yZWQtNTAwIHB4LTMgcHktMSByb3VuZGVkLWZ1bGwgaG92ZXI6YmctcmVkLTYwMC8yMCB0cmFuc2l0aW9uLWFsbFxcXCJcXG4gICAgICAgICAgICAgICAgICAgID5cXG4gICAgICAgICAgICAgICAgICAgICAg2YbYs9iuINin2YTZg9mI2K9cXG4gICAgICAgICAgICAgICAgICAgIDwvYnV0dG9uPlxcbiAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICAgIDxwcmUgY2xhc3NOYW1lPVxcXCJwLTYgdGV4dC1bMTBweF0gdGV4dC1ncmF5LTQwMCBvdmVyZmxvdy14LWF1dG8gZm9udC1tb25vIGxlYWRpbmctcmVsYXhlZCBtYXgtaC1bNDAwcHhdXFxcIj5cXG4gICAgICAgICAgICAgICAgICAgIHtjb2RlfVxcbiAgICAgICAgICAgICAgICAgIDwvcHJlPlxcbiAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICkpfVxcbiAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICApfVxcbiAgICAgICAgPC9kaXY+XFxuICAgICAgKX1cXG4gICAgICB7dGFiID09PSAnY29tbWVudHMnICYmIChcXG4gICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJncmlkIGdhcC00XFxcIj5cXG4gICAgICAgICAgPGgyIGNsYXNzTmFtZT1cXFwidGV4dC14bCBmb250LWJsYWNrIHVwcGVyY2FzZSB0ZXh0LXdoaXRlIG1iLTQgYm9yZGVyLXItNCBib3JkZXItcmVkLTYwMCBwci00XFxcIj57dC5jb21tZW50c1RhYn08L2gyPlxcbiAgICAgICAgICB7YWxsQ29tbWVudHMubGVuZ3RoID09PSAwID8gKFxcbiAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJwLTEwIHRleHQtY2VudGVyIG9wYWNpdHktMzAgZm9udC1ibGFjayB0ZXh0LXhzIHVwcGVyY2FzZVxcXCI+2YTYpyDYqtmI2KzYryDYqti52YTZitmC2KfYqiDYrdin2YTZitin2Ys8L2Rpdj5cXG4gICAgICAgICAgKSA6IGFsbENvbW1lbnRzLm1hcChjID0+IChcXG4gICAgICAgICAgICA8ZGl2IGtleT17Yy5pZH0gY2xhc3NOYW1lPVxcXCJiZy13aGl0ZS81IGJvcmRlciBib3JkZXItd2hpdGUvMTAgcC00IHJvdW5kZWQtMnhsIGZsZXgganVzdGlmeS1iZXR3ZWVuIGl0ZW1zLWNlbnRlciBnYXAtNFxcXCI+XFxuICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZmxleCBpdGVtcy1jZW50ZXIgZ2FwLTNcXFwiPlxcbiAgICAgICAgICAgICAgICA8aW1nIHNyYz17Yy51c2VyUGhvdG99IGNsYXNzTmFtZT1cXFwidy0xMCBoLTEwIHJvdW5kZWQtbGcgb2JqZWN0LWNvdmVyXFxcIiAvPlxcbiAgICAgICAgICAgICAgICA8ZGl2PlxcbiAgICAgICAgICAgICAgICAgIDxwIGNsYXNzTmFtZT1cXFwidGV4dC13aGl0ZSBmb250LWJvbGQgdGV4dC14c1xcXCI+e2MudXNlck5hbWV9OiA8c3BhbiBjbGFzc05hbWU9XFxcImZvbnQtbm9ybWFsIHRleHQtZ3JheS0zMDBcXFwiPntjLnRleHR9PC9zcGFuPjwvcD5cXG4gICAgICAgICAgICAgICAgICA8cCBjbGFzc05hbWU9XFxcInRleHQtWzhweF0gdGV4dC1yZWQtNTAwIHVwcGVyY2FzZVxcXCI+2YHZijoge2MubWVkaWFUaXRsZX08L3A+XFxuICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9eygpID0+IGRlbGV0ZURvYyhkb2MoZGIsICdjb21tZW50cycsIGMuaWQpKX0gY2xhc3NOYW1lPVxcXCJ0ZXh0LXJlZC01MDAgcC0yIGhvdmVyOmJnLXJlZC01MDAvMTAgcm91bmRlZC1sZyB0cmFuc2l0aW9uLWFsbFxcXCI+PFRyYXNoMiBzaXplPXsxNn0vPjwvYnV0dG9uPlxcbiAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICApKX1cXG4gICAgICAgIDwvZGl2PlxcbiAgICAgICl9XFxuXFxuICAgICAge3RhYiA9PT0gJ25vdGlmcycgJiYgKFxcbiAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImdyaWQgZ2FwLTRcXFwiPlxcbiAgICAgICAgICA8aDIgY2xhc3NOYW1lPVxcXCJ0ZXh0LXhsIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHRleHQtd2hpdGUgbWItNCBib3JkZXItci00IGJvcmRlci1yZWQtNjAwIHByLTRcXFwiPtil2K/Yp9ix2Kkg2KfZhNiq2YbYqNmK2YfYp9iqPC9oMj5cXG4gICAgICAgICAge25vdGlmaWNhdGlvbnMubWFwKG4gPT4gKFxcbiAgICAgICAgICAgIDxkaXYga2V5PXtuLmlkfSBjbGFzc05hbWU9XFxcImJnLXdoaXRlLzUgYm9yZGVyIGJvcmRlci13aGl0ZS8xMCBwLTQgcm91bmRlZC0yeGwgZmxleCBqdXN0aWZ5LWJldHdlZW4gaXRlbXMtY2VudGVyIGdhcC00XFxcIj5cXG4gICAgICAgICAgICAgIDxkaXY+XFxuICAgICAgICAgICAgICAgIDxwIGNsYXNzTmFtZT1cXFwidGV4dC13aGl0ZSBmb250LWJvbGQgdGV4dC1zbVxcXCI+e24udGl0bGV9PC9wPlxcbiAgICAgICAgICAgICAgICA8cCBjbGFzc05hbWU9XFxcInRleHQtZ3JheS00MDAgdGV4dC14c1xcXCI+e24ubWVzc2FnZX08L3A+XFxuICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgIDxidXR0b24gb25DbGljaz17KCkgPT4gZGVsZXRlRG9jKGRvYyhkYiwgJ25vdGlmaWNhdGlvbnMnLCBuLmlkKSl9IGNsYXNzTmFtZT1cXFwidGV4dC1yZWQtNTAwIHAtMiBob3ZlcjpiZy1yZWQtNTAwLzEwIHJvdW5kZWQtbGcgdHJhbnNpdGlvbi1hbGxcXFwiPjxUcmFzaDIgc2l6ZT17MTZ9Lz48L2J1dHRvbj5cXG4gICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgKSl9XFxuICAgICAgICA8L2Rpdj5cXG4gICAgICApfVxcbiAgICA8L2Rpdj5cXG4gICk7XFxufTtcXG5cXG5jb25zdCBTZWFyY2hWaWV3ID0gKCkgPT4ge1xcbiAgY29uc3QgeyB0LCB2aWRlb3MsIGJvb2tzLCBzZWFzb25zLCBwb3N0cywgcGxhbnMsIHNlYXJjaFF1ZXJ5LCBzZXRTZWFyY2hRdWVyeSwgc2V0U2VsZWN0ZWRNZWRpYSwgc2V0Vmlldywgc2V0U2VsZWN0ZWRTZWFzb24gfSA9IHVzZUNvbnRleHQoQXBwQ29udGV4dCk7XFxuXFxuICBjb25zdCBmaWx0ZXJlZFZpZGVvcyA9IHZpZGVvcy5maWx0ZXIodiA9PiB2LnRpdGxlLnRvTG93ZXJDYXNlKCkuaW5jbHVkZXMoc2VhcmNoUXVlcnkudG9Mb3dlckNhc2UoKSkgfHwgdi5kZXNjcmlwdGlvbi50b0xvd2VyQ2FzZSgpLmluY2x1ZGVzKHNlYXJjaFF1ZXJ5LnRvTG93ZXJDYXNlKCkpKTtcXG4gIGNvbnN0IGZpbHRlcmVkQm9va3MgPSBib29rcy5maWx0ZXIoYiA9PiBiLnRpdGxlLnRvTG93ZXJDYXNlKCkuaW5jbHVkZXMoc2VhcmNoUXVlcnkudG9Mb3dlckNhc2UoKSkgfHwgYi5kZXNjcmlwdGlvbi50b0xvd2VyQ2FzZSgpLmluY2x1ZGVzKHNlYXJjaFF1ZXJ5LnRvTG93ZXJDYXNlKCkpKTtcXG4gIGNvbnN0IGZpbHRlcmVkU2Vhc29ucyA9IHNlYXNvbnMuZmlsdGVyKHMgPT4gcy50aXRsZS50b0xvd2VyQ2FzZSgpLmluY2x1ZGVzKHNlYXJjaFF1ZXJ5LnRvTG93ZXJDYXNlKCkpIHx8IHMuZGVzY3JpcHRpb24udG9Mb3dlckNhc2UoKS5pbmNsdWRlcyhzZWFyY2hRdWVyeS50b0xvd2VyQ2FzZSgpKSk7XFxuICBjb25zdCBmaWx0ZXJlZFBvc3RzID0gcG9zdHMuZmlsdGVyKHAgPT4gcC50aXRsZS50b0xvd2VyQ2FzZSgpLmluY2x1ZGVzKHNlYXJjaFF1ZXJ5LnRvTG93ZXJDYXNlKCkpIHx8IHAuY29udGVudC50b0xvd2VyQ2FzZSgpLmluY2x1ZGVzKHNlYXJjaFF1ZXJ5LnRvTG93ZXJDYXNlKCkpKTtcXG4gIGNvbnN0IGZpbHRlcmVkUGxhbnMgPSBwbGFucy5maWx0ZXIocCA9PiBwLm5hbWUudG9Mb3dlckNhc2UoKS5pbmNsdWRlcyhzZWFyY2hRdWVyeS50b0xvd2VyQ2FzZSgpKSk7XFxuXFxuICBjb25zdCBoYXNSZXN1bHRzID0gZmlsdGVyZWRWaWRlb3MubGVuZ3RoID4gMCB8fCBmaWx0ZXJlZEJvb2tzLmxlbmd0aCA+IDAgfHwgZmlsdGVyZWRTZWFzb25zLmxlbmd0aCA+IDAgfHwgZmlsdGVyZWRQb3N0cy5sZW5ndGggPiAwIHx8IGZpbHRlcmVkUGxhbnMubGVuZ3RoID4gMDtcXG5cXG4gIHJldHVybiAoXFxuICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJtYXgtdy03eGwgbXgtYXV0byBzcGFjZS15LTEyIHBiLTMyIHB0LTQgcHgtMiBhbmltYXRlLWZhZGUtaW5cXFwiPlxcbiAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJnbGFzcy1lZmZlY3QgcC02IHNtOnAtMTAgcm91bmRlZC1bMi41cmVtXSBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIHNwYWNlLXktNlxcXCI+XFxuICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwicmVsYXRpdmVcXFwiPlxcbiAgICAgICAgICA8U2VhcmNoIGNsYXNzTmFtZT1cXFwiYWJzb2x1dGUgbGVmdC00IHRvcC0xLzIgLXRyYW5zbGF0ZS15LTEvMiB0ZXh0LWdyYXktNTAwXFxcIiBzaXplPXsyMH0gLz5cXG4gICAgICAgICAgPGlucHV0IFxcbiAgICAgICAgICAgIGF1dG9Gb2N1c1xcbiAgICAgICAgICAgIHBsYWNlaG9sZGVyPXt0LnNlYXJjaFBsYWNlaG9sZGVyfSBcXG4gICAgICAgICAgICB2YWx1ZT17c2VhcmNoUXVlcnl9IFxcbiAgICAgICAgICAgIG9uQ2hhbmdlPXtlID0+IHNldFNlYXJjaFF1ZXJ5KGUudGFyZ2V0LnZhbHVlKX0gXFxuICAgICAgICAgICAgY2xhc3NOYW1lPVxcXCJ3LWZ1bGwgYmctd2hpdGUvNSBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIHAtNCBwbC0xMiByb3VuZGVkLTJ4bCB0ZXh0LXdoaXRlIHRleHQtc20gb3V0bGluZS1ub25lIGZvY3VzOmJvcmRlci1yZWQtNjAwIHRyYW5zaXRpb24tYWxsXFxcIlxcbiAgICAgICAgICAvPlxcbiAgICAgICAgPC9kaXY+XFxuICAgICAgPC9kaXY+XFxuXFxuICAgICAge3NlYXJjaFF1ZXJ5ICYmIChcXG4gICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJzcGFjZS15LTE2XFxcIj5cXG4gICAgICAgICAgeyFoYXNSZXN1bHRzICYmIChcXG4gICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwidGV4dC1jZW50ZXIgcHktMjAgc3BhY2UteS00XFxcIj5cXG4gICAgICAgICAgICAgIDxTZWFyY2ggc2l6ZT17NjB9IGNsYXNzTmFtZT1cXFwidGV4dC1ncmF5LTcwMCBteC1hdXRvXFxcIiAvPlxcbiAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJ0ZXh0LWdyYXktNTAwIGZvbnQtYmxhY2tcXFwiPnt0Lm5vUmVzdWx0c308L3A+XFxuICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICl9XFxuXFxuICAgICAgICAgIHtmaWx0ZXJlZFNlYXNvbnMubGVuZ3RoID4gMCAmJiAoXFxuICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInNwYWNlLXktNlxcXCI+XFxuICAgICAgICAgICAgICA8aDMgY2xhc3NOYW1lPVxcXCJ0ZXh0LXhsIGZvbnQtYmxhY2sgdXBwZXJjYXNlIGJvcmRlci1yLTQgYm9yZGVyLXJlZC02MDAgcHItNCB0ZXh0LXdoaXRlXFxcIj57dC5zZWFzb25zfTwvaDM+XFxuICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZ3JpZCBncmlkLWNvbHMtMiBzbTpncmlkLWNvbHMtMyBtZDpncmlkLWNvbHMtNCBsZzpncmlkLWNvbHMtNSBnYXAtNFxcXCI+XFxuICAgICAgICAgICAgICAgIHtmaWx0ZXJlZFNlYXNvbnMubWFwKHMgPT4gKFxcbiAgICAgICAgICAgICAgICAgIDxkaXYga2V5PXtzLmlkfSBvbkNsaWNrPXsoKSA9PiB7IHNldFNlbGVjdGVkU2Vhc29uKHMpOyBzZXRWaWV3KCdzZWFzb24tdmlldycpOyB9fSBjbGFzc05hbWU9XFxcImdyb3VwIGN1cnNvci1wb2ludGVyIHNwYWNlLXktM1xcXCI+XFxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiYXNwZWN0LVszLzRdIHJvdW5kZWQtWzJyZW1dIG92ZXJmbG93LWhpZGRlbiBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIHJlbGF0aXZlIHNoYWRvdy0yeGwgdHJhbnNpdGlvbi1hbGwgZHVyYXRpb24tNTAwIGdyb3VwLWhvdmVyOnNjYWxlLVsxLjAyXSBncm91cC1ob3Zlcjpib3JkZXItcmVkLTYwMC81MFxcXCI+XFxuICAgICAgICAgICAgICAgICAgICAgIDxpbWcgc3JjPXtzLnRodW1ibmFpbFVybH0gY2xhc3NOYW1lPVxcXCJ3LWZ1bGwgaC1mdWxsIG9iamVjdC1jb3ZlciB0cmFuc2l0aW9uLXRyYW5zZm9ybSBkdXJhdGlvbi03MDAgZ3JvdXAtaG92ZXI6c2NhbGUtMTEwXFxcIiByZWZlcnJlclBvbGljeT1cXFwibm8tcmVmZXJyZXJcXFwiIGxvYWRpbmc9XFxcImxhenlcXFwiIC8+XFxuICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJhYnNvbHV0ZSBpbnNldC0wIGJnLWdyYWRpZW50LXRvLXQgZnJvbS1ibGFjayB2aWEtYmxhY2svMjAgdG8tdHJhbnNwYXJlbnQgb3BhY2l0eS04MCBncm91cC1ob3ZlcjpvcGFjaXR5LTEwMCB0cmFuc2l0aW9uLW9wYWNpdHlcXFwiPjwvZGl2PlxcbiAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiYWJzb2x1dGUgYm90dG9tLTQgcmlnaHQtNCBsZWZ0LTRcXFwiPlxcbiAgICAgICAgICAgICAgICAgICAgICAgIDxwIGNsYXNzTmFtZT1cXFwidGV4dC13aGl0ZSBmb250LWJsYWNrIHRleHQteHMgc206dGV4dC1zbSBsaW5lLWNsYW1wLTIgbGVhZGluZy10aWdodFxcXCI+e3MudGl0bGV9PC9wPlxcbiAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGl0ZW1zLWNlbnRlciBnYXAtMiBtdC0yXFxcIj5cXG4gICAgICAgICAgICAgICAgICAgICAgICAgICA8c3BhbiBjbGFzc05hbWU9XFxcInRleHQtWzhweF0gZm9udC1ibGFjayB1cHBlcmNhc2UgcHgtMiBweS0wLjUgcm91bmRlZC1mdWxsIGJnLXJlZC02MDAgdGV4dC13aGl0ZVxcXCI+e3MudmlkZW9JZHMubGVuZ3RofSB7dC52aWRlb3N9PC9zcGFuPlxcbiAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICApKX1cXG4gICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICApfVxcblxcbiAgICAgICAgICB7ZmlsdGVyZWRWaWRlb3MubGVuZ3RoID4gMCAmJiAoXFxuICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInNwYWNlLXktNlxcXCI+XFxuICAgICAgICAgICAgICA8aDMgY2xhc3NOYW1lPVxcXCJ0ZXh0LXhsIGZvbnQtYmxhY2sgdXBwZXJjYXNlIGJvcmRlci1yLTQgYm9yZGVyLXJlZC02MDAgcHItNCB0ZXh0LXdoaXRlXFxcIj57dC5mcmVlVmlkZW9zfTwvaDM+XFxuICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZ3JpZCBncmlkLWNvbHMtMiBzbTpncmlkLWNvbHMtMyBtZDpncmlkLWNvbHMtNCBsZzpncmlkLWNvbHMtNSBnYXAtNFxcXCI+XFxuICAgICAgICAgICAgICAgIHtmaWx0ZXJlZFZpZGVvcy5tYXAodiA9PiAoXFxuICAgICAgICAgICAgICAgICAgPGRpdiBrZXk9e3YuaWR9IG9uQ2xpY2s9eygpID0+IHsgc2V0U2VsZWN0ZWRNZWRpYSh2KTsgc2V0VmlldygnaG9tZScpOyB3aW5kb3cuc2Nyb2xsVG8oe3RvcDowLCBiZWhhdmlvcjonc21vb3RoJ30pOyB9fSBjbGFzc05hbWU9XFxcImdyb3VwIGN1cnNvci1wb2ludGVyIHNwYWNlLXktM1xcXCI+XFxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiYXNwZWN0LXZpZGVvIHJvdW5kZWQtMnhsIG92ZXJmbG93LWhpZGRlbiBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIHJlbGF0aXZlIHNoYWRvdy0yeGwgdHJhbnNpdGlvbi1hbGwgZHVyYXRpb24tNTAwIGdyb3VwLWhvdmVyOnNjYWxlLVsxLjAyXSBncm91cC1ob3Zlcjpib3JkZXItcmVkLTYwMC81MFxcXCI+XFxuICAgICAgICAgICAgICAgICAgICAgIDxpbWcgc3JjPXt2LnRodW1ibmFpbFVybH0gY2xhc3NOYW1lPVxcXCJ3LWZ1bGwgaC1mdWxsIG9iamVjdC1jb3ZlciB0cmFuc2l0aW9uLXRyYW5zZm9ybSBkdXJhdGlvbi03MDAgZ3JvdXAtaG92ZXI6c2NhbGUtMTEwXFxcIiByZWZlcnJlclBvbGljeT1cXFwibm8tcmVmZXJyZXJcXFwiIGxvYWRpbmc9XFxcImxhenlcXFwiIC8+XFxuICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJhYnNvbHV0ZSBpbnNldC0wIGJnLWdyYWRpZW50LXRvLXQgZnJvbS1ibGFjayB2aWEtYmxhY2svMjAgdG8tdHJhbnNwYXJlbnQgb3BhY2l0eS02MFxcXCI+PC9kaXY+XFxuICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJhYnNvbHV0ZSBib3R0b20tMyByaWdodC0zIGxlZnQtM1xcXCI+XFxuICAgICAgICAgICAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJ0ZXh0LXdoaXRlIGZvbnQtYmxhY2sgdGV4dC1bMTBweF0gc206dGV4dC14cyBsaW5lLWNsYW1wLTFcXFwiPnt2LnRpdGxlfTwvcD5cXG4gICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgKSl9XFxuICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgKX1cXG5cXG4gICAgICAgICAge2ZpbHRlcmVkQm9va3MubGVuZ3RoID4gMCAmJiAoXFxuICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInNwYWNlLXktNlxcXCI+XFxuICAgICAgICAgICAgICA8aDMgY2xhc3NOYW1lPVxcXCJ0ZXh0LXhsIGZvbnQtYmxhY2sgdXBwZXJjYXNlIGJvcmRlci1yLTQgYm9yZGVyLXJlZC02MDAgcHItNCB0ZXh0LXdoaXRlXFxcIj57dC5ub3ZlbHN9PC9oMz5cXG4gICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJncmlkIGdyaWQtY29scy0yIHNtOmdyaWQtY29scy0zIG1kOmdyaWQtY29scy00IGxnOmdyaWQtY29scy01IGdhcC00XFxcIj5cXG4gICAgICAgICAgICAgICAge2ZpbHRlcmVkQm9va3MubWFwKGIgPT4gKFxcbiAgICAgICAgICAgICAgICAgIDxkaXYga2V5PXtiLmlkfSBvbkNsaWNrPXsoKSA9PiB7IHNldFNlbGVjdGVkTWVkaWEoYik7IHNldFZpZXcoJ25vdmVscycpOyB3aW5kb3cuc2Nyb2xsVG8oe3RvcDowLCBiZWhhdmlvcjonc21vb3RoJ30pOyB9fSBjbGFzc05hbWU9XFxcImdyb3VwIGN1cnNvci1wb2ludGVyIHNwYWNlLXktM1xcXCI+XFxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiYXNwZWN0LVszLzRdIHJvdW5kZWQtMnhsIG92ZXJmbG93LWhpZGRlbiBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIHJlbGF0aXZlIHNoYWRvdy0yeGwgdHJhbnNpdGlvbi1hbGwgZHVyYXRpb24tNTAwIGdyb3VwLWhvdmVyOnNjYWxlLVsxLjAyXSBncm91cC1ob3Zlcjpib3JkZXItcmVkLTYwMC81MFxcXCI+XFxuICAgICAgICAgICAgICAgICAgICAgIDxpbWcgc3JjPXtiLnRodW1ibmFpbFVybH0gY2xhc3NOYW1lPVxcXCJ3LWZ1bGwgaC1mdWxsIG9iamVjdC1jb3ZlciB0cmFuc2l0aW9uLXRyYW5zZm9ybSBkdXJhdGlvbi03MDAgZ3JvdXAtaG92ZXI6c2NhbGUtMTEwXFxcIiByZWZlcnJlclBvbGljeT1cXFwibm8tcmVmZXJyZXJcXFwiIGxvYWRpbmc9XFxcImxhenlcXFwiIC8+XFxuICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJhYnNvbHV0ZSBpbnNldC0wIGJnLWdyYWRpZW50LXRvLXQgZnJvbS1ibGFjayB2aWEtYmxhY2svMjAgdG8tdHJhbnNwYXJlbnQgb3BhY2l0eS04MFxcXCI+PC9kaXY+XFxuICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJhYnNvbHV0ZSBib3R0b20tMyByaWdodC0zIGxlZnQtM1xcXCI+XFxuICAgICAgICAgICAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJ0ZXh0LXdoaXRlIGZvbnQtYmxhY2sgdGV4dC1bMTBweF0gc206dGV4dC14cyBsaW5lLWNsYW1wLTIgbGVhZGluZy10aWdodFxcXCI+e2IudGl0bGV9PC9wPlxcbiAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICApKX1cXG4gICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICApfVxcbiAgICAgICAgPC9kaXY+XFxuICAgICAgKX1cXG4gICAgPC9kaXY+XFxuICApO1xcbn07XFxuXFxuY29uc3QgU2Vhc29uVmlldyA9ICgpID0+IHtcXG4gIGNvbnN0IHsgdCwgc2VsZWN0ZWRTZWFzb24sIHZpZGVvcywgc2V0U2VsZWN0ZWRNZWRpYSwgc2V0VmlldyB9ID0gdXNlQ29udGV4dChBcHBDb250ZXh0KTtcXG4gIGlmICghc2VsZWN0ZWRTZWFzb24pIHJldHVybiBudWxsO1xcblxcbiAgY29uc3Qgc2Vhc29uVmlkZW9zID0gdmlkZW9zLmZpbHRlcih2ID0+IHNlbGVjdGVkU2Vhc29uLnZpZGVvSWRzLmluY2x1ZGVzKHYuaWQpKTtcXG5cXG4gIHJldHVybiAoXFxuICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJtYXgtdy03eGwgbXgtYXV0byBzcGFjZS15LTEyIHBiLTMyIHB0LTQgcHgtMiBhbmltYXRlLWZhZGUtaW5cXFwiPlxcbiAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwicmVsYXRpdmUgaC1bNDB2aF0gc206aC1bNjB2aF0gcm91bmRlZC1bM3JlbV0gc206cm91bmRlZC1bNXJlbV0gb3ZlcmZsb3ctaGlkZGVuIGJvcmRlci0yIGJvcmRlci13aGl0ZS8xMCBzaGFkb3ctMnhsXFxcIj5cXG4gICAgICAgICAgPGltZyBzcmM9e3NlbGVjdGVkU2Vhc29uLnRodW1ibmFpbFVybH0gY2xhc3NOYW1lPVxcXCJ3LWZ1bGwgaC1mdWxsIG9iamVjdC1jb3ZlclxcXCIgcmVmZXJyZXJQb2xpY3k9XFxcIm5vLXJlZmVycmVyXFxcIiBsb2FkaW5nPVxcXCJsYXp5XFxcIiAvPlxcbiAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiYWJzb2x1dGUgaW5zZXQtMCBiZy1ncmFkaWVudC10by10IGZyb20tYmxhY2sgdmlhLWJsYWNrLzQwIHRvLXRyYW5zcGFyZW50XFxcIj48L2Rpdj5cXG4gICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImFic29sdXRlIGJvdHRvbS0xMCByaWdodC0xMCBsZWZ0LTEwIHNwYWNlLXktNFxcXCI+XFxuICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGl0ZW1zLWNlbnRlciBnYXAtM1xcXCI+XFxuICAgICAgICAgICAgICAgIDxzcGFuIGNsYXNzTmFtZT1cXFwiYmctcmVkLTYwMCB0ZXh0LXdoaXRlIHB4LTQgcHktMSByb3VuZGVkLWZ1bGwgdGV4dC1bMTBweF0gZm9udC1ibGFjayB1cHBlcmNhc2Ugc2hhZG93LWxnIHNoYWRvdy1yZWQtNjAwLzIwXFxcIj57c2VsZWN0ZWRTZWFzb24uY2F0ZWdvcnkgPT09ICdzdXBlcicgPyB0LmVsaXRlIDogdC5mcmVlfTwvc3Bhbj5cXG4gICAgICAgICAgICAgICAgPHNwYW4gY2xhc3NOYW1lPVxcXCJiZy13aGl0ZS8xMCBiYWNrZHJvcC1ibHVyLW1kIHRleHQtd2hpdGUgcHgtNCBweS0xIHJvdW5kZWQtZnVsbCB0ZXh0LVsxMHB4XSBmb250LWJsYWNrIHVwcGVyY2FzZSBib3JkZXIgYm9yZGVyLXdoaXRlLzEwXFxcIj57c2Vhc29uVmlkZW9zLmxlbmd0aH0ge3QudmlkZW9zfTwvc3Bhbj5cXG4gICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgIDxoMSBjbGFzc05hbWU9XFxcInRleHQtNHhsIHNtOnRleHQtN3hsIGZvbnQtYmxhY2sgdGV4dC13aGl0ZSBsZWFkaW5nLXRpZ2h0XFxcIj57c2VsZWN0ZWRTZWFzb24udGl0bGV9PC9oMT5cXG4gICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJ0ZXh0LWdyYXktMzAwIHRleHQtc20gc206dGV4dC1sZyBtYXgtdy0zeGwgbGluZS1jbGFtcC0zIGxlYWRpbmctcmVsYXhlZFxcXCI+e3NlbGVjdGVkU2Vhc29uLmRlc2NyaXB0aW9ufTwvcD5cXG4gICAgICAgICAgPC9kaXY+XFxuICAgICAgIDwvZGl2PlxcblxcbiAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwic3BhY2UteS0xMFxcXCI+XFxuICAgICAgICAgIDxoMyBjbGFzc05hbWU9XFxcInRleHQtMnhsIGZvbnQtYmxhY2sgdXBwZXJjYXNlIGJvcmRlci1yLTQgYm9yZGVyLXJlZC02MDAgcHItNCB0ZXh0LXdoaXRlXFxcIj57dC52aWRlb3N9PC9oMz5cXG4gICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImdyaWQgZ3JpZC1jb2xzLTIgc206Z3JpZC1jb2xzLTMgbWQ6Z3JpZC1jb2xzLTQgbGc6Z3JpZC1jb2xzLTUgZ2FwLTZcXFwiPlxcbiAgICAgICAgICAgICB7c2Vhc29uVmlkZW9zLm1hcCgodiwgaWR4KSA9PiAoXFxuICAgICAgICAgICAgICAgPGRpdiBrZXk9e3YuaWR9IG9uQ2xpY2s9eygpID0+IHsgc2V0U2VsZWN0ZWRNZWRpYSh2KTsgc2V0VmlldygnaG9tZScpOyB3aW5kb3cuc2Nyb2xsVG8oe3RvcDowLCBiZWhhdmlvcjonc21vb3RoJ30pOyB9fSBjbGFzc05hbWU9XFxcImdyb3VwIGN1cnNvci1wb2ludGVyIHNwYWNlLXktNFxcXCI+XFxuICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImFzcGVjdC12aWRlbyByb3VuZGVkLTN4bCBvdmVyZmxvdy1oaWRkZW4gYm9yZGVyIGJvcmRlci13aGl0ZS8xMCByZWxhdGl2ZSBzaGFkb3ctMnhsIHRyYW5zaXRpb24tYWxsIGR1cmF0aW9uLTUwMCBncm91cC1ob3ZlcjpzY2FsZS1bMS4wNV0gZ3JvdXAtaG92ZXI6Ym9yZGVyLXJlZC02MDAvNTBcXFwiPlxcbiAgICAgICAgICAgICAgICAgICAgPGltZyBzcmM9e3YudGh1bWJuYWlsVXJsfSBjbGFzc05hbWU9XFxcInctZnVsbCBoLWZ1bGwgb2JqZWN0LWNvdmVyIHRyYW5zaXRpb24tdHJhbnNmb3JtIGR1cmF0aW9uLTcwMCBncm91cC1ob3ZlcjpzY2FsZS0xMTBcXFwiIHJlZmVycmVyUG9saWN5PVxcXCJuby1yZWZlcnJlclxcXCIgbG9hZGluZz1cXFwibGF6eVxcXCIgLz5cXG4gICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJhYnNvbHV0ZSBpbnNldC0wIGJnLWdyYWRpZW50LXRvLXQgZnJvbS1ibGFjayB2aWEtYmxhY2svMjAgdG8tdHJhbnNwYXJlbnQgb3BhY2l0eS02MFxcXCI+PC9kaXY+XFxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiYWJzb2x1dGUgdG9wLTMgcmlnaHQtMyB3LTggaC04IGJnLXJlZC02MDAgcm91bmRlZC1mdWxsIGZsZXggaXRlbXMtY2VudGVyIGp1c3RpZnktY2VudGVyIHRleHQtd2hpdGUgZm9udC1ibGFjayB0ZXh0LXhzIHNoYWRvdy1sZ1xcXCI+e2lkeCArIDF9PC9kaXY+XFxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiYWJzb2x1dGUgaW5zZXQtMCBmbGV4IGl0ZW1zLWNlbnRlciBqdXN0aWZ5LWNlbnRlciBvcGFjaXR5LTAgZ3JvdXAtaG92ZXI6b3BhY2l0eS0xMDAgdHJhbnNpdGlvbi1vcGFjaXR5XFxcIj5cXG4gICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJ3LTEyIGgtMTIgYmctcmVkLTYwMCByb3VuZGVkLWZ1bGwgZmxleCBpdGVtcy1jZW50ZXIganVzdGlmeS1jZW50ZXIgdGV4dC13aGl0ZSBzaGFkb3ctMnhsIHNjYWxlLTc1IGdyb3VwLWhvdmVyOnNjYWxlLTEwMCB0cmFuc2l0aW9uLXRyYW5zZm9ybVxcXCI+XFxuICAgICAgICAgICAgICAgICAgICAgICAgICA8UGxheSBzaXplPXsyNH0gZmlsbD1cXFwiY3VycmVudENvbG9yXFxcIiAvPlxcbiAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgICA8cCBjbGFzc05hbWU9XFxcInRleHQtd2hpdGUgZm9udC1ibGFjayB0ZXh0LXhzIHNtOnRleHQtc20gbGluZS1jbGFtcC0yIHB4LTIgZ3JvdXAtaG92ZXI6dGV4dC1yZWQtNTAwIHRyYW5zaXRpb24tY29sb3JzXFxcIj57di50aXRsZX08L3A+XFxuICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICkpfVxcbiAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgPC9kaXY+XFxuICAgIDwvZGl2PlxcbiAgKTtcXG59O1xcblxcbmNvbnN0IE1lZGlhUm93ID0gKHsgbGlzdCwgdGl0bGUsIHNldFNlbGVjdGVkTWVkaWEsIHQsIHR5cGUgPSAndmlkZW8nIH06IHsgbGlzdDogYW55W10sIHRpdGxlOiBzdHJpbmcsIHNldFNlbGVjdGVkTWVkaWE6IGFueSwgdDogYW55LCB0eXBlPzogJ3ZpZGVvJyB8ICdib29rJyB8ICdzZWFzb24nIH0pID0+IHtcXG4gIGNvbnN0IHsgc2V0Vmlldywgc2V0U2VsZWN0ZWRTZWFzb24gfSA9IHVzZUNvbnRleHQoQXBwQ29udGV4dCk7XFxuICBpZiAobGlzdC5sZW5ndGggPT09IDApIHJldHVybiBudWxsO1xcbiAgcmV0dXJuIChcXG4gICAgPGRpdiBjbGFzc05hbWU9XFxcInNwYWNlLXktNCBzbTpzcGFjZS15LTYgYW5pbWF0ZS1mYWRlLWluIHB4LTFcXFwiPlxcbiAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGl0ZW1zLWNlbnRlciBnYXAtMiBzbTpnYXAtM1xcXCI+XFxuICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwidy0xIGgtNiBzbTpoLTggYmctcmVkLTYwMCByb3VuZGVkLWZ1bGwgc2hhZG93LVswXzBfMTBweF9yZ2JhKDIzOSw2OCw2OCwwLjUpXVxcXCI+PC9kaXY+XFxuICAgICAgICA8aDIgY2xhc3NOYW1lPVxcXCJ0ZXh0LXNtIHNtOnRleHQtMnhsIGZvbnQtYmxhY2sgdGV4dC13aGl0ZSB1cHBlcmNhc2UgdHJhY2tpbmctdGlnaHRcXFwiPnt0aXRsZX08L2gyPlxcbiAgICAgIDwvZGl2PlxcbiAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJncmlkIGdyaWQtY29scy0zIGdhcC0yIHNtOmdhcC00XFxcIj5cXG4gICAgICAgIHtsaXN0Lm1hcCgoaXRlbSkgPT4gKFxcbiAgICAgICAgICA8ZGl2IGtleT17aXRlbS5pZH0gb25DbGljaz17KCkgPT4ge1xcbiAgICAgICAgICAgIGlmICh0eXBlID09PSAnc2Vhc29uJykge1xcbiAgICAgICAgICAgICAgc2V0U2VsZWN0ZWRTZWFzb24oaXRlbSk7XFxuICAgICAgICAgICAgICBzZXRWaWV3KCdzZWFzb24tdmlldycpO1xcbiAgICAgICAgICAgIH0gZWxzZSB7XFxuICAgICAgICAgICAgICBzZXRTZWxlY3RlZE1lZGlhKGl0ZW0pO1xcbiAgICAgICAgICAgIH1cXG4gICAgICAgICAgfX0gY2xhc3NOYW1lPVxcXCJiZy1ibGFjay80MCBiYWNrZHJvcC1ibHVyLTN4bCByb3VuZGVkLWxnIHNtOnJvdW5kZWQtMnhsIGJvcmRlciBib3JkZXItd2hpdGUvNSBvdmVyZmxvdy1oaWRkZW4gZ3JvdXAgY3Vyc29yLXBvaW50ZXIgaG92ZXI6Ym9yZGVyLXJlZC02MDAvMzAgdHJhbnNpdGlvbi1hbGwgc2hhZG93LXhsIGFjdGl2ZTpzY2FsZS05NVxcXCI+XFxuICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9e2ByZWxhdGl2ZSBvdmVyZmxvdy1oaWRkZW4gJHt0eXBlID09PSAndmlkZW8nID8gJ2FzcGVjdC12aWRlbycgOiAnYXNwZWN0LVszLzRdJ31gfT5cXG4gICAgICAgICAgICAgICA8aW1nIHNyYz17aXRlbS50aHVtYm5haWxVcmwgfHwgTE9HT19VUkx9IGNsYXNzTmFtZT1cXFwidy1mdWxsIGgtZnVsbCBvYmplY3QtY292ZXIgZ3JvdXAtaG92ZXI6c2NhbGUtMTEwIHRyYW5zaXRpb24tdHJhbnNmb3JtIGR1cmF0aW9uLTcwMFxcXCIgbG9hZGluZz1cXFwibGF6eVxcXCIgLz5cXG4gICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiYWJzb2x1dGUgaW5zZXQtMCBiZy1ncmFkaWVudC10by10IGZyb20tYmxhY2svODAgdG8tdHJhbnNwYXJlbnQgZmxleCBpdGVtcy1lbmQgcC0xIHNtOnAtM1xcXCI+XFxuICAgICAgICAgICAgICAgICAgPFBsYXkgY2xhc3NOYW1lPVxcXCJ0ZXh0LXdoaXRlIGdyb3VwLWhvdmVyOnRleHQtcmVkLTUwMCB0cmFuc2l0aW9uLWNvbG9ycyB3LTMgaC0zIHNtOnctNiBzbTpoLTZcXFwiIC8+XFxuICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAge3R5cGUgPT09ICdzZWFzb24nICYmIChcXG4gICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJhYnNvbHV0ZSB0b3AtMiByaWdodC0yIGJnLXJlZC02MDAgdGV4dC13aGl0ZSBweC0yIHB5LTAuNSByb3VuZGVkLWZ1bGwgdGV4dC1bNnB4XSBzbTp0ZXh0LVs4cHhdIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHNoYWRvdy1sZ1xcXCI+XFxuICAgICAgICAgICAgICAgICAgIHtpdGVtLnZpZGVvSWRzLmxlbmd0aH0ge3QudmlkZW9zfVxcbiAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAgKX1cXG4gICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwicC0xLjUgc206cC0zXFxcIj5cXG4gICAgICAgICAgICAgICA8aDMgY2xhc3NOYW1lPVxcXCJmb250LWJsYWNrIHRleHQtd2hpdGUgdGV4dC1bN3B4XSBzbTp0ZXh0LXhzIGxpbmUtY2xhbXAtMSBncm91cC1ob3Zlcjp0ZXh0LXJlZC01MDAgdHJhbnNpdGlvbi1jb2xvcnNcXFwiPntpdGVtLnRpdGxlfTwvaDM+XFxuICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgKSl9XFxuICAgICAgPC9kaXY+XFxuICAgIDwvZGl2PlxcbiAgKTtcXG59O1xcblxcbmNvbnN0IEZvcnVtVmlldyA9ICgpID0+IHtcXG4gIGNvbnN0IHsgdXNlciwgdCwgaXNBZG1pbiB9ID0gdXNlQ29udGV4dChBcHBDb250ZXh0KTtcXG4gIGNvbnN0IFttZXNzYWdlcywgc2V0TWVzc2FnZXNdID0gdXNlU3RhdGU8Rm9ydW1NZXNzYWdlW10+KFtdKTtcXG4gIGNvbnN0IFt0ZXh0LCBzZXRUZXh0XSA9IHVzZVN0YXRlKFxcXCJcXFwiKTtcXG4gIGNvbnN0IFtyZXBseVRvLCBzZXRSZXBseVRvXSA9IHVzZVN0YXRlPGFueT4obnVsbCk7XFxuICBjb25zdCBbaXNTZW5kaW5nLCBzZXRJc1NlbmRpbmddID0gdXNlU3RhdGUoZmFsc2UpO1xcbiAgY29uc3QgW2lzU3Vic2NyaWJlZCwgc2V0SXNTdWJzY3JpYmVkXSA9IHVzZVN0YXRlKGZhbHNlKTtcXG4gIGNvbnN0IHNjcm9sbFJlZiA9IHVzZVJlZjxIVE1MRGl2RWxlbWVudD4obnVsbCk7XFxuXFxuICB1c2VFZmZlY3QoKCkgPT4ge1xcbiAgICBpZiAodXNlcikge1xcbiAgICAgIHNldElzU3Vic2NyaWJlZCh1c2VyLmlzU3Vic2NyaWJlZCB8fCBpc0FkbWluKTtcXG4gICAgfVxcbiAgfSwgW3VzZXIsIGlzQWRtaW5dKTtcXG5cXG4gIHVzZUVmZmVjdCgoKSA9PiB7XFxuICAgIGlmICghaXNTdWJzY3JpYmVkKSByZXR1cm47XFxuICAgIGNvbnN0IHEgPSBxdWVyeShjb2xsZWN0aW9uKGRiLCAnZm9ydW1fbWVzc2FnZXMnKSwgb3JkZXJCeSgndGltZXN0YW1wJywgJ2FzYycpLCBsaW1pdCgxMDApKTtcXG4gICAgcmV0dXJuIG9uU25hcHNob3QocSwgKHMpID0+IHNldE1lc3NhZ2VzKHMuZG9jcy5tYXAoZCA9PiAoeyBpZDogZC5pZCwgLi4uZC5kYXRhKCkgfSBhcyBGb3J1bU1lc3NhZ2UpKSkpO1xcbiAgfSwgW2lzU3Vic2NyaWJlZF0pO1xcblxcbiAgdXNlRWZmZWN0KCgpID0+IHtcXG4gICAgc2Nyb2xsUmVmLmN1cnJlbnQ/LnNjcm9sbFRvKHsgdG9wOiBzY3JvbGxSZWYuY3VycmVudC5zY3JvbGxIZWlnaHQsIGJlaGF2aW9yOiAnc21vb3RoJyB9KTtcXG4gIH0sIFttZXNzYWdlc10pO1xcblxcbiAgaWYgKCFpc1N1YnNjcmliZWQpIHtcXG4gICAgcmV0dXJuIChcXG4gICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwibWF4LXctNHhsIG14LWF1dG8gbXQtMjAgcC0xMCBnbGFzcy1lZmZlY3Qgcm91bmRlZC1bM3JlbV0gYm9yZGVyIGJvcmRlci13aGl0ZS8xMCB0ZXh0LWNlbnRlciBzcGFjZS15LTYgYW5pbWF0ZS1mYWRlLWluXFxcIj5cXG4gICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJ3LTI0IGgtMjQgYmctcmVkLTYwMC8yMCByb3VuZGVkLWZ1bGwgZmxleCBpdGVtcy1jZW50ZXIganVzdGlmeS1jZW50ZXIgbXgtYXV0byBib3JkZXIgYm9yZGVyLXJlZC02MDAvMzBcXFwiPlxcbiAgICAgICAgICA8TG9jayBzaXplPXs0MH0gY2xhc3NOYW1lPVxcXCJ0ZXh0LXJlZC02MDBcXFwiIC8+XFxuICAgICAgICA8L2Rpdj5cXG4gICAgICAgIDxoMiBjbGFzc05hbWU9XFxcInRleHQtM3hsIGZvbnQtYmxhY2sgdGV4dC13aGl0ZVxcXCI+e3QuZm9ydW1Mb2NrZWR9PC9oMj5cXG4gICAgICAgIDxwIGNsYXNzTmFtZT1cXFwidGV4dC1ncmF5LTQwMCB0ZXh0LXNtIGxlYWRpbmctcmVsYXhlZFxcXCI+e3Quc3Vic2NyaWJlUHJvbXB0fTwvcD5cXG4gICAgICAgIDxidXR0b24gb25DbGljaz17KCkgPT4gd2luZG93LmxvY2F0aW9uLmhyZWYgPSAnI3BsYW5zJ30gY2xhc3NOYW1lPVxcXCJiZy1yZWQtNjAwIHRleHQtd2hpdGUgcHgtMTAgcHktNCByb3VuZGVkLTJ4bCBmb250LWJsYWNrIHVwcGVyY2FzZSB0ZXh0LXhzIHNoYWRvdy14bCBzaGFkb3ctcmVkLTYwMC8yMCBob3ZlcjpzY2FsZS0xMDUgdHJhbnNpdGlvbi1hbGxcXFwiPlxcbiAgICAgICAgICB7dC5zdWJzY3JpYmVOb3d9XFxuICAgICAgICA8L2J1dHRvbj5cXG4gICAgICA8L2Rpdj5cXG4gICAgKTtcXG4gIH1cXG5cXG4gIGNvbnN0IHNlbmRNZXNzYWdlID0gYXN5bmMgKCkgPT4ge1xcbiAgICBpZiAoIXRleHQudHJpbSgpIHx8ICF1c2VyIHx8IGlzU2VuZGluZykgcmV0dXJuO1xcbiAgICBpZiAoIXVzZXIuaXNTdWJzY3JpYmVkICYmICFpc0FkbWluKSB7IFxcbiAgICAgIGFsZXJ0KFxcXCLZh9iw2Kcg2KfZhNmF2KzZhNizINmF2K7Ytdi1INmE2YTYudmF2KfZhNmC2Kkg2KfZhNmF2LTYqtix2YPZitmGINmB2YLYty4g2YrYsdis2Ykg2KrZgdi52YrZhCDYp9i02KrYsdin2YPZgyDZhNmE2KfZhti22YXYp9mFIVxcXCIpOyBcXG4gICAgICByZXR1cm47IFxcbiAgICB9XFxuICAgIGlmICh1c2VyLmlzTXV0ZWQpIHsgYWxlcnQoXFxcItmE2YLYryDYqtmFINmD2KrZhdmDINmF2YYg2YLYqNmEINin2YTYpdiv2KfYsdipLlxcXCIpOyByZXR1cm47IH1cXG4gICAgXFxuICAgIHNldElzU2VuZGluZyh0cnVlKTtcXG4gICAgdHJ5IHtcXG4gICAgICBhd2FpdCBhZGREb2MoY29sbGVjdGlvbihkYiwgJ2ZvcnVtX21lc3NhZ2VzJyksIHtcXG4gICAgICAgIHVzZXJJZDogdXNlci5pZCwgdXNlck5hbWU6IHVzZXIubmFtZSwgdXNlclBob3RvOiB1c2VyLnBob3RvVXJsLFxcbiAgICAgICAgdGV4dDogdGV4dCwgdGltZXN0YW1wOiBEYXRlLm5vdygpLCBpc0FkbWluOiBpc0FkbWluLFxcbiAgICAgICAgcmVwbHlUbzogcmVwbHlUbyA/IHsgaWQ6IHJlcGx5VG8uaWQsIHVzZXJOYW1lOiByZXBseVRvLnVzZXJOYW1lLCB0ZXh0OiByZXBseVRvLnRleHQgfSA6IG51bGxcXG4gICAgICB9KTtcXG4gICAgICBzZXRUZXh0KFxcXCJcXFwiKTsgc2V0UmVwbHlUbyhudWxsKTtcXG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcXG4gICAgICBjb25zb2xlLmVycm9yKFxcXCJFcnJvciBzZW5kaW5nIG1lc3NhZ2U6XFxcIiwgZXJyb3IpO1xcbiAgICAgIGFsZXJ0KFxcXCLYrdiv2Ksg2K7Yt9ijINij2KvZhtin2KEg2KXYsdiz2KfZhCDYp9mE2LHYs9in2YTYqS4g2YrYsdis2Ykg2KfZhNmF2K3Yp9mI2YTYqSDZhdix2Kkg2KPYrtix2YkuXFxcIik7XFxuICAgIH0gZmluYWxseSB7XFxuICAgICAgc2V0SXNTZW5kaW5nKGZhbHNlKTtcXG4gICAgfVxcbiAgfTtcXG5cXG4gIGNvbnN0IGRlbGV0ZU1zZyA9IGFzeW5jIChpZDogc3RyaW5nLCBhdXRob3JJZDogc3RyaW5nKSA9PiB7XFxuICAgIGlmIChpc0FkbWluIHx8IGF1dGhvcklkID09PSB1c2VyLmlkKSB7XFxuICAgICAgIGlmICh3aW5kb3cuY29uZmlybShcXFwi2K3YsNmBINmH2LDZhyDYp9mE2LHYs9in2YTYqdifXFxcIikpIGF3YWl0IGRlbGV0ZURvYyhkb2MoZGIsICdmb3J1bV9tZXNzYWdlcycsIGlkKSk7XFxuICAgIH1cXG4gIH07XFxuXFxuICBjb25zdCBlZGl0TXNnID0gYXN5bmMgKGlkOiBzdHJpbmcsIGF1dGhvcklkOiBzdHJpbmcsIG9sZFRleHQ6IHN0cmluZykgPT4ge1xcbiAgICBpZiAoYXV0aG9ySWQgIT09IHVzZXIuaWQpIHJldHVybjtcXG4gICAgY29uc3QgbmV3VGV4dCA9IHByb21wdChcXFwi2KrYudiv2YrZhCDYp9mE2LHYs9in2YTYqTpcXFwiLCBvbGRUZXh0KTtcXG4gICAgaWYgKG5ld1RleHQgJiYgbmV3VGV4dCAhPT0gb2xkVGV4dCkge1xcbiAgICAgICBhd2FpdCB1cGRhdGVEb2MoZG9jKGRiLCAnZm9ydW1fbWVzc2FnZXMnLCBpZCksIHsgdGV4dDogbmV3VGV4dCB9KTtcXG4gICAgfVxcbiAgfTtcXG5cXG4gIHJldHVybiAoXFxuICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJtYXgtdy00eGwgbXgtYXV0byBoLVs2NXZoXSBzbTpoLVs3MHZoXSBmbGV4IGZsZXgtY29sIGJnLWJsYWNrLzQwIGJhY2tkcm9wLWJsdXItM3hsIHJvdW5kZWQtWzJyZW1dIHNtOnJvdW5kZWQtWzNyZW1dIGJvcmRlciBib3JkZXItd2hpdGUvNSBvdmVyZmxvdy1oaWRkZW4gc2hhZG93LTJ4bCBhbmltYXRlLWZhZGUtaW5cXFwiPlxcbiAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJwLTQgc206cC04IGJvcmRlci1iIGJvcmRlci13aGl0ZS81IGZsZXgganVzdGlmeS1iZXR3ZWVuIGl0ZW1zLWNlbnRlciBiZy13aGl0ZS9bMC4wMl1cXFwiPlxcbiAgICAgICAgIDxoMiBjbGFzc05hbWU9XFxcInRleHQtbGcgc206dGV4dC0yeGwgZm9udC1ibGFjayB0ZXh0LXdoaXRlIGZsZXggaXRlbXMtY2VudGVyIGdhcC0yIHNtOmdhcC0zXFxcIj48TWVzc2FnZVNxdWFyZSBjbGFzc05hbWU9XFxcInRleHQtcmVkLTYwMFxcXCIvPiB7dC5mb3J1bX08L2gyPlxcbiAgICAgICAgIHtyZXBseVRvICYmIChcXG4gICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJiZy1yZWQtNjAwLzEwIGJvcmRlciBib3JkZXItcmVkLTYwMC8yMCBweC0yIHB5LTEgcm91bmRlZC1sZyBmbGV4IGl0ZW1zLWNlbnRlciBnYXAtMiBhbmltYXRlLWZhZGUtaW5cXFwiPlxcbiAgICAgICAgICAgICAgPHNwYW4gY2xhc3NOYW1lPVxcXCJ0ZXh0LVs4cHhdIHNtOnRleHQtWzEwcHhdIHRleHQtcmVkLTUwMCBmb250LWJsYWNrIHVwcGVyY2FzZSB0cnVuY2F0ZSBtYXgtdy1bODBweF1cXFwiPnt0LnJlcGx5VG99OiB7cmVwbHlUby51c2VyTmFtZX08L3NwYW4+XFxuICAgICAgICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9eygpID0+IHNldFJlcGx5VG8obnVsbCl9IGNsYXNzTmFtZT1cXFwidGV4dC13aGl0ZVxcXCI+PFggc2l6ZT17MTB9Lz48L2J1dHRvbj5cXG4gICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICl9XFxuICAgICAgPC9kaXY+XFxuICAgICAgPGRpdiByZWY9e3Njcm9sbFJlZn0gY2xhc3NOYW1lPVxcXCJmbGV4LTEgb3ZlcmZsb3cteS1hdXRvIHAtNCBzbTpwLTggc3BhY2UteS00IHNtOnNwYWNlLXktNiBzY3JvbGxiYXItaGlkZVxcXCI+XFxuICAgICAgICAge21lc3NhZ2VzLmxlbmd0aCA9PT0gMCA/IChcXG4gICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJoLWZ1bGwgZmxleCBmbGV4LWNvbCBpdGVtcy1jZW50ZXIganVzdGlmeS1jZW50ZXIgdGV4dC1ncmF5LTYwMCBzcGFjZS15LTRcXFwiPlxcbiAgICAgICAgICAgICAgPE1lc3NhZ2VDaXJjbGUgc2l6ZT17NDB9IGNsYXNzTmFtZT1cXFwiYW5pbWF0ZS1wdWxzZVxcXCIgLz5cXG4gICAgICAgICAgICAgIDxwIGNsYXNzTmFtZT1cXFwiZm9udC1ibGFjayB1cHBlcmNhc2UgdGV4dC1bMTBweF0gdHJhY2tpbmctd2lkZXN0XFxcIj57dC5ub01lc3NhZ2VzfTwvcD5cXG4gICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICkgOiBtZXNzYWdlcy5tYXAoKG0pID0+IChcXG4gICAgICAgICAgIDxkaXYga2V5PXttLmlkfSBjbGFzc05hbWU9e2BmbGV4IGdhcC0yIHNtOmdhcC00ICR7bS51c2VySWQgPT09IHVzZXI/LmlkID8gJ2ZsZXgtcm93LXJldmVyc2UnIDogJyd9IGFuaW1hdGUtZmFkZS1pbmB9PlxcbiAgICAgICAgICAgICAgPGltZyBzcmM9e20udXNlclBob3RvfSBjbGFzc05hbWU9XFxcInctOCBoLTggc206dy0xMCBzbTpoLTEwIHJvdW5kZWQtbGcgb2JqZWN0LWNvdmVyIGJvcmRlciBib3JkZXItd2hpdGUvMTAgc2hyaW5rLTBcXFwiIC8+XFxuICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT17YG1heC13LVs4NSVdIHNtOm1heC13LVs3MCVdIHNwYWNlLXktMSBzbTpzcGFjZS15LTIgJHttLnVzZXJJZCA9PT0gdXNlcj8uaWQgPyAnaXRlbXMtZW5kJyA6ICcnfWB9PlxcbiAgICAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9e2BmbGV4IGl0ZW1zLWNlbnRlciBnYXAtMiAke20udXNlcklkID09PSB1c2VyPy5pZCA/ICdmbGV4LXJvdy1yZXZlcnNlJyA6ICcnfWB9PlxcbiAgICAgICAgICAgICAgICAgICAgPHNwYW4gY2xhc3NOYW1lPVxcXCJ0ZXh0LVs4cHhdIHNtOnRleHQtWzEwcHhdIGZvbnQtYmxhY2sgdGV4dC1ncmF5LTUwMCB1cHBlcmNhc2VcXFwiPnttLnVzZXJOYW1lfTwvc3Bhbj5cXG4gICAgICAgICAgICAgICAgICAgIHttLmlzQWRtaW4gJiYgPFNoaWVsZENoZWNrIHNpemU9ezEwfSBjbGFzc05hbWU9XFxcInRleHQtcmVkLTYwMFxcXCIgLz59XFxuICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgIHttLnJlcGx5VG8gJiYgKFxcbiAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImJnLXdoaXRlLzUgYm9yZGVyLXItMiBib3JkZXItcmVkLTYwMCBwLTIgcm91bmRlZC1sZyB0ZXh0LVs5cHhdIHRleHQtZ3JheS01MDAgaXRhbGljXFxcIj5cXG4gICAgICAgICAgICAgICAgICAgICAgIDxzcGFuIGNsYXNzTmFtZT1cXFwiZm9udC1ibGFjayB0ZXh0LXJlZC01MDAgYmxvY2sgbWItMVxcXCI+e20ucmVwbHlUby51c2VyTmFtZX08L3NwYW4+XFxuICAgICAgICAgICAgICAgICAgICAgICA8cCBjbGFzc05hbWU9XFxcImxpbmUtY2xhbXAtMVxcXCI+e20ucmVwbHlUby50ZXh0fTwvcD5cXG4gICAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICAgKX1cXG4gICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJyZWxhdGl2ZSBncm91cFxcXCI+XFxuICAgICAgICAgICAgICAgICAgIDxkaXYgb25DbGljaz17KCkgPT4gc2V0UmVwbHlUbyhtKX0gY2xhc3NOYW1lPXtgcC0zIHNtOnAtNCByb3VuZGVkLTJ4bCBjdXJzb3ItcG9pbnRlciBob3ZlcjpzY2FsZS1bMS4wMV0gdHJhbnNpdGlvbi1hbGwgJHttLnVzZXJJZCA9PT0gdXNlcj8uaWQgPyAnYmctcmVkLTYwMCB0ZXh0LXdoaXRlIHJvdW5kZWQtdHItbm9uZSBzaGFkb3ctbGcnIDogJ2JnLXdoaXRlLzUgdGV4dC1ncmF5LTMwMCByb3VuZGVkLXRsLW5vbmUgYm9yZGVyIGJvcmRlci13aGl0ZS8xMCBzaGFkb3ctbGcnfWB9PlxcbiAgICAgICAgICAgICAgICAgICAgICA8cCBjbGFzc05hbWU9XFxcInRleHQteHMgc206dGV4dC1zbSBmb250LW1lZGl1bSBsZWFkaW5nLXJlbGF4ZWQgYnJlYWstd29yZHNcXFwiPnttLnRleHR9PC9wPlxcbiAgICAgICAgICAgICAgICAgICAgICA8cCBjbGFzc05hbWU9XFxcInRleHQtWzdweF0gb3BhY2l0eS00MCBtdC0xIGZvbnQtYmxhY2sgdXBwZXJjYXNlXFxcIj57bmV3IERhdGUobS50aW1lc3RhbXApLnRvTG9jYWxlVGltZVN0cmluZyhbXSwge2hvdXI6ICcyLWRpZ2l0JywgbWludXRlOicyLWRpZ2l0J30pfTwvcD5cXG4gICAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPXtgYWJzb2x1dGUgdG9wLTAgZmxleCBnYXAtMSBvcGFjaXR5LTAgZ3JvdXAtaG92ZXI6b3BhY2l0eS0xMDAgdHJhbnNpdGlvbi1hbGwgJHttLnVzZXJJZCA9PT0gdXNlcj8uaWQgPyAnLXJpZ2h0LTEyJyA6ICctbGVmdC0xMid9YH0+XFxuICAgICAgICAgICAgICAgICAgICAgIHsoaXNBZG1pbiB8fCBtLnVzZXJJZCA9PT0gdXNlcj8uaWQpICYmIChcXG4gICAgICAgICAgICAgICAgICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9eygpID0+IGRlbGV0ZU1zZyhtLmlkLCBtLnVzZXJJZCl9IGNsYXNzTmFtZT1cXFwicC0xLjUgYmctcmVkLTYwMC8yMCB0ZXh0LXJlZC01MDAgcm91bmRlZC1sZ1xcXCI+PFRyYXNoMiBzaXplPXsxMn0vPjwvYnV0dG9uPlxcbiAgICAgICAgICAgICAgICAgICAgICApfVxcbiAgICAgICAgICAgICAgICAgICAgICB7bS51c2VySWQgPT09IHVzZXI/LmlkICYmIChcXG4gICAgICAgICAgICAgICAgICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9eygpID0+IGVkaXRNc2cobS5pZCwgbS51c2VySWQsIG0udGV4dCB8fCAnJyl9IGNsYXNzTmFtZT1cXFwicC0xLjUgYmctYmx1ZS02MDAvMjAgdGV4dC1ibHVlLTUwMCByb3VuZGVkLWxnXFxcIj48RWRpdDMgc2l6ZT17MTJ9Lz48L2J1dHRvbj5cXG4gICAgICAgICAgICAgICAgICAgICAgKX1cXG4gICAgICAgICAgICAgICAgICAgICAgPGJ1dHRvbiBvbkNsaWNrPXsoKSA9PiBzZXRSZXBseVRvKG0pfSBjbGFzc05hbWU9XFxcInAtMS41IGJnLWdyZWVuLTYwMC8yMCB0ZXh0LWdyZWVuLTUwMCByb3VuZGVkLWxnXFxcIj48UmVwbHkgc2l6ZT17MTJ9Lz48L2J1dHRvbj5cXG4gICAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgKSl9XFxuICAgICAgPC9kaXY+XFxuICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInAtMyBzbTpwLTYgYmctYmxhY2svNDAgYm9yZGVyLXQgYm9yZGVyLXdoaXRlLzVcXFwiPlxcbiAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGdhcC0yIGl0ZW1zLWNlbnRlciBiZy13aGl0ZS81IHAtMS41IHNtOnAtMiByb3VuZGVkLXhsIGJvcmRlciBib3JkZXItd2hpdGUvMTAgZm9jdXMtd2l0aGluOmJvcmRlci1yZWQtNjAwIHRyYW5zaXRpb24tY29sb3JzXFxcIj5cXG4gICAgICAgICAgICA8aW5wdXQgdmFsdWU9e3RleHR9IG9uQ2hhbmdlPXsoZSkgPT4gc2V0VGV4dChlLnRhcmdldC52YWx1ZSl9IGRpc2FibGVkPXtpc1NlbmRpbmd9IG9uS2V5RG93bj17ZSA9PiBlLmtleSA9PT0gJ0VudGVyJyAmJiBzZW5kTWVzc2FnZSgpfSBwbGFjZWhvbGRlcj17dC5mb3J1bVBsYWNlaG9sZGVyfSBjbGFzc05hbWU9XFxcImZsZXgtMSBiZy10cmFuc3BhcmVudCBib3JkZXItbm9uZSBvdXRsaW5lLW5vbmUgcC0xLjUgc206cC0zIHRleHQteHMgc206dGV4dC1zbSB0ZXh0LXdoaXRlIGRpc2FibGVkOm9wYWNpdHktNTBcXFwiIC8+XFxuICAgICAgICAgICAgPGJ1dHRvbiBvbkNsaWNrPXtzZW5kTWVzc2FnZX0gZGlzYWJsZWQ9e2lzU2VuZGluZ30gY2xhc3NOYW1lPVxcXCJiZy1yZWQtNjAwIHAtMiBzbTpwLTMgcm91bmRlZC1sZyBob3ZlcjpzY2FsZS0xMDUgYWN0aXZlOnNjYWxlLTk1IHRyYW5zaXRpb24tYWxsIHNoYWRvdy1sZyBkaXNhYmxlZDpvcGFjaXR5LTUwIGRpc2FibGVkOnNjYWxlLTEwMFxcXCI+XFxuICAgICAgICAgICAgICAge2lzU2VuZGluZyA/IDxkaXYgY2xhc3NOYW1lPVxcXCJ3LTQgaC00IGJvcmRlci0yIGJvcmRlci13aGl0ZS8zMCBib3JkZXItdC13aGl0ZSByb3VuZGVkLWZ1bGwgYW5pbWF0ZS1zcGluXFxcIj48L2Rpdj4gOiA8U2VuZCBzaXplPXsxNn0gY2xhc3NOYW1lPVxcXCJ0ZXh0LXdoaXRlXFxcIiAvPn1cXG4gICAgICAgICAgICA8L2J1dHRvbj5cXG4gICAgICAgICA8L2Rpdj5cXG4gICAgICA8L2Rpdj5cXG4gICAgPC9kaXY+XFxuICApO1xcbn07XFxuXFxuY29uc3QgUG9zdFZpZXcgPSAoeyBwb3N0LCBvbkJhY2ssIHQgfTogeyBwb3N0OiBQb3N0LCBvbkJhY2s6ICgpID0+IHZvaWQsIHQ6IGFueSB9KSA9PiB7XFxuICByZXR1cm4gKFxcbiAgICA8ZGl2IGNsYXNzTmFtZT1cXFwibWF4LXctNXhsIG14LWF1dG8gc3BhY2UteS04IHNtOnNwYWNlLXktMTIgYW5pbWF0ZS1mYWRlLWluIHBiLTQwIHB4LTFcXFwiPlxcbiAgICAgICA8YnV0dG9uIG9uQ2xpY2s9e29uQmFja30gY2xhc3NOYW1lPVxcXCJmbGV4IGl0ZW1zLWNlbnRlciBnYXAtMiB0ZXh0LWdyYXktNTAwIGhvdmVyOnRleHQtd2hpdGUgdHJhbnNpdGlvbi1hbGwgdXBwZXJjYXNlIGZvbnQtYmxhY2sgdGV4dC1bMTBweF0gc206dGV4dC14c1xcXCI+PENoZXZyb25MZWZ0IHNpemU9ezE0fS8+IHt0LmJhY2t9PC9idXR0b24+XFxuICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJzcGFjZS15LTYgc206c3BhY2UteS04XFxcIj5cXG4gICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImZsZXggZmxleC1jb2wgc206ZmxleC1yb3cganVzdGlmeS1iZXR3ZWVuIGl0ZW1zLXN0YXJ0IHNtOml0ZW1zLWVuZCBib3JkZXItYiBib3JkZXItd2hpdGUvNSBwYi02IHNtOnBiLTggZ2FwLTQgc206Z2FwLTZcXFwiPlxcbiAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwic3BhY2UteS0yIHNtOnNwYWNlLXktMyBmbGV4LTFcXFwiPlxcbiAgICAgICAgICAgICAgICA8aDEgY2xhc3NOYW1lPVxcXCJ0ZXh0LTJ4bCBzbTp0ZXh0LTZ4bCBmb250LWJsYWNrIHRleHQtd2hpdGUgbG9nby10ZXh0LWdsb3cgbGVhZGluZy10aWdodCBicmVhay13b3Jkc1xcXCI+e3Bvc3QudGl0bGV9PC9oMT5cXG4gICAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJ0ZXh0LXJlZC01MDAgZm9udC1ibGFjayB0ZXh0LVs4cHhdIHNtOnRleHQtWzEwcHhdIHVwcGVyY2FzZSB0cmFja2luZy1bMC4yZW1dIHNtOnRyYWNraW5nLVswLjNlbV1cXFwiPntwb3N0LmFkbWluTmFtZX0gQCB7bmV3IERhdGUocG9zdC50aW1lc3RhbXApLnRvTG9jYWxlU3RyaW5nKCl9PC9wPlxcbiAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAge3Bvc3Quc291cmNlVXJsICYmIChcXG4gICAgICAgICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9eygpID0+IHdpbmRvdy5vcGVuKHBvc3Quc291cmNlVXJsLCAnX2JsYW5rJyl9IGNsYXNzTmFtZT1cXFwiYmctcmVkLTYwMCB0ZXh0LXdoaXRlIHB4LTYgcHktMyByb3VuZGVkLXhsIGZsZXggaXRlbXMtY2VudGVyIGdhcC0yIHRleHQtWzEwcHhdIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHNoYWRvdy14bCBhY3RpdmU6c2NhbGUtOTVcXFwiPlxcbiAgICAgICAgICAgICAgICAgIDxFeHRlcm5hbExpbmsgc2l6ZT17MTR9Lz4ge3Qudmlld0Zyb21Tb3VyY2V9XFxuICAgICAgICAgICAgICAgPC9idXR0b24+XFxuICAgICAgICAgICAgICl9XFxuICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZ3JpZCBnYXAtNiBzbTpnYXAtMTBcXFwiPlxcbiAgICAgICAgICAgICA8cCBjbGFzc05hbWU9XFxcInRleHQtc20gc206dGV4dC14bCB0ZXh0LWdyYXktMzAwIGxlYWRpbmctcmVsYXhlZCB0ZXh0LWp1c3RpZnkgYnJlYWstd29yZHMgd2hpdGVzcGFjZS1wcmUtd3JhcFxcXCI+e3Bvc3QuY29udGVudH08L3A+XFxuICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJncmlkIGdyaWQtY29scy0xIHNtOmdyaWQtY29scy0yIGdhcC00IHNtOmdhcC02XFxcIj5cXG4gICAgICAgICAgICAgICAge3Bvc3QuaW1hZ2VzICYmIHBvc3QuaW1hZ2VzLm1hcCgoaW1nLCBpKSA9PiAoXFxuICAgICAgICAgICAgICAgICAgIDxkaXYga2V5PXtpfSBjbGFzc05hbWU9XFxcInJvdW5kZWQtMnhsIHNtOnJvdW5kZWQtWzNyZW1dIG92ZXJmbG93LWhpZGRlbiBib3JkZXIgYm9yZGVyLXdoaXRlLzUgc2hhZG93LTJ4bCBiZy1ibGFjay8yMFxcXCI+XFxuICAgICAgICAgICAgICAgICAgICAgIDxpbWcgc3JjPXtpbWd9IGNsYXNzTmFtZT1cXFwidy1mdWxsIGgtYXV0byBvYmplY3QtY292ZXIgaG92ZXI6c2NhbGUtMTA1IHRyYW5zaXRpb24tdHJhbnNmb3JtIGR1cmF0aW9uLTEwMDBcXFwiIGxvYWRpbmc9XFxcImxhenlcXFwiIC8+XFxuICAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICApKX1cXG4gICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgIDwvZGl2PlxcbiAgICAgICA8L2Rpdj5cXG4gICAgPC9kaXY+XFxuICApO1xcbn07XFxuXFxuY29uc3QgRXh0ZW5zaXZlQ29udGVudCA9ICh7IHRpdGxlLCBjb250ZW50IH06IHsgdGl0bGU6IHN0cmluZywgY29udGVudDogc3RyaW5nIH0pID0+IHtcXG4gIHJldHVybiAoXFxuICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJtYXgtdy02eGwgbXgtYXV0byBwdC0xMiBzcGFjZS15LTEyIGFuaW1hdGUtZmFkZS1pbiBweC00IHBiLTIwXFxcIj5cXG4gICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInNwYWNlLXktNCB0ZXh0LWNlbnRlclxcXCI+XFxuICAgICAgICAgIDxoMiBjbGFzc05hbWU9XFxcInRleHQtM3hsIHNtOnRleHQtOHhsIGZvbnQtYmxhY2sgdGV4dC13aGl0ZSBsb2dvLXRleHQtZ2xvdyB1cHBlcmNhc2UgdHJhY2tpbmctdGlnaHRlciBsZWFkaW5nLXRpZ2h0XFxcIj57dGl0bGV9PC9oMj5cXG4gICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInctMjAgc206dy00MCBoLTEuNSBzbTpoLTIgYmctcmVkLTYwMCBteC1hdXRvIHJvdW5kZWQtZnVsbFxcXCI+PC9kaXY+XFxuICAgICAgIDwvZGl2PlxcbiAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiYmctYmxhY2svNDAgYmFja2Ryb3AtYmx1ci0zeGwgcC02IHNtOnAtMjAgcm91bmRlZC1bMnJlbV0gc206cm91bmRlZC1bNXJlbV0gYm9yZGVyIGJvcmRlci13aGl0ZS81IHNoYWRvdy0yeGwgbGVhZGluZy1sb29zZSB0ZXh0LXhzIHNtOnRleHQteGwgdGV4dC1ncmF5LTQwMCBzcGFjZS15LTggdGV4dC1qdXN0aWZ5XFxcIj5cXG4gICAgICAgICAge2NvbnRlbnQuc3BsaXQoJ1xcXFxuXFxcXG4nKS5tYXAoKHBhcmEsIGkpID0+IDxwIGtleT17aX0+e3BhcmF9PC9wPil9XFxuICAgICAgIDwvZGl2PlxcbiAgICA8L2Rpdj5cXG4gICk7XFxufTtcXG5cXG5jb25zdCBTaWRlTWVudSA9ICgpID0+IHtcXG4gIGNvbnN0IHsgaXNNZW51T3Blbiwgc2V0SXNNZW51T3BlbiwgdCwgc2V0VmlldywgdXNlciwgaXNBZG1pbiwgaXNMb2dnZWQsIHNldElzTG9nZ2VkLCBzZXRTaG93TG9naW4sIHJlbWFpbmluZ01zIH0gPSB1c2VDb250ZXh0KEFwcENvbnRleHQpO1xcbiAgaWYgKCFpc01lbnVPcGVuKSByZXR1cm4gbnVsbDtcXG4gIGNvbnN0IGZvcm1hdFRpbWUgPSAobXM6IG51bWJlcikgPT4ge1xcbiAgICBjb25zdCBzID0gTWF0aC5mbG9vcihtcyAvIDEwMDApO1xcbiAgICBjb25zdCBkID0gTWF0aC5mbG9vcihzIC8gODY0MDApO1xcbiAgICBjb25zdCBoID0gTWF0aC5mbG9vcigocyAlIDg2NDAwKSAvIDM2MDApO1xcbiAgICBjb25zdCBtID0gTWF0aC5mbG9vcigocyAlIDM2MDApIC8gNjApO1xcbiAgICBjb25zdCBzZWMgPSBzICUgNjA7XFxuICAgIHJldHVybiBgJHtkfSR7dC5kYXlzfSAke2h9OiR7bX06JHtzZWN9YDtcXG4gIH07XFxuXFxuICByZXR1cm4gKFxcbiAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZml4ZWQgaW5zZXQtMCB6LVs2MDBdIGZsZXgganVzdGlmeS1zdGFydCBhbmltYXRlLWZhZGUtaW5cXFwiPlxcbiAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZml4ZWQgaW5zZXQtMCBiZy1ibGFjay85MCBiYWNrZHJvcC1ibHVyLW1kXFxcIiBvbkNsaWNrPXsoKSA9PiBzZXRJc01lbnVPcGVuKGZhbHNlKX0+PC9kaXY+XFxuICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJyZWxhdGl2ZSB3LVs4MHZ3XSBzbTp3LTk2IGgtZnVsbCBiZy1bIzA1MDUwNV0gYm9yZGVyLWwgYm9yZGVyLXdoaXRlLzEwIHNoYWRvdy0yeGwgcC02IHNtOnAtMTAgZmxleCBmbGV4LWNvbCBhbmltYXRlLXNsaWRlLWluLXJpZ2h0XFxcIj5cXG4gICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImZsZXgganVzdGlmeS1iZXR3ZWVuIGl0ZW1zLWNlbnRlciBtYi0xMCBzbTptYi0xNlxcXCI+XFxuICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGl0ZW1zLWNlbnRlciBnYXAtM1xcXCI+XFxuICAgICAgICAgICAgICAgPGltZyBzcmM9e0xPR09fVVJMfSByZWZlcnJlclBvbGljeT1cXFwibm8tcmVmZXJyZXJcXFwiIGNsYXNzTmFtZT1cXFwidy0xMCBoLTEwIHNtOnctMTYgc206aC0xNiByb3VuZGVkLXhsIGJvcmRlci0yIGJvcmRlci1yZWQtNjAwIHNoYWRvdy0yeGwgZmlyZS1nbG93XFxcIiAvPlxcbiAgICAgICAgICAgICAgIDxzcGFuIGNsYXNzTmFtZT1cXFwiZm9udC1ibGFjayB0ZXh0LXNtIHNtOnRleHQtbGcgdHJhY2tpbmctdGlnaHRlciBsb2dvLXRleHQtZ2xvdyB1cHBlcmNhc2VcXFwiPkE0R2lhbnQ8L3NwYW4+XFxuICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9eygpID0+IHNldElzTWVudU9wZW4oZmFsc2UpfSBjbGFzc05hbWU9XFxcInRleHQtZ3JheS01MDAgaG92ZXI6dGV4dC13aGl0ZSB0cmFuc2l0aW9uLWFsbFxcXCI+PFggc2l6ZT17Mjh9Lz48L2J1dHRvbj5cXG4gICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJzcGFjZS15LTMgc206c3BhY2UteS04IGZsZXgtMSBvdmVyZmxvdy15LWF1dG8gc2Nyb2xsYmFyLWhpZGVcXFwiPlxcbiAgICAgICAgICAgICB7aXNMb2dnZWQgJiYgdXNlcj8uaXNTdWJzY3JpYmVkICYmIChcXG4gICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiYmctcmVkLTYwMC8xMCBib3JkZXIgYm9yZGVyLXJlZC02MDAvMjAgcC00IHJvdW5kZWQtMnhsIG1iLTQgdGV4dC1jZW50ZXIgc3BhY2UteS0yXFxcIj5cXG4gICAgICAgICAgICAgICAgICA8cCBjbGFzc05hbWU9XFxcInRleHQtWzEwcHhdIGZvbnQtYmxhY2sgdGV4dC1yZWQtNTAwIHVwcGVyY2FzZSB0cmFja2luZy13aWRlc3RcXFwiPnt0LnRpbWVMZWZ0fTwvcD5cXG4gICAgICAgICAgICAgICAgICA8cCBjbGFzc05hbWU9XFxcInRleHQteGwgZm9udC1ibGFjayB0ZXh0LXdoaXRlIGZvbnQtbW9ub1xcXCI+XFxuICAgICAgICAgICAgICAgICAgICB7cmVtYWluaW5nTXMgPiAwID8gZm9ybWF0VGltZShyZW1haW5pbmdNcykgOiBcXFwi2KfZhtiq2YfZiSDYp9mE2KfYtNiq2LHYp9mDIC0g2YrYsdis2Ykg2KfZhNiq2KzYr9mK2K9cXFwifVxcbiAgICAgICAgICAgICAgICAgIDwvcD5cXG4gICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgKX1cXG4gICAgICAgICAgICAge2lzTG9nZ2VkICYmICF1c2VyPy5pc1N1YnNjcmliZWQgJiYgKFxcbiAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJiZy13aGl0ZS81IGJvcmRlciBib3JkZXItd2hpdGUvMTAgcC00IHJvdW5kZWQtMnhsIG1iLTQgdGV4dC1jZW50ZXJcXFwiPlxcbiAgICAgICAgICAgICAgICAgIDxwIGNsYXNzTmFtZT1cXFwidGV4dC1bMTBweF0gZm9udC1ibGFjayB0ZXh0LWdyYXktNTAwIHVwcGVyY2FzZVxcXCI+e3Quc3Vic2NyaWJlUHJvbXB0fTwvcD5cXG4gICAgICAgICAgICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9eygpID0+IHsgc2V0Vmlldygnc3VwZXItZ2lhbnQnKTsgc2V0SXNNZW51T3BlbihmYWxzZSk7IH19IGNsYXNzTmFtZT1cXFwibXQtMiB0ZXh0LXJlZC01MDAgZm9udC1ibGFjayB0ZXh0LXhzIHVwcGVyY2FzZSB1bmRlcmxpbmVcXFwiPnt0LnN1YnNjcmliZU5vd308L2J1dHRvbj5cXG4gICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgKX1cXG4gICAgICAgICAgICAge1tcXG4gICAgICAgICAgICAgICB7aWQ6ICdob21lJywgaWNvbjogSG9tZSwgbGFiZWw6IHQuaG9tZX0sXFxuICAgICAgICAgICAgICAge2lkOiAncG9zdHMtbGlzdCcsIGljb246IE5ld3NwYXBlciwgbGFiZWw6IHQucG9zdHNUaXRsZX0sXFxuICAgICAgICAgICAgICAge2lkOiAncHJvZmlsZScsIGljb246IFNldHRpbmdzLCBsYWJlbDogdC55b3VyQWNjb3VudH0sXFxuICAgICAgICAgICAgICAge2lkOiAnc3VwZXItZ2lhbnQnLCBpY29uOiBGbGFtZSwgbGFiZWw6IHQucHJlbWl1bX0sXFxuICAgICAgICAgICAgICAge2lkOiAnbm92ZWxzJywgaWNvbjogQm9va09wZW4sIGxhYmVsOiB0Lm5vdmVsc30sXFxuICAgICAgICAgICAgICAge2lkOiAnZm9ydW0nLCBpY29uOiBNZXNzYWdlU3F1YXJlLCBsYWJlbDogdC5mb3J1bX0sXFxuICAgICAgICAgICAgICAge2lkOiAnbm90aWZpY2F0aW9ucycsIGljb246IEJlbGwsIGxhYmVsOiB0Lm5vdGlmaWNhdGlvbnN9LFxcbiAgICAgICAgICAgICAgIHtpZDogJ2Fib3V0LXVzJywgaWNvbjogSW5mbywgbGFiZWw6IHQuYWJvdXRVc30sXFxuICAgICAgICAgICAgICAge2lkOiAnY29udGFjdC11cycsIGljb246IFBob25lQ2FsbCwgbGFiZWw6IHQuY29udGFjdFVzfSxcXG4gICAgICAgICAgICAgICB7aWQ6ICd0ZXJtcy1jb25kaXRpb25zJywgaWNvbjogU2hpZWxkQWxlcnQsIGxhYmVsOiB0LnRlcm1zfSxcXG4gICAgICAgICAgICAgICB7aWQ6ICdwcml2YWN5LXBvbGljeScsIGljb246IFNoaWVsZENoZWNrLCBsYWJlbDogdC5wcml2YWN5UG9saWN5fSxcXG4gICAgICAgICAgICAgXS5tYXAobSA9PiAoXFxuICAgICAgICAgICAgICAgPGJ1dHRvbiBrZXk9e20uaWR9IG9uQ2xpY2s9eygpID0+IHsgc2V0VmlldyhtLmlkIGFzIGFueSk7IHNldElzTWVudU9wZW4oZmFsc2UpOyB9fSBjbGFzc05hbWU9XFxcInctZnVsbCBweS0zIHNtOnB5LTUgcHgtNCBzbTpweC04IHJvdW5kZWQteGwgYmctd2hpdGUvNSBmbGV4IGl0ZW1zLWNlbnRlciBqdXN0aWZ5LWJldHdlZW4gZ3JvdXAgaG92ZXI6YmctcmVkLTYwMC8xMCB0cmFuc2l0aW9uLWFsbCBib3JkZXIgYm9yZGVyLXRyYW5zcGFyZW50IGhvdmVyOmJvcmRlci1yZWQtNjAwLzIwXFxcIj5cXG4gICAgICAgICAgICAgICAgICA8c3BhbiBjbGFzc05hbWU9XFxcImZvbnQtYmxhY2sgdGV4dC14cyBzbTp0ZXh0LXhsIHRleHQtd2hpdGUgZ3JvdXAtaG92ZXI6dGV4dC1yZWQtNTAwXFxcIj57bS5sYWJlbH08L3NwYW4+XFxuICAgICAgICAgICAgICAgICAgPG0uaWNvbiBjbGFzc05hbWU9XFxcInRleHQtZ3JheS02MDAgZ3JvdXAtaG92ZXI6dGV4dC1yZWQtNTAwXFxcIiBzaXplPXsxOH0gLz5cXG4gICAgICAgICAgICAgICA8L2J1dHRvbj5cXG4gICAgICAgICAgICAgKSl9XFxuICAgICAgICAgICAgIHshaXNMb2dnZWQgJiYgKFxcbiAgICAgICAgICAgICAgIDxidXR0b24gb25DbGljaz17KCkgPT4geyBzZXRTaG93TG9naW4odHJ1ZSk7IHNldElzTWVudU9wZW4oZmFsc2UpOyB9fSBjbGFzc05hbWU9XFxcInctZnVsbCBweS00IHNtOnB5LTYgcHgtNCBzbTpweC04IHJvdW5kZWQteGwgYmctcmVkLTYwMCBmbGV4IGl0ZW1zLWNlbnRlciBqdXN0aWZ5LWJldHdlZW4gZ3JvdXAgaG92ZXI6c2NhbGUtWzEuMDJdIHRyYW5zaXRpb24tYWxsIHNoYWRvdy14bFxcXCI+XFxuICAgICAgICAgICAgICAgICAgPHNwYW4gY2xhc3NOYW1lPVxcXCJmb250LWJsYWNrIHRleHQteHMgc206dGV4dC14bCB0ZXh0LXdoaXRlIHVwcGVyY2FzZVxcXCI+e3Quam9pblVzfTwvc3Bhbj5cXG4gICAgICAgICAgICAgICAgICA8VXNlclBsdXMgY2xhc3NOYW1lPVxcXCJ0ZXh0LXdoaXRlXFxcIiBzaXplPXsxOH0gLz5cXG4gICAgICAgICAgICAgICA8L2J1dHRvbj5cXG4gICAgICAgICAgICAgKX1cXG4gICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgIHtpc0xvZ2dlZCAmJiAoXFxuICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcIm10LWF1dG8gcHQtNiBib3JkZXItdCBib3JkZXItd2hpdGUvNSBzcGFjZS15LTRcXFwiPlxcbiAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGl0ZW1zLWNlbnRlciBnYXAtMyBwLTQgYmctd2hpdGUvNSByb3VuZGVkLTJ4bCBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIHNoYWRvdy1sZ1xcXCI+XFxuICAgICAgICAgICAgICAgICAgPGltZyBzcmM9e3VzZXI/LnBob3RvVXJsfSBjbGFzc05hbWU9XFxcInctMTAgaC0xMCBzbTp3LTE0IHJvdW5kZWQteGwgYm9yZGVyLTIgYm9yZGVyLXJlZC02MDAgb2JqZWN0LWNvdmVyXFxcIiAvPlxcbiAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4LTEgb3ZlcmZsb3ctaGlkZGVuIHRleHQtcmlnaHRcXFwiPlxcbiAgICAgICAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJmb250LWJsYWNrIHRleHQtd2hpdGUgdGV4dC1bMTBweF0gc206dGV4dC1sZyB0cnVuY2F0ZVxcXCI+e3VzZXI/Lm5hbWV9PC9wPlxcbiAgICAgICAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJ0ZXh0LVs3cHhdIHNtOnRleHQtWzEwcHhdIGZvbnQtYmxhY2sgdGV4dC1yZWQtNjAwIHVwcGVyY2FzZSBtdC0wLjVcXFwiPntpc0FkbWluID8gdC5hZG1pblJhbmsgOiB0LnVzZXJSYW5rfTwvcD5cXG4gICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9eygpID0+IHsgc2V0SXNMb2dnZWQoZmFsc2UpOyBsb2NhbFN0b3JhZ2Uuc2V0SXRlbSgnZ2lhbnRfbG9nZ2VkJywgJ2ZhbHNlJyk7IHNldElzTWVudU9wZW4oZmFsc2UpOyB9fSBjbGFzc05hbWU9XFxcInctZnVsbCBweS0zIHRleHQtcmVkLTUwMCBmb250LWJsYWNrIHVwcGVyY2FzZSB0ZXh0LVs4cHhdIHNtOnRleHQtWzEwcHhdIGZsZXggaXRlbXMtY2VudGVyIGp1c3RpZnktY2VudGVyIGdhcC0yIGhvdmVyOmJnLXJlZC02MDAvMTAgcm91bmRlZC14bCB0cmFuc2l0aW9uLWFsbFxcXCI+XFxuICAgICAgICAgICAgICAgICAgPExvZ091dCBzaXplPXsxNn0vPiB7dC5sb2dvdXR9XFxuICAgICAgICAgICAgICAgPC9idXR0b24+XFxuICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICl9XFxuICAgICAgIDwvZGl2PlxcbiAgICA8L2Rpdj5cXG4gICk7XFxufTtcXG5cXG5jb25zdCBKb2luUG9ydGFsID0gKHsgb25DbG9zZSB9OiB7IG9uQ2xvc2U6ICgpID0+IHZvaWQgfSkgPT4ge1xcbiAgY29uc3QgeyB0LCB1c2VyLCBwbGFucywgc2V0SXNMb2dnZWQsIGxvZ2luV2l0aExpbmtLZXkgfSA9IHVzZUNvbnRleHQoQXBwQ29udGV4dCk7XFxuICBjb25zdCBbbmFtZSwgc2V0TmFtZV0gPSB1c2VTdGF0ZSh1c2VyPy5uYW1lIHx8IFxcXCJcXFwiKTtcXG4gIGNvbnN0IFtwaG90bywgc2V0UGhvdG9dID0gdXNlU3RhdGUodXNlcj8ucGhvdG9VcmwgfHwgTE9HT19VUkwpO1xcbiAgY29uc3QgW3BsYW5UeXBlLCBzZXRQbGFuVHlwZV0gPSB1c2VTdGF0ZShcXFwiXFxcIik7XFxuICBjb25zdCBbaW5wdXRLZXksIHNldElucHV0S2V5XSA9IHVzZVN0YXRlKFxcXCJcXFwiKTtcXG4gIGNvbnN0IFtzaG93S2V5TG9naW4sIHNldFNob3dLZXlMb2dpbl0gPSB1c2VTdGF0ZShmYWxzZSk7XFxuXFxuICBjb25zdCBoYW5kbGVMb2dpbiA9IGFzeW5jICgpID0+IHtcXG4gICAgaWYgKCFuYW1lLnRyaW0oKSkge1xcbiAgICAgIGFsZXJ0KHQuZGlyID09PSAncnRsJyA/IFxcXCLZitix2KzZiSDYpdiv2K7Yp9mEINin2LPZhdmDINij2YjZhNin2YshXFxcIiA6IFxcXCJQbGVhc2UgZW50ZXIgeW91ciBuYW1lIGZpcnN0IVxcXCIpO1xcbiAgICAgIHJldHVybjtcXG4gICAgfVxcbiAgICBpZiAoIXVzZXI/LmlkKSByZXR1cm47XFxuICAgIFxcbiAgICB0cnkge1xcbiAgICAgIGF3YWl0IHVwZGF0ZURvYyhkb2MoZGIsICd1c2VycycsIHVzZXIuaWQpLCB7IG5hbWUsIHBob3RvVXJsOiBwaG90byB9KTtcXG4gICAgfSBjYXRjaCAoZSkge1xcbiAgICAgIGNvbnNvbGUuZXJyb3IoXFxcIkVycm9yIHVwZGF0aW5nIHVzZXI6XFxcIiwgZSk7XFxuICAgIH1cXG4gICAgXFxuICAgIHNldElzTG9nZ2VkKHRydWUpO1xcbiAgICBsb2NhbFN0b3JhZ2Uuc2V0SXRlbSgnZ2lhbnRfbG9nZ2VkJywgJ3RydWUnKTtcXG4gICAgb25DbG9zZSgpO1xcbiAgfTtcXG5cXG4gIGNvbnN0IGhhbmRsZUtleUxvZ2luID0gYXN5bmMgKCkgPT4ge1xcbiAgICBpZiAoIWlucHV0S2V5LnRyaW0oKSkgcmV0dXJuO1xcbiAgICBjb25zdCBzdWNjZXNzID0gYXdhaXQgbG9naW5XaXRoTGlua0tleShpbnB1dEtleS50cmltKCkpO1xcbiAgICBpZiAoc3VjY2Vzcykge1xcbiAgICAgIG9uQ2xvc2UoKTtcXG4gICAgfSBlbHNlIHtcXG4gICAgICBhbGVydCh0LmRpciA9PT0gJ3J0bCcgPyBcXFwi2YXZgdiq2KfYrSDYp9mE2LHYqNi3INi62YrYsSDYtdit2YrYrSFcXFwiIDogXFxcIkludmFsaWQgTGluayBLZXkhXFxcIik7XFxuICAgIH1cXG4gIH07XFxuXFxuICBjb25zdCBoYW5kbGVSZXF1ZXN0ID0gYXN5bmMgKCkgPT4ge1xcbiAgICBpZiAoIW5hbWUudHJpbSgpKSB7XFxuICAgICAgYWxlcnQodC5kaXIgPT09ICdydGwnID8gXFxcItmK2LHYrNmJINil2K/Yrtin2YQg2KfYs9mF2YMg2KPZiNmE2KfZiyFcXFwiIDogXFxcIlBsZWFzZSBlbnRlciB5b3VyIG5hbWUgZmlyc3QhXFxcIik7XFxuICAgICAgcmV0dXJuO1xcbiAgICB9XFxuICAgIGlmICghcGxhblR5cGUgfHwgIXVzZXI/LmlkKSByZXR1cm47XFxuICAgIFxcbiAgICBjb25zdCBwbGFuID0gcGxhbnMuZmluZCgocDogYW55KSA9PiBwLm5hbWUgPT09IHBsYW5UeXBlKTtcXG4gICAgaWYgKCFwbGFuKSByZXR1cm47XFxuXFxuICAgIGxldCBpcCA9IFxcXCLYutmK2LEg2YXYudix2YjZgVxcXCI7XFxuICAgIHRyeSB7XFxuICAgICAgY29uc3QgcmVzID0gYXdhaXQgZmV0Y2goJ2h0dHBzOi8vYXBpLmlwaWZ5Lm9yZz9mb3JtYXQ9anNvbicpO1xcbiAgICAgIGNvbnN0IGRhdGEgPSBhd2FpdCByZXMuanNvbigpO1xcbiAgICAgIGlwID0gZGF0YS5pcDtcXG4gICAgfSBjYXRjaCAoZSkge31cXG5cXG4gICAgY29uc3QgbWVzc2FnZSA9IGDYt9mE2Kgg2KfYtNiq2LHYp9mDINis2K/ZitivINmB2Yog2LnYp9mE2YUg2KfZhNi52YXYp9mE2YLYqTpcXG7Yp9iz2YUg2KfZhNi52YXZhNin2YI6ICR7bmFtZX1cXG5JRCDYp9mE2LnZhdmE2KfZgjogJHt1c2VyLmlkfVxcbklQINin2YTYrNmH2KfYsjogJHtpcH1cXG7Yp9mE2KjYp9mC2Kkg2KfZhNmF2LfZhNmI2KjYqTogJHtwbGFuLm5hbWV9XFxu2KfZhNiz2LnYsTogJHtwbGFuLnByaWNlfSAke3QubGV9YDtcXG5cXG4gICAgY29uc3Qgd2hhdHNhcHBVcmwgPSBgaHR0cHM6Ly93YS5tZS8ke3BsYW4ud2hhdHNhcHAucmVwbGFjZSgnKycsICcnKX0/dGV4dD0ke2VuY29kZVVSSUNvbXBvbmVudChtZXNzYWdlKX1gO1xcblxcbiAgICB0cnkge1xcbiAgICAgIGF3YWl0IHVwZGF0ZURvYyhkb2MoZGIsICd1c2VycycsIHVzZXIuaWQpLCB7IG5hbWUsIHBob3RvVXJsOiBwaG90byB9KTtcXG4gICAgICBhd2FpdCBhZGREb2MoY29sbGVjdGlvbihkYiwgJ3N1YnNjcmlwdGlvbl9yZXF1ZXN0cycpLCB7XFxuICAgICAgICB1c2VySWQ6IHVzZXIuaWQsXFxuICAgICAgICB1c2VyTmFtZTogbmFtZSxcXG4gICAgICAgIHBsYW5UeXBlOiBwbGFuVHlwZSxcXG4gICAgICAgIGlwOiBpcCxcXG4gICAgICAgIHRpbWVzdGFtcDogRGF0ZS5ub3coKVxcbiAgICAgIH0pO1xcbiAgICB9IGNhdGNoIChlKSB7XFxuICAgICAgY29uc29sZS5lcnJvcihcXFwiRXJyb3IgaW4gaGFuZGxlUmVxdWVzdDpcXFwiLCBlKTtcXG4gICAgfVxcbiAgICBcXG4gICAgd2luZG93Lm9wZW4od2hhdHNhcHBVcmwsICdfYmxhbmsnKTtcXG4gICAgYWxlcnQoXFxcItiq2YUg2KrZiNis2YrZh9mDINmE2YTZiNin2KrYs9in2Kgg2YTYqtij2YPZitivINin2YTYp9i02KrYsdin2YMg2YXYuSDYp9mE2KXYr9in2LHYqSFcXFwiKTtcXG4gICAgc2V0SXNMb2dnZWQodHJ1ZSk7XFxuICAgIGxvY2FsU3RvcmFnZS5zZXRJdGVtKCdnaWFudF9sb2dnZWQnLCAndHJ1ZScpO1xcbiAgICBvbkNsb3NlKCk7XFxuICB9O1xcblxcbiAgcmV0dXJuIChcXG4gICAgPGRpdiBjbGFzc05hbWU9XFxcImZpeGVkIGluc2V0LTAgei1bMjAwMF0gZmxleCBpdGVtcy1jZW50ZXIganVzdGlmeS1jZW50ZXIgcC00XFxcIj5cXG4gICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZml4ZWQgaW5zZXQtMCBiZy1ibGFjay85NSBiYWNrZHJvcC1ibHVyLXhsXFxcIiBvbkNsaWNrPXtvbkNsb3NlfT48L2Rpdj5cXG4gICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwicmVsYXRpdmUgdy1mdWxsIG1heC13LWxnIGJnLVsjMGEwYTBhXSBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIHAtOCBzbTpwLTEyIHJvdW5kZWQtWzNyZW1dIHNoYWRvdy0yeGwgc3BhY2UteS04IGFuaW1hdGUtc2NhbGUtaW4gb3ZlcmZsb3cteS1hdXRvIG1heC1oLVs5MHZoXSBzY3JvbGxiYXItaGlkZVxcXCI+XFxuICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9e29uQ2xvc2V9IGNsYXNzTmFtZT1cXFwiYWJzb2x1dGUgdG9wLTYgbGVmdC02IHRleHQtZ3JheS01MDAgaG92ZXI6dGV4dC13aGl0ZVxcXCI+PFggc2l6ZT17MjR9Lz48L2J1dHRvbj5cXG4gICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJ0ZXh0LWNlbnRlciBzcGFjZS15LTRcXFwiPlxcbiAgICAgICAgICAgPGltZyBzcmM9e0xPR09fVVJMfSByZWZlcnJlclBvbGljeT1cXFwibm8tcmVmZXJyZXJcXFwiIGNsYXNzTmFtZT1cXFwidy0yMCBoLTIwIG14LWF1dG8gcm91bmRlZC0yeGwgYm9yZGVyLTIgYm9yZGVyLXJlZC02MDAgZmlyZS1nbG93XFxcIiAvPlxcbiAgICAgICAgICAgPGgyIGNsYXNzTmFtZT1cXFwidGV4dC0zeGwgZm9udC1ibGFjayB0ZXh0LXdoaXRlIGxvZ28tdGV4dC1nbG93IHVwcGVyY2FzZVxcXCI+e3QubG9naW5UaXRsZX08L2gyPlxcbiAgICAgICAgPC9kaXY+XFxuICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwic3BhY2UteS02XFxcIj5cXG4gICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGdhcC0yIHAtMSBiZy13aGl0ZS81IHJvdW5kZWQteGxcXFwiPlxcbiAgICAgICAgICAgICAgPGJ1dHRvbiBvbkNsaWNrPXsoKSA9PiBzZXRTaG93S2V5TG9naW4oZmFsc2UpfSBjbGFzc05hbWU9e2BmbGV4LTEgcHktMiByb3VuZGVkLWxnIHRleHQtWzEwcHhdIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHRyYW5zaXRpb24tYWxsICR7IXNob3dLZXlMb2dpbiA/ICdiZy1yZWQtNjAwIHRleHQtd2hpdGUnIDogJ3RleHQtZ3JheS01MDAnfWB9Pnt0LmpvaW5Vc308L2J1dHRvbj5cXG4gICAgICAgICAgICAgIDxidXR0b24gb25DbGljaz17KCkgPT4gc2V0U2hvd0tleUxvZ2luKHRydWUpfSBjbGFzc05hbWU9e2BmbGV4LTEgcHktMiByb3VuZGVkLWxnIHRleHQtWzEwcHhdIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHRyYW5zaXRpb24tYWxsICR7c2hvd0tleUxvZ2luID8gJ2JnLXJlZC02MDAgdGV4dC13aGl0ZScgOiAndGV4dC1ncmF5LTUwMCd9YH0+e3Qua2V5TG9naW59PC9idXR0b24+XFxuICAgICAgICAgICA8L2Rpdj5cXG5cXG4gICAgICAgICAgIHshc2hvd0tleUxvZ2luID8gKFxcbiAgICAgICAgICAgICA8PlxcbiAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJzcGFjZS15LTJcXFwiPlxcbiAgICAgICAgICAgICAgICAgIDxsYWJlbCBjbGFzc05hbWU9XFxcInRleHQtWzEwcHhdIGZvbnQtYmxhY2sgdGV4dC1ncmF5LTUwMCB1cHBlcmNhc2UgcHgtMlxcXCI+e3QueW91ck5hbWV9PC9sYWJlbD5cXG4gICAgICAgICAgICAgICAgICA8aW5wdXQgdmFsdWU9e25hbWV9IG9uQ2hhbmdlPXtlID0+IHNldE5hbWUoZS50YXJnZXQudmFsdWUpfSBjbGFzc05hbWU9XFxcInctZnVsbCBiZy13aGl0ZS81IGJvcmRlciBib3JkZXItd2hpdGUvMTAgcC00IHJvdW5kZWQtMnhsIHRleHQtd2hpdGUgb3V0bGluZS1ub25lIGZvY3VzOmJvcmRlci1yZWQtNjAwIHRyYW5zaXRpb24tYWxsIGZvbnQtYm9sZFxcXCIgLz5cXG4gICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICA8RmlsZUlucHV0IGxhYmVsPXt0LnVwbG9hZEltZ30gdmFsdWU9e3Bob3RvfSBvblZhbHVlQ2hhbmdlPXtzZXRQaG90b30gcGxhY2Vob2xkZXI9XFxcIlVSTFxcXCIgLz5cXG4gICAgICAgICAgICAgICBcXG4gICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwic3BhY2UteS00IHB0LTRcXFwiPlxcbiAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGl0ZW1zLWNlbnRlciBnYXAtMiB0ZXh0LXJlZC02MDBcXFwiPlxcbiAgICAgICAgICAgICAgICAgICAgIDxTaGllbGRBbGVydCBzaXplPXsxNn0vPlxcbiAgICAgICAgICAgICAgICAgICAgIDxzcGFuIGNsYXNzTmFtZT1cXFwidGV4dC1bMTBweF0gZm9udC1ibGFjayB1cHBlcmNhc2UgdHJhY2tpbmctd2lkZXN0XFxcIj57dC5zdWJzY3JpYmVOb3d9PC9zcGFuPlxcbiAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJncmlkIGdhcC0yXFxcIj5cXG4gICAgICAgICAgICAgICAgICAgICB7cGxhbnMubWFwKChwOiBhbnkpID0+IChcXG4gICAgICAgICAgICAgICAgICAgICAgICA8YnV0dG9uIGtleT17cC5pZH0gb25DbGljaz17KCkgPT4gc2V0UGxhblR5cGUocC5uYW1lKX0gY2xhc3NOYW1lPXtgcC00IHJvdW5kZWQteGwgYm9yZGVyIGZsZXgganVzdGlmeS1iZXR3ZWVuIGl0ZW1zLWNlbnRlciB0cmFuc2l0aW9uLWFsbCAke3BsYW5UeXBlID09PSBwLm5hbWUgPyAnYmctcmVkLTYwMCBib3JkZXItcmVkLTUwMCB0ZXh0LXdoaXRlJyA6ICdiZy13aGl0ZS81IGJvcmRlci13aGl0ZS8xMCB0ZXh0LWdyYXktNDAwJ31gfT5cXG4gICAgICAgICAgICAgICAgICAgICAgICAgICA8c3BhbiBjbGFzc05hbWU9XFxcImZvbnQtYmxhY2sgdGV4dC14c1xcXCI+e3AubmFtZX08L3NwYW4+XFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgPHNwYW4gY2xhc3NOYW1lPVxcXCJ0ZXh0LVsxMHB4XSBmb250LWJvbGQgb3BhY2l0eS02MFxcXCI+e3AucHJpY2V9IHt0LmxlfTwvc3Bhbj5cXG4gICAgICAgICAgICAgICAgICAgICAgICA8L2J1dHRvbj5cXG4gICAgICAgICAgICAgICAgICAgICApKX1cXG4gICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICA8L2Rpdj5cXG5cXG4gICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZmxleCBmbGV4LWNvbCBnYXAtMyBwdC02XFxcIj5cXG4gICAgICAgICAgICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9e3BsYW5UeXBlID8gaGFuZGxlUmVxdWVzdCA6IGhhbmRsZUxvZ2lufSBjbGFzc05hbWU9XFxcInctZnVsbCBiZy1yZWQtNjAwIHB5LTUgcm91bmRlZC1bMnJlbV0gZm9udC1ibGFjayB0ZXh0LXdoaXRlIHVwcGVyY2FzZSB0cmFja2luZy13aWRlc3Qgc2hhZG93LTJ4bCBzaGFkb3ctcmVkLTYwMC8yMCBhY3RpdmU6c2NhbGUtOTUgdHJhbnNpdGlvbi1hbGxcXFwiPlxcbiAgICAgICAgICAgICAgICAgICAgIHtwbGFuVHlwZSA/IHQuc3Vic2NyaWJlTm93IDogdC5lbnRlcldvcmxkfVxcbiAgICAgICAgICAgICAgICAgIDwvYnV0dG9uPlxcbiAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICA8Lz5cXG4gICAgICAgICAgICkgOiAoXFxuICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJzcGFjZS15LTYgcHktNFxcXCI+XFxuICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJzcGFjZS15LTJcXFwiPlxcbiAgICAgICAgICAgICAgICAgICA8bGFiZWwgY2xhc3NOYW1lPVxcXCJ0ZXh0LVsxMHB4XSBmb250LWJsYWNrIHRleHQtZ3JheS01MDAgdXBwZXJjYXNlIHB4LTJcXFwiPnt0LmxpbmtLZXl9PC9sYWJlbD5cXG4gICAgICAgICAgICAgICAgICAgPGlucHV0IHZhbHVlPXtpbnB1dEtleX0gb25DaGFuZ2U9e2UgPT4gc2V0SW5wdXRLZXkoZS50YXJnZXQudmFsdWUpfSBwbGFjZWhvbGRlcj17dC5lbnRlcktleX0gY2xhc3NOYW1lPVxcXCJ3LWZ1bGwgYmctd2hpdGUvNSBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIHAtNCByb3VuZGVkLTJ4bCB0ZXh0LXdoaXRlIG91dGxpbmUtbm9uZSBmb2N1czpib3JkZXItcmVkLTYwMCB0cmFuc2l0aW9uLWFsbCBmb250LWJvbGQgdGV4dC1jZW50ZXIgdHJhY2tpbmctd2lkZXN0XFxcIiAvPlxcbiAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgPGJ1dHRvbiBvbkNsaWNrPXtoYW5kbGVLZXlMb2dpbn0gY2xhc3NOYW1lPVxcXCJ3LWZ1bGwgYmctcmVkLTYwMCBweS01IHJvdW5kZWQtWzJyZW1dIGZvbnQtYmxhY2sgdGV4dC13aGl0ZSB1cHBlcmNhc2UgdHJhY2tpbmctd2lkZXN0IHNoYWRvdy0yeGwgc2hhZG93LXJlZC02MDAvMjAgYWN0aXZlOnNjYWxlLTk1IHRyYW5zaXRpb24tYWxsXFxcIj5cXG4gICAgICAgICAgICAgICAgICAge3QubG9naW5XaXRoS2V5fVxcbiAgICAgICAgICAgICAgICA8L2J1dHRvbj5cXG4gICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICApfVxcblxcbiAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImZsZXggZmxleC1jb2wgZ2FwLTNcXFwiPlxcbiAgICAgICAgICAgICAgPGJ1dHRvbiBvbkNsaWNrPXsoKSA9PiB3aW5kb3cub3BlbignaHR0cHM6Ly93YS5tZS8nLCAnX2JsYW5rJyl9IGNsYXNzTmFtZT1cXFwidy1mdWxsIHB5LTQgdGV4dC1ncmF5LTUwMCBmb250LWJsYWNrIHRleHQtWzEwcHhdIHVwcGVyY2FzZSBmbGV4IGl0ZW1zLWNlbnRlciBqdXN0aWZ5LWNlbnRlciBnYXAtMiBob3Zlcjp0ZXh0LXdoaXRlIHRyYW5zaXRpb24tYWxsXFxcIj5cXG4gICAgICAgICAgICAgICAgIDxQaG9uZUNhbGwgc2l6ZT17MTR9Lz4ge3QuY29udGFjdFVzfVxcbiAgICAgICAgICAgICAgPC9idXR0b24+XFxuICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgIDwvZGl2PlxcbiAgICAgIDwvZGl2PlxcbiAgICA8L2Rpdj5cXG4gICk7XFxufTtcXG5cXG5jb25zdCBDb21tZW50c1NlY3Rpb24gPSAoeyBtZWRpYUlkLCBtZWRpYVRpdGxlIH06IHsgbWVkaWFJZDogc3RyaW5nLCBtZWRpYVRpdGxlOiBzdHJpbmcgfSkgPT4ge1xcbiAgY29uc3QgeyB0LCB1c2VyLCBpc0FkbWluIH0gPSB1c2VDb250ZXh0KEFwcENvbnRleHQpO1xcbiAgY29uc3QgW2NvbW1lbnRzLCBzZXRDb21tZW50c10gPSB1c2VTdGF0ZTxDb21tZW50W10+KFtdKTtcXG4gIGNvbnN0IFt0ZXh0LCBzZXRUZXh0XSA9IHVzZVN0YXRlKFxcXCJcXFwiKTtcXG4gIGNvbnN0IFtpc1NlbmRpbmcsIHNldElzU2VuZGluZ10gPSB1c2VTdGF0ZShmYWxzZSk7XFxuXFxuICB1c2VFZmZlY3QoKCkgPT4ge1xcbiAgICBjb25zdCBxID0gcXVlcnkoY29sbGVjdGlvbihkYiwgJ2NvbW1lbnRzJyksIHdoZXJlKCdtZWRpYUlkJywgJz09JywgbWVkaWFJZCkpO1xcbiAgICByZXR1cm4gb25TbmFwc2hvdChxLCAocykgPT4ge1xcbiAgICAgIGNvbnN0IGZldGNoZWQgPSBzLmRvY3MubWFwKGQgPT4gKHsgaWQ6IGQuaWQsIC4uLmQuZGF0YSgpIH0gYXMgQ29tbWVudCkpO1xcbiAgICAgIHNldENvbW1lbnRzKGZldGNoZWQuc29ydCgoYSwgYikgPT4gYi50aW1lc3RhbXAgLSBhLnRpbWVzdGFtcCkpO1xcbiAgICB9KTtcXG4gIH0sIFttZWRpYUlkXSk7XFxuXFxuICBjb25zdCBhZGRDb21tZW50ID0gYXN5bmMgKCkgPT4ge1xcbiAgICBpZiAoIXRleHQudHJpbSgpIHx8ICF1c2VyIHx8IGlzU2VuZGluZykgcmV0dXJuO1xcbiAgICBzZXRJc1NlbmRpbmcodHJ1ZSk7XFxuICAgIHRyeSB7XFxuICAgICAgYXdhaXQgYWRkRG9jKGNvbGxlY3Rpb24oZGIsICdjb21tZW50cycpLCB7XFxuICAgICAgICBtZWRpYUlkLCBtZWRpYVRpdGxlLCB1c2VySWQ6IHVzZXIuaWQsIHVzZXJOYW1lOiB1c2VyLm5hbWUsIHVzZXJQaG90bzogdXNlci5waG90b1VybCxcXG4gICAgICAgIHRleHQsIHRpbWVzdGFtcDogRGF0ZS5ub3coKVxcbiAgICAgIH0pO1xcbiAgICAgIHNldFRleHQoXFxcIlxcXCIpO1xcbiAgICB9IGNhdGNoIChlcnJvcikge1xcbiAgICAgIGNvbnNvbGUuZXJyb3IoXFxcIkVycm9yIGFkZGluZyBjb21tZW50OlxcXCIsIGVycm9yKTtcXG4gICAgICBhbGVydChcXFwi2K3Yr9irINiu2LfYoyDYo9ir2YbYp9ihINil2LbYp9mB2Kkg2KfZhNiq2LnZhNmK2YIuXFxcIik7XFxuICAgIH0gZmluYWxseSB7XFxuICAgICAgc2V0SXNTZW5kaW5nKGZhbHNlKTtcXG4gICAgfVxcbiAgfTtcXG5cXG4gIGNvbnN0IGRlbGV0ZUNvbW1lbnQgPSBhc3luYyAoaWQ6IHN0cmluZykgPT4ge1xcbiAgICBpZiAod2luZG93LmNvbmZpcm0oXFxcItit2LDZgSDYp9mE2KrYudmE2YrZgtifXFxcIikpIGF3YWl0IGRlbGV0ZURvYyhkb2MoZGIsICdjb21tZW50cycsIGlkKSk7XFxuICB9O1xcblxcbiAgY29uc3QgcmVwbHlDb21tZW50ID0gYXN5bmMgKGlkOiBzdHJpbmcpID0+IHtcXG4gICAgY29uc3QgciA9IHByb21wdChcXFwi2KfZg9iq2Kgg2KfZhNix2K86XFxcIik7XFxuICAgIGlmIChyKSBhd2FpdCB1cGRhdGVEb2MoZG9jKGRiLCAnY29tbWVudHMnLCBpZCksIHsgcmVwbHlUZXh0OiByIH0pO1xcbiAgfTtcXG5cXG4gIHJldHVybiAoXFxuICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJzcGFjZS15LTEwIHNtOnNwYWNlLXktMTYgYW5pbWF0ZS1mYWRlLWluXFxcIj5cXG4gICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImZsZXggaXRlbXMtY2VudGVyIGdhcC00XFxcIj5cXG4gICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInctMS41IGgtMTAgYmctcmVkLTYwMCByb3VuZGVkLWZ1bGxcXFwiPjwvZGl2PlxcbiAgICAgICAgICA8aDMgY2xhc3NOYW1lPVxcXCJ0ZXh0LXhsIHNtOnRleHQtNHhsIGZvbnQtYmxhY2sgdGV4dC13aGl0ZSB1cHBlcmNhc2VcXFwiPnt0LmNvbW1lbnRzfTwvaDM+XFxuICAgICAgIDwvZGl2PlxcbiAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiYmctd2hpdGUvWzAuMDJdIHAtNCBzbTpwLTEyIHJvdW5kZWQtWzJyZW1dIHNtOnJvdW5kZWQtWzRyZW1dIGJvcmRlciBib3JkZXItd2hpdGUvNSBzcGFjZS15LThcXFwiPlxcbiAgICAgICAgICB7IXVzZXIgPyAoXFxuICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInAtNCBiZy1yZWQtNjAwLzEwIGJvcmRlciBib3JkZXItcmVkLTYwMC8yMCByb3VuZGVkLTJ4bCB0ZXh0LWNlbnRlclxcXCI+XFxuICAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJ0ZXh0LXJlZC01MDAgZm9udC1ibGFjayB1cHBlcmNhc2UgdGV4dC1bMTBweF1cXFwiPnt0LmxvZ2luUHJvbXB0fTwvcD5cXG4gICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgKSA6IChcXG4gICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZmxleCBnYXAtNCBpdGVtcy1jZW50ZXIgYmctYmxhY2svNDAgcC0yIHNtOnAtNCByb3VuZGVkLTJ4bCBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIGZvY3VzLXdpdGhpbjpib3JkZXItcmVkLTYwMCB0cmFuc2l0aW9uLWFsbFxcXCI+XFxuICAgICAgICAgICAgICAgPGlucHV0IHZhbHVlPXt0ZXh0fSBvbkNoYW5nZT17ZSA9PiBzZXRUZXh0KGUudGFyZ2V0LnZhbHVlKX0gZGlzYWJsZWQ9e2lzU2VuZGluZ30gcGxhY2Vob2xkZXI9e3Qud3JpdGVDb21tZW50fSBjbGFzc05hbWU9XFxcImZsZXgtMSBiZy10cmFuc3BhcmVudCBib3JkZXItbm9uZSBvdXRsaW5lLW5vbmUgdGV4dC14cyBzbTp0ZXh0LWxnIHRleHQtd2hpdGUgZGlzYWJsZWQ6b3BhY2l0eS01MFxcXCIgLz5cXG4gICAgICAgICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9e2FkZENvbW1lbnR9IGRpc2FibGVkPXtpc1NlbmRpbmd9IGNsYXNzTmFtZT1cXFwiYmctcmVkLTYwMCBwLTIgc206cC00IHJvdW5kZWQteGwgc2hhZG93LWxnIGFjdGl2ZTpzY2FsZS05NSB0cmFuc2l0aW9uLWFsbCBkaXNhYmxlZDpvcGFjaXR5LTUwIGRpc2FibGVkOnNjYWxlLTEwMFxcXCI+XFxuICAgICAgICAgICAgICAgICAge2lzU2VuZGluZyA/IDxkaXYgY2xhc3NOYW1lPVxcXCJ3LTUgaC01IGJvcmRlci0yIGJvcmRlci13aGl0ZS8zMCBib3JkZXItdC13aGl0ZSByb3VuZGVkLWZ1bGwgYW5pbWF0ZS1zcGluXFxcIj48L2Rpdj4gOiA8U2VuZCBzaXplPXsxOH0gY2xhc3NOYW1lPVxcXCJ0ZXh0LXdoaXRlXFxcIi8+fVxcbiAgICAgICAgICAgICAgIDwvYnV0dG9uPlxcbiAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICApfVxcbiAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwic3BhY2UteS02IHNtOnNwYWNlLXktMTBcXFwiPlxcbiAgICAgICAgICAgICB7Y29tbWVudHMubGVuZ3RoID09PSAwID8gKFxcbiAgICAgICAgICAgICAgICA8cCBjbGFzc05hbWU9XFxcInRleHQtY2VudGVyIHRleHQtZ3JheS02MDAgZm9udC1ibGFjayB1cHBlcmNhc2UgdGV4dC1bMTBweF1cXFwiPtmD2YYg2KPZiNmEINmF2YYg2YrYudmE2YIg2YPYudmF2YTYp9mCPC9wPlxcbiAgICAgICAgICAgICApIDogY29tbWVudHMubWFwKGMgPT4gKFxcbiAgICAgICAgICAgICAgICA8ZGl2IGtleT17Yy5pZH0gY2xhc3NOYW1lPVxcXCJzcGFjZS15LTQgZ3JvdXAgYW5pbWF0ZS1mYWRlLWluIGJvcmRlci1yIGJvcmRlci13aGl0ZS81IHByLTRcXFwiPlxcbiAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZmxleCBqdXN0aWZ5LWJldHdlZW4gaXRlbXMtc3RhcnRcXFwiPlxcbiAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZmxleCBnYXAtNCBpdGVtcy1jZW50ZXJcXFwiPlxcbiAgICAgICAgICAgICAgICAgICAgICAgICA8aW1nIHNyYz17Yy51c2VyUGhvdG99IGNsYXNzTmFtZT1cXFwidy0xMCBoLTEwIHNtOnctMTYgc206aC0xNiByb3VuZGVkLXhsIGJvcmRlciBib3JkZXItd2hpdGUvMTAgb2JqZWN0LWNvdmVyXFxcIiAvPlxcbiAgICAgICAgICAgICAgICAgICAgICAgICA8ZGl2PlxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8aDQgY2xhc3NOYW1lPVxcXCJmb250LWJsYWNrIHRleHQtd2hpdGUgdGV4dC14cyBzbTp0ZXh0LXhsXFxcIj57Yy51c2VyTmFtZX08L2g0PlxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8cCBjbGFzc05hbWU9XFxcInRleHQtWzdweF0gc206dGV4dC1bMTBweF0gdGV4dC1ncmF5LTYwMCBmb250LWJsYWNrIHVwcGVyY2FzZVxcXCI+e25ldyBEYXRlKGMudGltZXN0YW1wKS50b0xvY2FsZURhdGVTdHJpbmcoKX08L3A+XFxuICAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgICAgICAgeyhpc0FkbWluIHx8IGMudXNlcklkID09PSB1c2VyPy5pZCkgJiYgKFxcbiAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGdhcC0yXFxcIj5cXG4gICAgICAgICAgICAgICAgICAgICAgICAgICB7aXNBZG1pbiAmJiA8YnV0dG9uIG9uQ2xpY2s9eygpID0+IHJlcGx5Q29tbWVudChjLmlkKX0gY2xhc3NOYW1lPVxcXCJwLTIgdGV4dC1ibHVlLTUwMCBob3ZlcjpiZy1ibHVlLTUwMC8xMCByb3VuZGVkLWxnXFxcIj48UmVwbHkgc2l6ZT17MTZ9Lz48L2J1dHRvbj59XFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgPGJ1dHRvbiBvbkNsaWNrPXsoKSA9PiBkZWxldGVDb21tZW50KGMuaWQpfSBjbGFzc05hbWU9XFxcInAtMiB0ZXh0LXJlZC01MDAgaG92ZXI6YmctcmVkLTUwMC8xMCByb3VuZGVkLWxnXFxcIj48VHJhc2gyIHNpemU9ezE2fS8+PC9idXR0b24+XFxuICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAgICAgICAgICl9XFxuICAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICAgICA8cCBjbGFzc05hbWU9XFxcInRleHQtZ3JheS0zMDAgdGV4dC14cyBzbTp0ZXh0LWxnIGxlYWRpbmctcmVsYXhlZFxcXCI+e2MudGV4dH08L3A+XFxuICAgICAgICAgICAgICAgICAgIHtjLnJlcGx5VGV4dCAmJiAoXFxuICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJiZy1yZWQtNjAwLzUgYm9yZGVyLXItNCBib3JkZXItcmVkLTYwMCBwLTQgc206cC04IHJvdW5kZWQtMnhsIG1yLTQgc206bXItMTIgc3BhY2UteS0yXFxcIj5cXG4gICAgICAgICAgICAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJ0ZXh0LVs4cHhdIHNtOnRleHQteHMgZm9udC1ibGFjayB0ZXh0LXJlZC02MDAgdXBwZXJjYXNlIGZsZXggaXRlbXMtY2VudGVyIGdhcC0yXFxcIj48U2hpZWxkQ2hlY2sgc2l6ZT17MTJ9Lz4ge3QuYWRtaW5SYW5rfTwvcD5cXG4gICAgICAgICAgICAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJ0ZXh0LXdoaXRlIHRleHQteHMgc206dGV4dC1sZyBpdGFsaWNcXFwiPlxcXCJ7Yy5yZXBseVRleHR9XFxcIjwvcD5cXG4gICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAgICAgICl9XFxuICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICApKX1cXG4gICAgICAgICAgPC9kaXY+XFxuICAgICAgIDwvZGl2PlxcbiAgICA8L2Rpdj5cXG4gICk7XFxufTtcXG5cXG5jb25zdCBTZWxlY3RlZE1lZGlhID0gKCkgPT4ge1xcbiAgY29uc3QgeyB0LCBzZWxlY3RlZE1lZGlhLCBzZXRTZWxlY3RlZE1lZGlhLCB1c2VyLCBpc0FkbWluLCBzZXRWaWV3IH0gPSB1c2VDb250ZXh0KEFwcENvbnRleHQpO1xcbiAgaWYgKCFzZWxlY3RlZE1lZGlhKSByZXR1cm4gbnVsbDtcXG5cXG4gIHJldHVybiAoXFxuICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmaXhlZCBpbnNldC0wIHotWzEwMDBdIGJnLWJsYWNrLzk1IGJhY2tkcm9wLWJsdXItM3hsIG92ZXJmbG93LXktYXV0byBhbmltYXRlLWZhZGUtaW4gc2Nyb2xsYmFyLWhpZGVcXFwiPlxcbiAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJtYXgtdy03eGwgbXgtYXV0byBtaW4taC1zY3JlZW4gcC0zIHNtOnAtMjAgcmVsYXRpdmVcXFwiPlxcbiAgICAgICAgPGJ1dHRvbiBvbkNsaWNrPXsoKSA9PiBzZXRTZWxlY3RlZE1lZGlhKG51bGwpfSBjbGFzc05hbWU9XFxcImZpeGVkIHRvcC00IGxlZnQtNCBzbTp0b3AtMTYgc206bGVmdC0xNiBiZy1ibGFjay82MCBwLTIuNSBzbTpwLTYgcm91bmRlZC1mdWxsIGJvcmRlciBib3JkZXItd2hpdGUvMTAgdGV4dC13aGl0ZSB6LVsxMDEwXSBob3ZlcjpiZy1yZWQtNjAwIHRyYW5zaXRpb24tYWxsIHNoYWRvdy0yeGwgYWN0aXZlOnNjYWxlLTkwXFxcIj48WCBzaXplPXsyMH0vPjwvYnV0dG9uPlxcbiAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInNwYWNlLXktOCBzbTpzcGFjZS15LTE2XFxcIj5cXG4gICAgICAgICAgIHtzZWxlY3RlZE1lZGlhLmNhdGVnb3J5ID09PSAnc3VwZXInICYmICF1c2VyPy5pc1N1YnNjcmliZWQgJiYgIWlzQWRtaW4gPyAoXFxuICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJ3LWZ1bGwgaC1bNjB2aF0gZmxleCBmbGV4LWNvbCBpdGVtcy1jZW50ZXIganVzdGlmeS1jZW50ZXIgYmctYmxhY2svNjAgYmFja2Ryb3AtYmx1ci0zeGwgcm91bmRlZC1bNHJlbV0gYm9yZGVyLTIgYm9yZGVyLWRhc2hlZCBib3JkZXItcmVkLTYwMC8zMCBzcGFjZS15LTYgcC0xMCB0ZXh0LWNlbnRlclxcXCI+XFxuICAgICAgICAgICAgICAgIDxMb2NrIHNpemU9ezgwfSBjbGFzc05hbWU9XFxcInRleHQtcmVkLTYwMCBhbmltYXRlLWJvdW5jZVxcXCIgLz5cXG4gICAgICAgICAgICAgICAgPGgyIGNsYXNzTmFtZT1cXFwidGV4dC0zeGwgc206dGV4dC01eGwgZm9udC1ibGFjayB0ZXh0LXdoaXRlIHVwcGVyY2FzZVxcXCI+e3QubG9naW5Qcm9tcHR9PC9oMj5cXG4gICAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJ0ZXh0LWdyYXktNDAwIG1heC13LW1kXFxcIj57dC5zdWJzY3JpYmVQcm9tcHR9PC9wPlxcbiAgICAgICAgICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9eygpID0+IHsgc2V0U2VsZWN0ZWRNZWRpYShudWxsKTsgc2V0Vmlldygnc3VwZXItZ2lhbnQnKTsgfX0gY2xhc3NOYW1lPVxcXCJiZy1yZWQtNjAwIHB4LTEwIHB5LTQgcm91bmRlZC0yeGwgZm9udC1ibGFjayB0ZXh0LXdoaXRlIHVwcGVyY2FzZSBzaGFkb3ctMnhsIHNoYWRvdy1yZWQtNjAwLzQwIGhvdmVyOnNjYWxlLTEwNSB0cmFuc2l0aW9uLWFsbFxcXCI+XFxuICAgICAgICAgICAgICAgICAgIHt0LnN1YnNjcmliZU5vd31cXG4gICAgICAgICAgICAgICAgPC9idXR0b24+XFxuICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgKSA6IChcXG4gICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInctZnVsbCBoLVs0NXZoXSBzbTpoLVs4MHZoXSByb3VuZGVkLTJ4bCBzbTpyb3VuZGVkLVs0cmVtXSBvdmVyZmxvdy1oaWRkZW4gYm9yZGVyLTIgYm9yZGVyLXJlZC02MDAvMzAgc2hhZG93LVswXzBfNTBweF9yZ2JhKDIzOSw2OCw2OCwwLjIpXSBiZy1ibGFjayByZWxhdGl2ZSBncm91cCBtdC0xMCBzbTptdC0wXFxcIj5cXG4gICAgICAgICAgICAgICAgeyAoc2VsZWN0ZWRNZWRpYS52aWRlb1VybCB8fCBzZWxlY3RlZE1lZGlhLmJvb2tVcmwpPy5zdGFydHNXaXRoKCdkYXRhOnZpZGVvJykgfHwgKHNlbGVjdGVkTWVkaWEudmlkZW9VcmwgfHwgc2VsZWN0ZWRNZWRpYS5ib29rVXJsKT8ubWF0Y2goL1xcXFwuKG1wNHx3ZWJtfG9nZykkL2kpID8gKFxcbiAgICAgICAgICAgICAgICAgICAgPHZpZGVvIHNyYz17c2VsZWN0ZWRNZWRpYS52aWRlb1VybCB8fCBzZWxlY3RlZE1lZGlhLmJvb2tVcmx9IGNvbnRyb2xzIGNsYXNzTmFtZT1cXFwidy1mdWxsIGgtZnVsbCBvYmplY3QtY29udGFpblxcXCIgLz5cXG4gICAgICAgICAgICAgICAgKSA6IChcXG4gICAgICAgICAgICAgICAgICAgIDxpZnJhbWUgc3JjPXtmb3JtYXRFbWJlZFVybChzZWxlY3RlZE1lZGlhLnZpZGVvVXJsIHx8IHNlbGVjdGVkTWVkaWEuYm9va1VybCl9IGNsYXNzTmFtZT1cXFwidy1mdWxsIGgtZnVsbCBib3JkZXItbm9uZVxcXCIgYWxsb3dGdWxsU2NyZWVuIGxvYWRpbmc9XFxcImxhenlcXFwiIHRpdGxlPXtzZWxlY3RlZE1lZGlhLnRpdGxlfSBhbGxvdz1cXFwiYWNjZWxlcm9tZXRlcjsgYXV0b3BsYXk7IGNsaXBib2FyZC13cml0ZTsgZW5jcnlwdGVkLW1lZGlhOyBneXJvc2NvcGU7IHBpY3R1cmUtaW4tcGljdHVyZTsgd2ViLXNoYXJlOyBmdWxsc2NyZWVuXFxcIj48L2lmcmFtZT5cXG4gICAgICAgICAgICAgICAgKX1cXG4gICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICApfVxcbiAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImJnLXdoaXRlL1swLjAyXSBiYWNrZHJvcC1ibHVyLTN4bCBwLTUgc206cC0xNiByb3VuZGVkLVsxLjVyZW1dIHNtOnJvdW5kZWQtWzVyZW1dIGJvcmRlciBib3JkZXItd2hpdGUvNSBzcGFjZS15LTYgc206c3BhY2UteS0xMCBzaGFkb3ctMnhsXFxcIj5cXG4gICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGZsZXgtY29sIGxnOmZsZXgtcm93IGp1c3RpZnktYmV0d2VlbiBpdGVtcy1zdGFydCBnYXAtNCBzbTpnYXAtOFxcXCI+XFxuICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwic3BhY2UteS0yIHNtOnNwYWNlLXktMyBmbGV4LTEgdGV4dC1yaWdodFxcXCI+XFxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZmxleCBmbGV4LXdyYXAgaXRlbXMtY2VudGVyIGdhcC0yIHNtOmdhcC0zXFxcIj5cXG4gICAgICAgICAgICAgICAgICAgICAgIDxoMiBjbGFzc05hbWU9XFxcInRleHQteGwgc206dGV4dC03eGwgZm9udC1ibGFjayB0ZXh0LXdoaXRlIGxvZ28tdGV4dC1nbG93IGxlYWRpbmctdGlnaHQgYnJlYWstd29yZHNcXFwiPntzZWxlY3RlZE1lZGlhLnRpdGxlfTwvaDI+XFxuICAgICAgICAgICAgICAgICAgICAgICA8c3BhbiBjbGFzc05hbWU9XFxcImJnLXJlZC02MDAvMTAgYm9yZGVyIGJvcmRlci1yZWQtNjAwIHRleHQtcmVkLTYwMCBweC0yIHB5LTAuNSByb3VuZGVkLWZ1bGwgdGV4dC1bN3B4XSBzbTp0ZXh0LXhzIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHRyYWNraW5nLVswLjFlbV0gc2hhZG93LWxnIHNocmluay0wXFxcIj57c2VsZWN0ZWRNZWRpYS5jYXRlZ29yeSA9PT0gJ3N1cGVyJyA/IHQuZWxpdGUgOiB0LmZyZWV9PC9zcGFuPlxcbiAgICAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZmxleCBmbGV4LXdyYXAgaXRlbXMtY2VudGVyIGdhcC0zIG10LTRcXFwiPlxcbiAgICAgICAgICAgICAgICAgICAgICAge3NlbGVjdGVkTWVkaWEuYWxsb3dEb3dubG9hZCAmJiAoXFxuICAgICAgICAgICAgICAgICAgICAgICAgIDxidXR0b24gb25DbGljaz17KCkgPT4gd2luZG93Lm9wZW4oc2VsZWN0ZWRNZWRpYS52aWRlb1VybCB8fCBzZWxlY3RlZE1lZGlhLmJvb2tVcmwsICdfYmxhbmsnKX0gY2xhc3NOYW1lPVxcXCJiZy13aGl0ZS81IGhvdmVyOmJnLXdoaXRlLzEwIHRleHQtd2hpdGUgcHgtNiBweS0zIHJvdW5kZWQtMnhsIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHRleHQtWzEwcHhdIGJvcmRlciBib3JkZXItd2hpdGUvMTAgdHJhbnNpdGlvbi1hbGwgZmxleCBpdGVtcy1jZW50ZXIganVzdGlmeS1jZW50ZXIgZ2FwLTJcXFwiPlxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgIDxEb3dubG9hZCBzaXplPXsxNn0gLz4ge3QuZG93bmxvYWR9XFxuICAgICAgICAgICAgICAgICAgICAgICAgIDwvYnV0dG9uPlxcbiAgICAgICAgICAgICAgICAgICAgICAgKX1cXG4gICAgICAgICAgICAgICAgICAgICAgIDxidXR0b24gb25DbGljaz17KCkgPT4ge1xcbiAgICAgICAgICAgICAgICAgICAgICAgICBuYXZpZ2F0b3IuY2xpcGJvYXJkLndyaXRlVGV4dCh3aW5kb3cubG9jYXRpb24uaHJlZik7XFxuICAgICAgICAgICAgICAgICAgICAgICAgIGFsZXJ0KHQua2V5Q29waWVkKTtcXG4gICAgICAgICAgICAgICAgICAgICAgIH19IGNsYXNzTmFtZT1cXFwiYmctcmVkLTYwMCB0ZXh0LXdoaXRlIHB4LTYgcHktMyByb3VuZGVkLTJ4bCBmb250LWJsYWNrIHVwcGVyY2FzZSB0ZXh0LVsxMHB4XSBzaGFkb3ctbGcgc2hhZG93LXJlZC02MDAvMjAgaG92ZXI6c2NhbGUtMTA1IHRyYW5zaXRpb24tYWxsIGZsZXggaXRlbXMtY2VudGVyIGp1c3RpZnktY2VudGVyIGdhcC0yXFxcIj5cXG4gICAgICAgICAgICAgICAgICAgICAgICAgPFNoYXJlMiBzaXplPXsxNn0gLz4ge3Quc2hhcmV9XFxuICAgICAgICAgICAgICAgICAgICAgICA8L2J1dHRvbj5cXG4gICAgICAgICAgICAgICAgICAgICAgIHtzZWxlY3RlZE1lZGlhLnNvdXJjZVVybCAmJiAoXFxuICAgICAgICAgICAgICAgICAgICAgICAgIDxidXR0b24gb25DbGljaz17KCkgPT4gd2luZG93Lm9wZW4oc2VsZWN0ZWRNZWRpYS5zb3VyY2VVcmwsICdfYmxhbmsnKX0gY2xhc3NOYW1lPVxcXCJiZy13aGl0ZS81IHRleHQtd2hpdGUgcHgtNiBweS0zIHJvdW5kZWQtMnhsIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHRleHQtWzEwcHhdIGJvcmRlciBib3JkZXItd2hpdGUvMTAgdHJhbnNpdGlvbi1hbGwgZmxleCBpdGVtcy1jZW50ZXIganVzdGlmeS1jZW50ZXIgZ2FwLTJcXFwiPlxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8RXh0ZXJuYWxMaW5rIHNpemU9ezE2fS8+IHt0LnZpZXdGcm9tU291cmNlfVxcbiAgICAgICAgICAgICAgICAgICAgICAgICA8L2J1dHRvbj5cXG4gICAgICAgICAgICAgICAgICAgICAgICl9XFxuICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwic3BhY2UteS00IHNtOnNwYWNlLXktNiB0ZXh0LXJpZ2h0XFxcIj5cXG4gICAgICAgICAgICAgICAgIDxwIGNsYXNzTmFtZT1cXFwidGV4dC1ncmF5LTMwMCBsZWFkaW5nLXJlbGF4ZWQgdGV4dC1bMTFweF0gc206dGV4dC0yeGwgZm9udC1tZWRpdW0gbWF4LXctNnhsIGJyZWFrLXdvcmRzIHRleHQtanVzdGlmeVxcXCI+e3NlbGVjdGVkTWVkaWEuZGVzY3JpcHRpb259PC9wPlxcbiAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgIDxDb21tZW50c1NlY3Rpb24gbWVkaWFJZD17c2VsZWN0ZWRNZWRpYS5pZH0gbWVkaWFUaXRsZT17c2VsZWN0ZWRNZWRpYS50aXRsZX0gLz5cXG4gICAgICAgIDwvZGl2PlxcbiAgICAgIDwvZGl2PlxcbiAgICA8L2Rpdj5cXG4gICk7XFxufTtcXG5cXG5jb25zdCBBcHBDb250ZW50ID0gKCkgPT4ge1xcbiAgY29uc3QgY29udGV4dCA9IHVzZUNvbnRleHQoQXBwQ29udGV4dCk7XFxuICBjb25zdCB7IHQsIGN1cnJlbnRWaWV3LCBsb2FkaW5nLCBzZWxlY3RlZE1lZGlhLCBzZXRTZWxlY3RlZE1lZGlhLCB1c2VyLCBpc0FkbWluLCBzZXRWaWV3LCB2aWRlb3MsIGJvb2tzLCBwbGFucywgbm90aWZpY2F0aW9ucywgaXNMb2dnZWQsIHNldFNob3dMb2dpbiwgc2hvd0xvZ2luLCBsYW5ndWFnZSwgc2V0TGFuZ3VhZ2UsIHBvc3RzLCBpc01lbnVPcGVuLCBzZXRJc01lbnVPcGVuLCByZW1haW5pbmdNcywgY29va2llQWNjZXB0ZWQsIHNldENvb2tpZUFjY2VwdGVkLCBzZWFzb25zIH0gPSBjb250ZXh0O1xcbiAgY29uc3QgW3NlbGVjdGVkUG9zdCwgc2V0U2VsZWN0ZWRQb3N0XSA9IHVzZVN0YXRlPFBvc3QgfCBudWxsPihudWxsKTtcXG5cXG4gIGlmIChsb2FkaW5nKSByZXR1cm4gKFxcbiAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiaC1zY3JlZW4gZmxleCBmbGV4LWNvbCBpdGVtcy1jZW50ZXIganVzdGlmeS1jZW50ZXIgYmctYmxhY2tcXFwiPlxcbiAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwicmVsYXRpdmVcXFwiPlxcbiAgICAgICAgICA8aW1nIHNyYz17TE9HT19VUkx9IHJlZmVycmVyUG9saWN5PVxcXCJuby1yZWZlcnJlclxcXCIgY2xhc3NOYW1lPVxcXCJ3LTI0IGgtMjQgc206dy0zMiBzbTpoLTMyIHJvdW5kZWQtZnVsbCBib3JkZXItNCBib3JkZXItcmVkLTYwMCBhbmltYXRlLXB1bHNlIGZpcmUtZ2xvd1xcXCIgLz5cXG4gICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImFic29sdXRlIGluc2V0LTAgYm9yZGVyLTggYm9yZGVyLXRyYW5zcGFyZW50IGJvcmRlci10LXJlZC02MDAgcm91bmRlZC1mdWxsIGFuaW1hdGUtc3BpblxcXCI+PC9kaXY+XFxuICAgICAgIDwvZGl2PlxcbiAgICAgICA8aDEgY2xhc3NOYW1lPVxcXCJtdC04IHRleHQtMnhsIHNtOnRleHQtNHhsIGZvbnQtYmxhY2sgdGV4dC1yZWQtNjAwIHVwcGVyY2FzZSB0cmFja2luZy13aWRlc3QgbG9nby10ZXh0LWdsb3cgYW5pbWF0ZS1ib3VuY2VcXFwiPkFuaW1lNEdpYW50PC9oMT5cXG4gICAgPC9kaXY+XFxuICApO1xcblxcbiAgcmV0dXJuIChcXG4gICAgPGRpdiBjbGFzc05hbWU9XFxcIm1pbi1oLXNjcmVlbiBzZWxlY3Rpb246YmctcmVkLTYwMCBuby1zZWxlY3QgcGItMzIgb3ZlcmZsb3cteC1oaWRkZW4gYmctWyMwNTA1MDVdXFxcIiBkaXI9e3QuZGlyfT5cXG4gICAgICA8aGVhZGVyIGNsYXNzTmFtZT1cXFwiZml4ZWQgdG9wLTAgbGVmdC0wIHJpZ2h0LTAgei1bNDAwXSBweC0zIHNtOnB4LTEyIHB5LTMgZmxleCBpdGVtcy1jZW50ZXIganVzdGlmeS1iZXR3ZWVuIGJnLWJsYWNrLzcwIGJhY2tkcm9wLWJsdXItM3hsIGJvcmRlci1iIGJvcmRlci13aGl0ZS81XFxcIj5cXG4gICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGl0ZW1zLWNlbnRlciBnYXAtMiBzbTpnYXAtM1xcXCI+XFxuICAgICAgICAgICA8aW1nIHNyYz17dXNlcj8ucGhvdG9VcmwgfHwgTE9HT19VUkx9IGNsYXNzTmFtZT1cXFwidy04IGgtOCBzbTp3LTEwIHNtOmgtMTAgcm91bmRlZC1sZyBib3JkZXIgYm9yZGVyLXdoaXRlLzEwIGN1cnNvci1wb2ludGVyXFxcIiBvbkNsaWNrPXsoKSA9PiBzZXRJc01lbnVPcGVuKHRydWUpfSAvPlxcbiAgICAgICAgICAgPGJ1dHRvbiBvbkNsaWNrPXsoKSA9PiBzZXRWaWV3KCdwcm9maWxlJyl9IGNsYXNzTmFtZT17YHctOCBoLTggc206dy0xMCBzbTpoLTEwIHJvdW5kZWQtbGcgZmxleCBpdGVtcy1jZW50ZXIganVzdGlmeS1jZW50ZXIgJHtjdXJyZW50VmlldyA9PT0gJ3Byb2ZpbGUnID8gJ3RleHQtcmVkLTYwMCBiZy1yZWQtNjAwLzEwJyA6ICdiZy13aGl0ZS81IHRleHQtZ3JheS00MDAnfWB9PlxcbiAgICAgICAgICAgICAgPFVzZXJDaXJjbGUgc2l6ZT17MjB9IC8+XFxuICAgICAgICAgICA8L2J1dHRvbj5cXG4gICAgICAgICAgIDxidXR0b24gb25DbGljaz17KCkgPT4gc2V0TGFuZ3VhZ2UobGFuZ3VhZ2UgPT09ICdhcicgPyAnZW4nIDogJ2FyJyl9IGNsYXNzTmFtZT1cXFwiYmctd2hpdGUvNSB3LTggaC04IHNtOnctMTAgc206aC0xMCByb3VuZGVkLWxnIGZsZXggaXRlbXMtY2VudGVyIGp1c3RpZnktY2VudGVyIHRleHQtWzhweF0gZm9udC1ibGFjayB0ZXh0LWdyYXktNDAwXFxcIj5BUi9FTjwvYnV0dG9uPlxcbiAgICAgICAgICAge2lzQWRtaW4gJiYgPGJ1dHRvbiBvbkNsaWNrPXsoKSA9PiBzZXRWaWV3KCdhZG1pbicpfSBjbGFzc05hbWU9e2B3LTggaC04IHNtOnctMTAgc206aC0xMCByb3VuZGVkLWxnIGZsZXggaXRlbXMtY2VudGVyIGp1c3RpZnktY2VudGVyICR7Y3VycmVudFZpZXcgPT09ICdhZG1pbicgPyAnYmctcmVkLTYwMCB0ZXh0LXdoaXRlJyA6ICdiZy13aGl0ZS81IHRleHQtZ3JheS00MDAnfWB9PjxTZXR0aW5ncyBzaXplPXsxNn0vPjwvYnV0dG9uPn1cXG4gICAgICAgICAgIHshaXNMb2dnZWQgJiYgKFxcbiAgICAgICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9eygpID0+IHNldFNob3dMb2dpbih0cnVlKX0gY2xhc3NOYW1lPVxcXCJiZy1yZWQtNjAwIHB4LTMgcHktMS41IHJvdW5kZWQtbGcgZmxleCBpdGVtcy1jZW50ZXIgZ2FwLTEgZm9udC1ibGFjayB0ZXh0LVs4cHhdIHNtOnRleHQteHMgdXBwZXJjYXNlIGhvdmVyOnNjYWxlLTEwNSBhY3RpdmU6c2NhbGUtOTUgdHJhbnNpdGlvbi1hbGwgc2hhZG93LXhsIHNoYWRvdy1yZWQtNjAwLzMwIHRleHQtd2hpdGVcXFwiPlxcbiAgICAgICAgICAgICAgICA8VXNlclBsdXMgc2l6ZT17MTJ9Lz4gPHNwYW4gY2xhc3NOYW1lPVxcXCJoaWRkZW4geHM6aW5saW5lXFxcIj57dC5qb2luVXN9PC9zcGFuPlxcbiAgICAgICAgICAgICA8L2J1dHRvbj5cXG4gICAgICAgICAgICl9XFxuICAgICAgICAgICA8YnV0dG9uIG9uQ2xpY2s9eygpID0+IHNldFZpZXcoJ25vdGlmaWNhdGlvbnMnKX0gY2xhc3NOYW1lPXtgYmctd2hpdGUvNSB3LTggaC04IHNtOnctMTAgc206aC0xMCByb3VuZGVkLWxnIGZsZXggaXRlbXMtY2VudGVyIGp1c3RpZnktY2VudGVyICR7Y3VycmVudFZpZXcgPT09ICdub3RpZmljYXRpb25zJyA/ICd0ZXh0LXJlZC02MDAnIDogJ3RleHQtZ3JheS00MDAnfWB9PlxcbiAgICAgICAgICAgICAgPEJlbGwgc2l6ZT17MTZ9IC8+XFxuICAgICAgICAgICA8L2J1dHRvbj5cXG4gICAgICAgICAgIDxidXR0b24gb25DbGljaz17KCkgPT4gc2V0Vmlldygnc2VhcmNoJyl9IGNsYXNzTmFtZT17YGJnLXdoaXRlLzUgdy04IGgtOCBzbTp3LTEwIHNtOmgtMTAgcm91bmRlZC1sZyBmbGV4IGl0ZW1zLWNlbnRlciBqdXN0aWZ5LWNlbnRlciAke2N1cnJlbnRWaWV3ID09PSAnc2VhcmNoJyA/ICd0ZXh0LXJlZC02MDAnIDogJ3RleHQtZ3JheS00MDAnfWB9PlxcbiAgICAgICAgICAgICAgPFNlYXJjaCBzaXplPXsxNn0gLz5cXG4gICAgICAgICAgIDwvYnV0dG9uPlxcbiAgICAgICAgPC9kaXY+XFxuICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZmxleC0xIGZsZXgganVzdGlmeS1jZW50ZXIgcHgtMVxcXCI+XFxuICAgICAgICAgICA8aDEgY2xhc3NOYW1lPVxcXCJ0ZXh0LXNtIHNtOnRleHQtNHhsIGZvbnQtYmxhY2sgbG9nby10ZXh0LWdsb3cgdXBwZXJjYXNlIHRyYWNraW5nLXRpZ2h0ZXIgdGV4dC13aGl0ZSB0cnVuY2F0ZSBtYXgtdy1bMTAwcHhdIHNtOm1heC13LW5vbmVcXFwiPnt0LnNpdGVOYW1lfTwvaDE+XFxuICAgICAgICA8L2Rpdj5cXG4gICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGl0ZW1zLWNlbnRlclxcXCI+XFxuICAgICAgICAgICA8aW1nIHNyYz17TE9HT19VUkx9IHJlZmVycmVyUG9saWN5PVxcXCJuby1yZWZlcnJlclxcXCIgY2xhc3NOYW1lPVxcXCJ3LTggaC04IHNtOnctMTIgc206aC0xMiByb3VuZGVkLWxnIGJvcmRlci0yIGJvcmRlci1yZWQtNjAwIHNoYWRvdy0yeGwgZmlyZS1nbG93XFxcIiAvPlxcbiAgICAgICAgPC9kaXY+XFxuICAgICAgPC9oZWFkZXI+XFxuXFxuICAgICAgPFNpZGVNZW51IC8+XFxuXFxuICAgICAgPG1haW4gY2xhc3NOYW1lPVxcXCJwdC0yMCBzbTpwdC0yNCBweC0zIHNtOnB4LTggbWF4LXctc2NyZWVuLTJ4bCBteC1hdXRvIHNwYWNlLXktMTAgc206c3BhY2UteS0xNiBwYi0zMlxcXCI+XFxuICAgICAgICA8QW5pbWF0ZVByZXNlbmNlIG1vZGU9XFxcIndhaXRcXFwiPlxcbiAgICAgICAgICA8bW90aW9uLmRpdlxcbiAgICAgICAgICAgIGtleT17Y3VycmVudFZpZXcgKyAoc2VsZWN0ZWRNZWRpYT8uaWQgfHwgJycpICsgKHNlbGVjdGVkUG9zdD8uaWQgfHwgJycpfVxcbiAgICAgICAgICAgIGluaXRpYWw9e3sgb3BhY2l0eTogMCwgeTogMTAgfX1cXG4gICAgICAgICAgICBhbmltYXRlPXt7IG9wYWNpdHk6IDEsIHk6IDAgfX1cXG4gICAgICAgICAgICBleGl0PXt7IG9wYWNpdHk6IDAsIHk6IC0xMCB9fVxcbiAgICAgICAgICAgIHRyYW5zaXRpb249e3sgZHVyYXRpb246IDAuMyB9fVxcbiAgICAgICAgICA+XFxuICAgICAgICAgICAge2N1cnJlbnRWaWV3ID09PSAnaG9tZScgJiYgKFxcbiAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInNwYWNlLXktMTBcXFwiPlxcbiAgICAgICAgICAgICAgICB7c2VsZWN0ZWRNZWRpYSA/IChcXG4gICAgICAgICAgICAgICAgICA8U2VsZWN0ZWRNZWRpYSAvPlxcbiAgICAgICAgICAgICAgICApIDogKFxcbiAgICAgICAgICAgICAgICAgIDw+XFxuICAgICAgICAgICAgICAgICAgICB7cG9zdHMubGVuZ3RoID4gMCAmJiAoXFxuICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJyZWxhdGl2ZSBoLTU2IHNtOmgtWzMycmVtXSByb3VuZGVkLTJ4bCBzbTpyb3VuZGVkLVs0cmVtXSBvdmVyZmxvdy1oaWRkZW4gc2hhZG93LTJ4bCBib3JkZXIgYm9yZGVyLXdoaXRlLzUgY3Vyc29yLXBvaW50ZXIgYWN0aXZlOnNjYWxlLVswLjk4XSB0cmFuc2l0aW9uLWFsbFxcXCIgb25DbGljaz17KCkgPT4geyBzZXRTZWxlY3RlZFBvc3QocG9zdHNbMF0pOyBzZXRWaWV3KCdwb3N0LXZpZXcnKTsgfX0+XFxuICAgICAgICAgICAgICAgICAgICAgICAgPGltZyBzcmM9e3Bvc3RzWzBdLmltYWdlc1swXSB8fCBMT0dPX1VSTH0gY2xhc3NOYW1lPVxcXCJ3LWZ1bGwgaC1mdWxsIG9iamVjdC1jb3ZlclxcXCIgLz5cXG4gICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiYWJzb2x1dGUgaW5zZXQtMCBiZy1ncmFkaWVudC10by10IGZyb20tYmxhY2sgdmlhLWJsYWNrLzIwIHRvLXRyYW5zcGFyZW50IGZsZXggZmxleC1jb2wganVzdGlmeS1lbmQgcC00IHNtOnAtMTJcXFwiPlxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8c3BhbiBjbGFzc05hbWU9XFxcImJnLXJlZC02MDAgdy1maXQgcHgtMiBweS0wLjUgcm91bmRlZC1mdWxsIHRleHQtWzdweF0gc206dGV4dC1bMTBweF0gZm9udC1ibGFjayB1cHBlcmNhc2UgbWItMSBzbTptYi00IHRyYWNraW5nLXdpZGVzdCB0ZXh0LXdoaXRlIHNoYWRvdy1sZ1xcXCI+2KPYrdiv2Ksg2K3Ytdix2YrYp9iqINin2YTYudmF2KfZhNmC2Kk8L3NwYW4+XFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxoMiBjbGFzc05hbWU9XFxcInRleHQtYmFzZSBzbTp0ZXh0LTZ4bCBmb250LWJsYWNrIHRleHQtd2hpdGUgbG9nby10ZXh0LWdsb3cgbGVhZGluZy10aWdodCBsaW5lLWNsYW1wLTJcXFwiPntwb3N0c1swXS50aXRsZX08L2gyPlxcbiAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgICAgICl9XFxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwic3BhY2UteS0xMiBzbTpzcGFjZS15LTI0XFxcIj5cXG4gICAgICAgICAgICAgICAgICAgICAgPE1lZGlhUm93IGxpc3Q9e3NlYXNvbnN9IHRpdGxlPXt0LnNlYXNvbnN9IHNldFNlbGVjdGVkTWVkaWE9e3NldFNlbGVjdGVkTWVkaWF9IHQ9e3R9IHR5cGU9XFxcInNlYXNvblxcXCIgLz5cXG4gICAgICAgICAgICAgICAgICAgICAgPE1lZGlhUm93IGxpc3Q9e3ZpZGVvcy5maWx0ZXIodiA9PiB2LmNhdGVnb3J5ID09PSAnc3VwZXInICYmICFzZWFzb25zLnNvbWUocyA9PiBzLnZpZGVvSWRzLmluY2x1ZGVzKHYuaWQpKSl9IHRpdGxlPXt0LnN1cGVyR2lhbnR9IHNldFNlbGVjdGVkTWVkaWE9e3NldFNlbGVjdGVkTWVkaWF9IHQ9e3R9IC8+XFxuICAgICAgICAgICAgICAgICAgICAgIDxNZWRpYVJvdyBsaXN0PXt2aWRlb3MuZmlsdGVyKHYgPT4gdi5jYXRlZ29yeSA9PT0gJ29wZW4nICYmICFzZWFzb25zLnNvbWUocyA9PiBzLnZpZGVvSWRzLmluY2x1ZGVzKHYuaWQpKSl9IHRpdGxlPXt0LmZyZWVWaWRlb3N9IHNldFNlbGVjdGVkTWVkaWE9e3NldFNlbGVjdGVkTWVkaWF9IHQ9e3R9IC8+XFxuICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgICA8Lz5cXG4gICAgICAgICAgICAgICAgKX1cXG4gICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICl9XFxuXFxuICAgICAgICAgICAge2N1cnJlbnRWaWV3ID09PSAncG9zdC12aWV3JyAmJiBzZWxlY3RlZFBvc3QgJiYgKFxcbiAgICAgICAgICAgICAgIDxQb3N0VmlldyBwb3N0PXtzZWxlY3RlZFBvc3R9IG9uQmFjaz17KCkgPT4gc2V0VmlldygnaG9tZScpfSB0PXt0fSAvPlxcbiAgICAgICAgICAgICl9XFxuXFxuICAgICAgICAgICAge2N1cnJlbnRWaWV3ID09PSAncG9zdHMtbGlzdCcgJiYgKFxcbiAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJtYXgtdy01eGwgbXgtYXV0byBzcGFjZS15LTEwIHNtOnNwYWNlLXktMTYgcGItMjBcXFwiPlxcbiAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGl0ZW1zLWNlbnRlciBnYXAtMyBzbTpnYXAtNiBweC0xXFxcIj5cXG4gICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwidy0xLjUgc206dy00IGgtMTAgc206aC0yMCBiZy1yZWQtNjAwIHJvdW5kZWQtZnVsbFxcXCI+PC9kaXY+XFxuICAgICAgICAgICAgICAgICAgICAgPGgyIGNsYXNzTmFtZT1cXFwidGV4dC14bCBzbTp0ZXh0LTd4bCBmb250LWJsYWNrIHRleHQtd2hpdGUgdXBwZXJjYXNlIHRyYWNraW5nLXRpZ2h0ZXIgbG9nby10ZXh0LWdsb3cgbGVhZGluZy1ub25lXFxcIj57dC5wb3N0c1RpdGxlfTwvaDI+XFxuICAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImdyaWQgZ2FwLTYgc206Z2FwLTE2XFxcIj5cXG4gICAgICAgICAgICAgICAgICAgICB7cG9zdHMubGVuZ3RoID09PSAwID8gKFxcbiAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJweS0yMCB0ZXh0LWNlbnRlciB0ZXh0LWdyYXktNjAwIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHRleHQteHNcXFwiPtmE2Kcg2KrZiNis2K8g2YXZhti02YjYsdin2Kog2YTZhNi52YXYp9mE2YLYqSDYqNi52K88L2Rpdj5cXG4gICAgICAgICAgICAgICAgICAgICApIDogcG9zdHMubWFwKHAgPT4gKFxcbiAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBrZXk9e3AuaWR9IG9uQ2xpY2s9eygpID0+IHsgc2V0U2VsZWN0ZWRQb3N0KHApOyBzZXRWaWV3KCdwb3N0LXZpZXcnKTsgfX0gY2xhc3NOYW1lPVxcXCJiZy1ibGFjay80MCBib3JkZXIgYm9yZGVyLXdoaXRlLzUgcm91bmRlZC0yeGwgc206cm91bmRlZC1bNHJlbV0gb3ZlcmZsb3ctaGlkZGVuIHNoYWRvdy0yeGwgYWN0aXZlOnNjYWxlLVswLjk4XSB0cmFuc2l0aW9uLWFsbFxcXCI+XFxuICAgICAgICAgICAgICAgICAgICAgICAgICB7cC5pbWFnZXMgJiYgcC5pbWFnZXNbMF0gJiYgPGltZyBzcmM9e3AuaW1hZ2VzWzBdfSBjbGFzc05hbWU9XFxcInctZnVsbCBoLTQwIHNtOmgtOTYgb2JqZWN0LWNvdmVyXFxcIiAvPn1cXG4gICAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJwLTQgc206cC0xMiBzcGFjZS15LTIgc206c3BhY2UteS02XFxcIj5cXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4IGp1c3RpZnktYmV0d2VlbiBpdGVtcy1jZW50ZXIgdGV4dC1bN3B4XSBzbTp0ZXh0LXhzIHRleHQtZ3JheS01MDAgZm9udC1ibGFjayB1cHBlcmNhc2VcXFwiPlxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPHNwYW4+PENhbGVuZGFyIHNpemU9ezEwfSBjbGFzc05hbWU9XFxcImlubGluZSBtci0xIHRleHQtcmVkLTYwMFxcXCIvPiB7bmV3IERhdGUocC50aW1lc3RhbXApLnRvTG9jYWxlRGF0ZVN0cmluZygpfTwvc3Bhbj5cXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxzcGFuIGNsYXNzTmFtZT1cXFwiYmctcmVkLTYwMC8xMCB0ZXh0LXJlZC02MDAgcHgtMiBweS0wLjUgcm91bmRlZC1mdWxsXFxcIj57cC5hZG1pbk5hbWV9PC9zcGFuPlxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8aDMgY2xhc3NOYW1lPVxcXCJ0ZXh0LWJhc2Ugc206dGV4dC00eGwgZm9udC1ibGFjayB0ZXh0LXdoaXRlIGxlYWRpbmctdGlnaHQgbGluZS1jbGFtcC0yXFxcIj57cC50aXRsZX08L2gzPlxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJ0ZXh0LWdyYXktNDAwIHRleHQtWzEwcHhdIHNtOnRleHQteGwgbGluZS1jbGFtcC0zIHRleHQtanVzdGlmeVxcXCI+e3AuY29udGVudH08L3A+XFxuICAgICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICAgICAgICkpfVxcbiAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICl9XFxuXFxuICAgICAgICAgICAge2N1cnJlbnRWaWV3ID09PSAnbm92ZWxzJyAmJiAoXFxuICAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInNwYWNlLXktMTIgc206c3BhY2UteS0yNFxcXCI+XFxuICAgICAgICAgICAgICAgICAge3NlbGVjdGVkTWVkaWEgPyAoXFxuICAgICAgICAgICAgICAgICAgICA8U2VsZWN0ZWRNZWRpYSAvPlxcbiAgICAgICAgICAgICAgICAgICkgOiAoXFxuICAgICAgICAgICAgICAgICAgICA8PlxcbiAgICAgICAgICAgICAgICAgICAgICA8TWVkaWFSb3cgbGlzdD17Ym9va3MuZmlsdGVyKGIgPT4gYi5jYXRlZ29yeSA9PT0gJ3N1cGVyJyl9IHRpdGxlPXt0LnN1cGVyTm92ZWxzfSBzZXRTZWxlY3RlZE1lZGlhPXtzZXRTZWxlY3RlZE1lZGlhfSB0PXt0fSB0eXBlPVxcXCJib29rXFxcIiAvPlxcbiAgICAgICAgICAgICAgICAgICAgICA8TWVkaWFSb3cgbGlzdD17Ym9va3MuZmlsdGVyKGIgPT4gYi5jYXRlZ29yeSA9PT0gJ29wZW4nKX0gdGl0bGU9e3QuZnJlZU5vdmVsc30gc2V0U2VsZWN0ZWRNZWRpYT17c2V0U2VsZWN0ZWRNZWRpYX0gdD17dH0gdHlwZT1cXFwiYm9va1xcXCIgLz5cXG4gICAgICAgICAgICAgICAgICAgIDwvPlxcbiAgICAgICAgICAgICAgICAgICl9XFxuICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgKX1cXG5cXG4gICAgICAgICAgICB7Y3VycmVudFZpZXcgPT09ICdzZWFyY2gnICYmIDxTZWFyY2hWaWV3IC8+fVxcbiAgICAgICAgICAgIHtjdXJyZW50VmlldyA9PT0gJ3NlYXNvbi12aWV3JyAmJiA8U2Vhc29uVmlldyAvPn1cXG4gICAgICAgICAgICB7Y3VycmVudFZpZXcgPT09ICdmb3J1bScgJiYgPEZvcnVtVmlldyAvPn1cXG4gICAgICAgICAgICB7Y3VycmVudFZpZXcgPT09ICdwcm9maWxlJyAmJiA8WW91ckFjY291bnQgLz59XFxuICAgICAgICAgICAge2N1cnJlbnRWaWV3ID09PSAnc3VwZXItZ2lhbnQnICYmIChcXG4gICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJtYXgtdy00eGwgbXgtYXV0byBzcGFjZS15LTEwIHBiLTIwIHB4LTJcXFwiPlxcbiAgICAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcInRleHQtY2VudGVyIHNwYWNlLXktNFxcXCI+XFxuICAgICAgICAgICAgICAgICAgICA8aDIgY2xhc3NOYW1lPVxcXCJ0ZXh0LTJ4bCBzbTp0ZXh0LTV4bCBmb250LWJsYWNrIHRleHQtd2hpdGUgbG9nby10ZXh0LWdsb3dcXFwiPnt0LnByZW1pdW19PC9oMj5cXG4gICAgICAgICAgICAgICAgICAgIDxwIGNsYXNzTmFtZT1cXFwidGV4dC1ncmF5LTUwMCB0ZXh0LVsxMHB4XSBzbTp0ZXh0LXNtIGZvbnQtYmxhY2sgdXBwZXJjYXNlIHRyYWNraW5nLXdpZGVzdFxcXCI+e3Quc3Vic2NyaWJlUHJvbXB0fTwvcD5cXG4gICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICAgPGRpdiBjbGFzc05hbWU9XFxcImdyaWQgZ2FwLTRcXFwiPlxcbiAgICAgICAgICAgICAgICAgICAge3BsYW5zLm1hcChwID0+IChcXG4gICAgICAgICAgICAgICAgICAgICAgPGJ1dHRvbiBrZXk9e3AuaWR9IG9uQ2xpY2s9eygpID0+IHNldFNob3dMb2dpbih0cnVlKX0gY2xhc3NOYW1lPVxcXCJmbGV4IGp1c3RpZnktYmV0d2VlbiBpdGVtcy1jZW50ZXIgcC00IHNtOnAtOCBiZy13aGl0ZS81IGJvcmRlciBib3JkZXItd2hpdGUvMTAgcm91bmRlZC0yeGwgc206cm91bmRlZC1bM3JlbV0gaG92ZXI6Ym9yZGVyLXJlZC02MDAvNTAgdHJhbnNpdGlvbi1hbGwgdGV4dC1yaWdodCBzaGFkb3ctMnhsXFxcIj5cXG4gICAgICAgICAgICAgICAgICAgICAgICAgPGRpdj5cXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPGg0IGNsYXNzTmFtZT1cXFwiZm9udC1ibGFjayB0ZXh0LWJhc2Ugc206dGV4dC0zeGwgdGV4dC13aGl0ZVxcXCI+e3AubmFtZX08L2g0PlxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8cCBjbGFzc05hbWU9XFxcInRleHQtWzhweF0gc206dGV4dC14cyB0ZXh0LWdyYXktNTAwIGZvbnQtYmxhY2sgdXBwZXJjYXNlIG10LTFcXFwiPntwLmR1cmF0aW9ufSB7dFtwLnVuaXRdIHx8IHAudW5pdH08L3A+XFxuICAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwidGV4dC1sZWZ0XFxcIj5cXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJ0ZXh0LXhsIHNtOnRleHQtNHhsIGZvbnQtYmxhY2sgdGV4dC1yZWQtNjAwXFxcIj57cC5wcmljZX0gPHNwYW4gY2xhc3NOYW1lPVxcXCJ0ZXh0LVsxMHB4XSB1cHBlcmNhc2VcXFwiPnt0LmxlfTwvc3Bhbj48L3A+XFxuICAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgICAgICAgICA8L2J1dHRvbj5cXG4gICAgICAgICAgICAgICAgICAgICkpfVxcbiAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICApfVxcbiAgICAgICAgICAgIHtjdXJyZW50VmlldyA9PT0gJ2FkbWluJyAmJiA8QWRtaW5QYW5lbCAvPn1cXG4gICAgICAgICAgICB7Y3VycmVudFZpZXcgPT09ICdhYm91dC11cycgJiYgPEV4dGVuc2l2ZUNvbnRlbnQgdGl0bGU9e3QuYWJvdXRVc30gY29udGVudD17dC5kaXIgPT09ICdydGwnID8gXFxcItmG2K3ZhiDZhdmG2LXYqSDYudmF2YTYp9mCNNin2YTYp9mG2YrZhdmK2Iwg2YbYs9i52Ykg2YTYqtmI2YHZitixINij2YHYttmEINiq2KzYsdio2Kkg2YTZhdi02KfZh9iv2Kkg2KfZhNin2YbZitmF2Yog2YjZgtix2KfYodipINin2YTYsdmI2KfZitin2Kog2KfZhNit2LXYsdmK2KkuINmB2LHZitmC2YbYpyDZiti52YXZhCDYqNis2K8g2YTYqtmI2YHZitixINmF2K3YqtmI2Ykg2LnYp9mE2Yog2KfZhNis2YjYr9ipINmK2YTZitmCINio2KzZhdmH2YjYsdmG2Kcg2KfZhNi52LHYqNmKLlxcXCIgOiBcXFwiV2UgYXJlIEFuaW1lNEdpYW50LCBkZWRpY2F0ZWQgdG8gcHJvdmlkaW5nIHRoZSBiZXN0IGV4cGVyaWVuY2UgZm9yIHdhdGNoaW5nIGFuaW1lIGFuZCByZWFkaW5nIGV4Y2x1c2l2ZSBub3ZlbHMuIE91ciB0ZWFtIHdvcmtzIGhhcmQgdG8gcHJvdmlkZSBoaWdoLXF1YWxpdHkgY29udGVudCBmb3Igb3VyIGF1ZGllbmNlLlxcXCJ9IC8+fVxcbiAgICAgICAgICAgIHtjdXJyZW50VmlldyA9PT0gJ2NvbnRhY3QtdXMnICYmIDxFeHRlbnNpdmVDb250ZW50IHRpdGxlPXt0LmNvbnRhY3RVc30gY29udGVudD17dC5kaXIgPT09ICdydGwnID8gXFxcItmK2YXZg9mG2YPZhSDYp9mE2KrZiNin2LXZhCDZhdi52YbYpyDYudio2LEg2KfZhNmI2KfYqtiz2KfYqCDYo9mIINin2YTYqNix2YrYryDYp9mE2KXZhNmD2KrYsdmI2YbZiiDZhNij2Yog2KfYs9iq2YHYs9in2LHYp9iqINij2Ygg2K/YudmFINmB2YbZii4g2YbYrdmGINmH2YbYpyDZhNiu2K/Zhdiq2YPZhSDYudmE2Ykg2YXYr9in2LEg2KfZhNiz2KfYudipLlxcXFxuXFxcXG7ZiNin2KrYs9in2Kg6ICsyMDEyMzQ1Njc4OVxcXFxu2KfZhNio2LHZitivINin2YTYpdmE2YPYqtix2YjZhtmKOiBzdXBwb3J0QGFuaW1lNGdpYW50LmNvbVxcXCIgOiBcXFwiWW91IGNhbiBjb250YWN0IHVzIHZpYSBXaGF0c0FwcCBvciBlbWFpbCBmb3IgYW55IGlucXVpcmllcyBvciB0ZWNobmljYWwgc3VwcG9ydC4gV2UgYXJlIGhlcmUgdG8gc2VydmUgeW91IDI0LzcuXFxcXG5cXFxcbldoYXRzQXBwOiArMjAxMjM0NTY3ODlcXFxcbkVtYWlsOiBzdXBwb3J0QGFuaW1lNGdpYW50LmNvbVxcXCJ9IC8+fVxcbiAgICAgICAgICAgIHtjdXJyZW50VmlldyA9PT0gJ3Rlcm1zLWNvbmRpdGlvbnMnICYmIDxFeHRlbnNpdmVDb250ZW50IHRpdGxlPXt0LnRlcm1zfSBjb250ZW50PXt0LmRpciA9PT0gJ3J0bCcgPyBcXFwi2KjYp9iz2KrYrtiv2KfZhdmDINmE2YXZiNmC2LnZhtin2Iwg2YHYpdmG2YMg2KrZiNin2YHZgiDYudmE2Ykg2LTYsdmI2Lcg2KfZhNin2LPYqtiu2K/Yp9mFINin2YTYrtin2LXYqSDYqNmG2KcuINmK2YXZhti5INin2LPYqtiu2K/Yp9mFINin2YTZhdit2KrZiNmJINmE2KPYutix2KfYtiDYqtis2KfYsdmK2Kkg2K/ZiNmGINil2LDZhiDZhdiz2KjZgi4g2YbYrdmGINmG2K3YqtmB2Lgg2KjYp9mE2K3ZgiDZgdmKINiq2LnYr9mK2YQg2YfYsNmHINin2YTYtNix2YjYtyDZgdmKINij2Yog2YjZgtiqLlxcXCIgOiBcXFwiQnkgdXNpbmcgb3VyIHNpdGUsIHlvdSBhZ3JlZSB0byBvdXIgdGVybXMgb2YgdXNlLiBJdCBpcyBwcm9oaWJpdGVkIHRvIHVzZSB0aGUgY29udGVudCBmb3IgY29tbWVyY2lhbCBwdXJwb3NlcyB3aXRob3V0IHByaW9yIHBlcm1pc3Npb24uIFdlIHJlc2VydmUgdGhlIHJpZ2h0IHRvIG1vZGlmeSB0aGVzZSB0ZXJtcyBhdCBhbnkgdGltZS5cXFwifSAvPn1cXG4gICAgICAgICAgICB7Y3VycmVudFZpZXcgPT09ICdwcml2YWN5LXBvbGljeScgJiYgPEV4dGVuc2l2ZUNvbnRlbnQgdGl0bGU9e3QucHJpdmFjeVBvbGljeX0gY29udGVudD17dC5kaXIgPT09ICdydGwnID8gXFxcItmG2K3ZhiDZhtit2KrYsdmFINiu2LXZiNi12YrYqtmD2YUg2YjZhtmE2KrYstmFINio2K3Zhdin2YrYqSDYqNmK2KfZhtin2KrZg9mFINin2YTYtNiu2LXZitipLiDZhtiz2KrYrtiv2YUg2YXZhNmB2KfYqiDYqti52LHZitmBINin2YTYp9ix2KrYqNin2Lcg2YTYqtit2LPZitmGINiq2KzYsdio2Kkg2KfZhNmF2LPYqtiu2K/ZhSDZgdmC2LcuINmE2Kcg2YbZgtmI2YUg2KjZhdi02KfYsdmD2Kkg2KjZitin2YbYp9iq2YPZhSDZhdi5INij2Yog2LfYsdmBINir2KfZhNirLlxcXCIgOiBcXFwiV2UgcmVzcGVjdCB5b3VyIHByaXZhY3kgYW5kIGFyZSBjb21taXR0ZWQgdG8gcHJvdGVjdGluZyB5b3VyIHBlcnNvbmFsIGRhdGEuIFdlIHVzZSBjb29raWVzIHRvIGltcHJvdmUgdGhlIHVzZXIgZXhwZXJpZW5jZSBvbmx5LiBXZSBkbyBub3Qgc2hhcmUgeW91ciBkYXRhIHdpdGggYW55IHRoaXJkIHBhcnR5LlxcXCJ9IC8+fVxcbiAgICAgICAgICAgIHtjdXJyZW50VmlldyA9PT0gJ25vdGlmaWNhdGlvbnMnICYmIChcXG4gICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwibWF4LXctNHhsIG14LWF1dG8gc3BhY2UteS04IHBiLTIwIHB4LTJcXFwiPlxcbiAgICAgICAgICAgICAgICAgIDxoMiBjbGFzc05hbWU9XFxcInRleHQteGwgZm9udC1ibGFjayBib3JkZXItci04IGJvcmRlci1yZWQtNjAwIHByLTQgdXBwZXJjYXNlIHRleHQtd2hpdGVcXFwiPnt0Lm5vdGlmaWNhdGlvbnN9PC9oMj5cXG4gICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZ3JpZCBnYXAtNCBzbTpnYXAtNlxcXCI+XFxuICAgICAgICAgICAgICAgICAgICB7bm90aWZpY2F0aW9ucy5tYXAobiA9PiAoXFxuICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGtleT17bi5pZH0gY2xhc3NOYW1lPVxcXCJnbGFzcy1lZmZlY3QgcC00IHNtOnAtOCByb3VuZGVkLTJ4bCBzbTpyb3VuZGVkLVszcmVtXSBib3JkZXIgYm9yZGVyLXdoaXRlLzUgZmxleCBnYXAtNCBzbTpnYXAtOCBzaGFkb3ctMnhsIGl0ZW1zLXN0YXJ0XFxcIj5cXG4gICAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3NOYW1lPVxcXCJmbGV4LTEgc3BhY2UteS0xIHNtOnNwYWNlLXktM1xcXCI+XFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8aDMgY2xhc3NOYW1lPVxcXCJmb250LWJsYWNrIHRleHQtc20gc206dGV4dC14bCB0ZXh0LXdoaXRlXFxcIj57bi50aXRsZX08L2gzPlxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJ0ZXh0LWdyYXktNDAwIHRleHQtWzEwcHhdIHNtOnRleHQtYmFzZSBsZWFkaW5nLXJlbGF4ZWRcXFwiPntuLm1lc3NhZ2V9PC9wPlxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPHAgY2xhc3NOYW1lPVxcXCJ0ZXh0LVs3cHhdIHRleHQtZ3JheS02MDAgZm9udC1ibGFjayB1cHBlcmNhc2VcXFwiPntuZXcgRGF0ZShuLnRpbWVzdGFtcCkudG9Mb2NhbGVEYXRlU3RyaW5nKCl9PC9wPlxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XFxuICAgICAgICAgICAgICAgICAgICAgICAgICB7aXNBZG1pbiAmJiA8YnV0dG9uIG9uQ2xpY2s9eygpID0+IGRlbGV0ZURvYyhkb2MoZGIsICdub3RpZmljYXRpb25zJywgbi5pZCkpfSBjbGFzc05hbWU9XFxcInRleHQtcmVkLTUwMCBwLTFcXFwiPjxUcmFzaDIgc2l6ZT17MTR9Lz48L2J1dHRvbj59XFxuICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cXG4gICAgICAgICAgICAgICAgICAgICkpfVxcbiAgICAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICAgIDwvZGl2PlxcbiAgICAgICAgICAgICl9XFxuICAgICAgICAgIDwvbW90aW9uLmRpdj5cXG4gICAgICAgIDwvQW5pbWF0ZVByZXNlbmNlPlxcbiAgICAgIDwvbWFpbj5cXG5cXG4gICAgICA8bmF2IGNsYXNzTmFtZT1cXFwiZml4ZWQgYm90dG9tLTAgbGVmdC0wIHJpZ2h0LTAgei1bNDAwXSBiZy1ibGFjay83MCBiYWNrZHJvcC1ibHVyLTN4bCBib3JkZXItdCBib3JkZXItd2hpdGUvNSBweC0xIHNtOnB4LTYgcGItNiBwdC0zIGZsZXgganVzdGlmeS1hcm91bmQgaXRlbXMtY2VudGVyIHNoYWRvdy1bMF8tMTBweF8zMHB4X3JnYmEoMCwwLDAsMC41KV1cXFwiPlxcbiAgICAgICAge1tcXG4gICAgICAgICAgeyBpZDogJ2hvbWUnLCBpY29uOiBIb21lLCBsYWJlbDogdC5ob21lIH0sXFxuICAgICAgICAgIHsgaWQ6ICdwb3N0cy1saXN0JywgaWNvbjogTmV3c3BhcGVyLCBsYWJlbDogdC5wb3N0c1RpdGxlIH0sXFxuICAgICAgICAgIHsgaWQ6ICdzdXBlci1naWFudCcsIGljb246IEZsYW1lLCBsYWJlbDogdC5wcmVtaXVtIH0sXFxuICAgICAgICAgIHsgaWQ6ICdwcm9maWxlJywgaWNvbjogVXNlckNpcmNsZSwgbGFiZWw6IHQueW91ckFjY291bnQgfSxcXG4gICAgICAgICAgeyBpZDogJ25vdmVscycsIGljb246IEJvb2tPcGVuLCBsYWJlbDogdC5ub3ZlbHMgfSxcXG4gICAgICAgICAgeyBpZDogJ2ZvcnVtJywgaWNvbjogTWVzc2FnZVNxdWFyZSwgbGFiZWw6IHQuZm9ydW0gfSxcXG4gICAgICAgICAgeyBpZDogJ25vdGlmaWNhdGlvbnMnLCBpY29uOiBCZWxsLCBsYWJlbDogdC5ub3RpZmljYXRpb25zIH1cXG4gICAgICAgIF0ubWFwKGl0ZW0gPT4gKFxcbiAgICAgICAgICA8YnV0dG9uIGtleT17aXRlbS5pZH0gb25DbGljaz17KCkgPT4gc2V0VmlldyhpdGVtLmlkIGFzIGFueSl9IGNsYXNzTmFtZT17YGZsZXggZmxleC1jb2wgaXRlbXMtY2VudGVyIGdhcC0xIHRyYW5zaXRpb24tYWxsIGR1cmF0aW9uLTMwMCBhY3RpdmU6c2NhbGUtOTAgJHtjdXJyZW50VmlldyA9PT0gaXRlbS5pZCB8fCAoaXRlbS5pZCA9PT0gJ2hvbWUnICYmIGN1cnJlbnRWaWV3ID09PSAncG9zdC12aWV3JykgfHwgKGl0ZW0uaWQgPT09ICdwb3N0cy1saXN0JyAmJiBjdXJyZW50VmlldyA9PT0gJ3Bvc3QtdmlldycpID8gJ3RleHQtcmVkLTYwMCBzY2FsZS0xMTAnIDogJ3RleHQtZ3JheS01MDAgaG92ZXI6dGV4dC13aGl0ZSd9YH0+XFxuICAgICAgICAgICAgPGl0ZW0uaWNvbiBzaXplPXtjdXJyZW50VmlldyA9PT0gaXRlbS5pZCA/IDIyIDogMTZ9IGZpbGw9e2N1cnJlbnRWaWV3ID09PSBpdGVtLmlkIHx8IChpdGVtLmlkID09PSAnaG9tZScgJiYgY3VycmVudFZpZXcgPT09ICdwb3N0LXZpZXcnKSB8fCAoaXRlbS5pZCA9PT0gJ3Bvc3RzLWxpc3QnICYmIGN1cnJlbnRWaWV3ID09PSAncG9zdC12aWV3JykgPyBcXFwiY3VycmVudENvbG9yXFxcIiA6IFxcXCJub25lXFxcIn0gLz5cXG4gICAgICAgICAgICA8c3BhbiBjbGFzc05hbWU9e2B0ZXh0LVs1cHhdIHNtOnRleHQtWzlweF0gZm9udC1ibGFjayB1cHBlcmNhc2UgdHJhY2tpbmctd2lkZXIgdHJhbnNpdGlvbi1hbGwgJHtjdXJyZW50VmlldyA9PT0gaXRlbS5pZCA/ICdvcGFjaXR5LTEwMCcgOiAnb3BhY2l0eS02MCd9YH0+e2l0ZW0ubGFiZWx9PC9zcGFuPlxcbiAgICAgICAgICA8L2J1dHRvbj5cXG4gICAgICAgICkpfVxcbiAgICAgIDwvbmF2PlxcblxcbiAgICAgIHtzaG93TG9naW4gJiYgPEpvaW5Qb3J0YWwgb25DbG9zZT17KCkgPT4gc2V0U2hvd0xvZ2luKGZhbHNlKX0gLz59XFxuXFxuICAgICAgeyFjb29raWVBY2NlcHRlZCAmJiAoXFxuICAgICAgICA8ZGl2IGNsYXNzTmFtZT1cXFwiZml4ZWQgYm90dG9tLTI0IGxlZnQtNCByaWdodC00IHotWzUwMF0gYmctYmxhY2svOTAgYmFja2Ryb3AtYmx1ci0zeGwgYm9yZGVyIGJvcmRlci13aGl0ZS8xMCBwLTQgcm91bmRlZC0yeGwgZmxleCBmbGV4LWNvbCBzbTpmbGV4LXJvdyBpdGVtcy1jZW50ZXIganVzdGlmeS1iZXR3ZWVuIGdhcC00IGFuaW1hdGUtZmFkZS1pblxcXCI+XFxuICAgICAgICAgICA8cCBjbGFzc05hbWU9XFxcInRleHQtWzEwcHhdIHNtOnRleHQteHMgdGV4dC1ncmF5LTQwMCB0ZXh0LWNlbnRlciBzbTp0ZXh0LXJpZ2h0XFxcIj57dC5jb29raWVDb25zZW50fTwvcD5cXG4gICAgICAgICAgIDxidXR0b24gb25DbGljaz17KCkgPT4geyBzZXRDb29raWVBY2NlcHRlZCh0cnVlKTsgbG9jYWxTdG9yYWdlLnNldEl0ZW0oJ2Nvb2tpZV9hY2NlcHRlZCcsICd0cnVlJyk7IH19IGNsYXNzTmFtZT1cXFwiYmctcmVkLTYwMCBweC02IHB5LTIgcm91bmRlZC14bCBmb250LWJsYWNrIHRleHQtd2hpdGUgdGV4dC1bMTBweF0gdXBwZXJjYXNlIHNoYWRvdy1sZ1xcXCI+XFxuICAgICAgICAgICAgICB7dC5hY2NlcHR9XFxuICAgICAgICAgICA8L2J1dHRvbj5cXG4gICAgICAgIDwvZGl2PlxcbiAgICAgICl9XFxuXFxuICAgICAge3NlbGVjdGVkTWVkaWEgJiYgPFNlbGVjdGVkTWVkaWEgLz59XFxuICAgIDwvZGl2PlxcbiAgKTtcXG59XFxuXFxuZXhwb3J0IGRlZmF1bHQgZnVuY3Rpb24gQXBwKCkge1xcbiAgcmV0dXJuIChcXG4gICAgPEFwcFByb3ZpZGVyPlxcbiAgICAgIDxBcHBDb250ZW50IC8+XFxuICAgIDwvQXBwUHJvdmlkZXI+XFxuICApO1xcbn1cIiJdLCJmaWxlIjoiL2FwcC9hcHBsZXQvQXBwLnRzeCJ9