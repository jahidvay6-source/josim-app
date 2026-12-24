import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
  mode: 'production',
  base: './',
  define: {
    __STANDALONE_HTML__: JSON.stringify(true),
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'inline-iife-single-html',
      apply: 'build',
      closeBundle(error?: Error): void {
        if (error) return;
        const distDir = path.resolve(__dirname, 'dist-standalone');
        const publicDir = path.resolve(__dirname, 'public');
        const outHtml = path.resolve(publicDir, 'amgms-standalone.html');
        if (!fs.existsSync(distDir)) return;

        const assetsDir = path.resolve(distDir, 'assets');
        const files = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];
        const jsFile = files.find((f) => f.endsWith('.js'));
        const cssFile = files.find((f) => f.endsWith('.css'));
        if (!jsFile) {
          throw new Error('Standalone JS bundle not found in dist-standalone/assets');
        }

        const jsCode = fs
          .readFileSync(path.resolve(assetsDir, jsFile), 'utf8')
          .replace(/<\/script/gi, '<\\/script');
        const cssCode = cssFile
          ? fs
              .readFileSync(path.resolve(assetsDir, cssFile), 'utf8')
              .replace(/<\/style/gi, '<\\/style')
          : '';

        // Pure classic HTML5 document:
        // - Real Firebase Auth (Google Sign-In) + Real Firestore Online/Offline persistentLocalCache
        // - ZERO pre-embedded garage data (starts completely fresh)
        // - NO type="module", NO crossorigin, NO import.meta
        // - NO HTML download option inside the built file
        const finalHtml = [
          '<!doctype html>',
          '<html lang="bn">',
          '<head>',
          '<meta charset="UTF-8" />',
          '<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />',
          '<title>AMGMS - Advanced Motorcycle Garage Management System</title>',
          '<meta name="description" content="Complete motorcycle garage management software with Google Sign-In, online cloud sync, and offline support." />',
          '<style>',
          'html,body{margin:0;padding:0;min-height:100%;font-family:"Hind Siliguri","Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;}',
          cssCode,
          '</style>',
          '</head>',
          '<body class="bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 antialiased selection:bg-blue-600/20 selection:text-blue-700 dark:selection:text-blue-300">',
          '<div id="root"><div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#eff6ff,#eef2ff);color:#1e3a8a;font-family:system-ui,sans-serif;text-align:center;padding:24px;"><div><div style="width:44px;height:44px;margin:0 auto 14px;border:4px solid #bfdbfe;border-top-color:#2563eb;border-radius:9999px;animation:amgmsSpin 0.8s linear infinite;"></div><div style="font-size:18px;font-weight:800;">AMGMS লোড হচ্ছে...</div><div style="font-size:12px;color:#475569;margin-top:4px;">Google লগইন ও অনলাইন/অফলাইন গ্যারেজ সিস্টেম</div></div></div></div>',
          '<style>@keyframes amgmsSpin{to{transform:rotate(360deg)}}</style>',
          '<script>(function(){window.__amgmsShowErr=function(m){var r=document.getElementById("root");if(!r||r.children.length>1)return;if(r.innerText&&r.innerText.indexOf("AMGMS লোড হচ্ছে")===-1)return;var d=document.createElement("div");d.style.cssText="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#fef2f2;color:#7f1d1d;font-family:system-ui,sans-serif;";var c=document.createElement("div");c.style.cssText="max-width:440px;width:100%;background:#fff;border:1px solid #fecaca;border-radius:16px;padding:20px;text-align:center;";var h=document.createElement("h2");h.style.cssText="margin:0 0 8px;font-size:17px;font-weight:800;";h.textContent="সফটওয়্যার চালু হতে সমস্যা হয়েছে";var p=document.createElement("p");p.style.cssText="margin:0;font-size:12px;color:#991b1b;word-break:break-word;";p.textContent=String(m||"Unknown error");c.appendChild(h);c.appendChild(p);d.appendChild(c);r.innerHTML="";r.appendChild(d);};window.addEventListener("error",function(e){if(e&&e.message)window.__amgmsShowErr(e.message);});window.addEventListener("unhandledrejection",function(e){if(e&&e.reason)window.__amgmsShowErr(e.reason.message||e.reason);});})();</script>',
          '<script>',
          jsCode,
          '</script>',
          '</body>',
          '</html>',
        ].join('\n');

        fs.mkdirSync(publicDir, { recursive: true });
        fs.writeFileSync(outHtml, finalHtml, 'utf8');
        fs.writeFileSync(path.resolve(distDir, 'index.html'), finalHtml, 'utf8');
      },
    },
  ],
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: [
      {
        find: /^@\/(.*)/,
        replacement: path.resolve(__dirname, '$1'),
      },
      {
        find: /^\.\.\/lib\/exportStandaloneHtml$/,
        replacement: path.resolve(__dirname, 'src/standalone/noopExport.ts'),
      },
      {
        find: /^\.\/lib\/pwaAutoUpdate$/,
        replacement: path.resolve(__dirname, 'src/standalone/noopPwaUpdate.ts'),
      },
    ],
  },
  build: {
    outDir: 'dist-standalone',
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    copyPublicDir: false,
    rollupOptions: {
      output: {
        format: 'iife',
        name: 'AMGMSStandaloneApp',
        inlineDynamicImports: true,
        entryFileNames: 'assets/app.js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
});
