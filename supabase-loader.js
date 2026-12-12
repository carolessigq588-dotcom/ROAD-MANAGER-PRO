(function () {
  const sources = [
    './supabase.bundle.js',
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js',
    'https://unpkg.com/@supabase/supabase-js@2.45.4/dist/umd/supabase.js',
    './supabase-rest-fallback.js'
  ];
  let loading;

  function loadScript(source) {
    return new Promise(resolve => {
      const script = document.createElement('script');
      const timer = setTimeout(finish, 3000);
      function finish() {
        clearTimeout(timer);
        script.onload = script.onerror = null;
        script.remove();
        resolve();
      }
      script.async = true;
      script.src = source;
      script.crossOrigin = 'anonymous';
      script.onload = script.onerror = finish;
      document.head.appendChild(script);
    });
  }

  window.loadRoadSupabase = function () {
    if (typeof window.supabase?.createClient === 'function') return Promise.resolve(window.supabase);
    loading ??= (async () => {
      for (const source of sources) {
        await loadScript(source);
        if (typeof window.supabase?.createClient === 'function') return window.supabase;
      }
      throw new Error('The Supabase library could not be loaded.');
    })().finally(() => { loading = null; });
    return loading;
  };
})();
