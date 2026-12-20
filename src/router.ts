export type RouteName = 'home' | 'noel' | 'admin';
export type NoelTheme = 'pink' | 'gold';

export interface NoelRouteParams {
  to: string;
  msg: string;
  theme: NoelTheme;
}

export interface ParsedRoute {
  name: RouteName;
  params: NoelRouteParams;
}

export const DEFAULT_NOEL_TO = 'My Love';
export const DEFAULT_NOEL_MSG = 'Merry Christmas';
export const DEFAULT_NOEL_THEME: NoelTheme = 'pink';

function getBaseUrl(): string {
  const env = (import.meta as { env?: { BASE_URL?: string } }).env;
  const raw = env?.BASE_URL ?? '/';
  if (!raw || raw === './') return '/';
  const withLead = raw.startsWith('/') ? raw : `/${raw}`;
  return withLead.endsWith('/') ? withLead : `${withLead}/`;
}

export function resolvePublicAsset(relativePath: string): string {
  const base = getBaseUrl();
  const cleanRel = relativePath.replace(/^\/+/, '');
  return cleanRel ? `${base}${cleanRel}` : base;
}

function sanitizeText(raw: string | null, fallback: string, maxLen: number): string {
  if (!raw) return fallback;
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function normalizeTheme(raw: string | null): NoelTheme {
  return raw?.trim().toLowerCase() === 'gold' ? 'gold' : 'pink';
}

export function parseUrlToRoute(pathname: string, search: string, hash: string): ParsedRoute {
  const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';
  const rawHash = hash.startsWith('#') ? hash.slice(1) : hash;
  const hashQIndex = rawHash.indexOf('?');
  const hashPathRaw = hashQIndex >= 0 ? rawHash.slice(0, hashQIndex) : rawHash;
  const hashQuery = hashQIndex >= 0 ? rawHash.slice(hashQIndex + 1) : '';
  const cleanHashPath = hashPathRaw.replace(/\/+$/, '');

  const isNoelPath = cleanPath === '/noel' || cleanPath.endsWith('/noel');
  const isNoelHash = cleanHashPath === '/noel' || cleanHashPath === 'noel';
  const isAdminPath = cleanPath === '/admin' || cleanPath.endsWith('/admin');
  const isAdminHash = cleanHashPath === '/admin' || cleanHashPath === 'admin';

  let name: RouteName = 'home';
  if (isAdminPath || isAdminHash) {
    name = 'admin';
  } else if (isNoelPath || isNoelHash) {
    name = 'noel';
  }

  const searchParams = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const hashParams = new URLSearchParams(hashQuery);

  // Hash query overrides search query if both exist
  const getParam = (key: string): string | null => hashParams.get(key) ?? searchParams.get(key);

  return {
    name,
    params: {
      to: sanitizeText(getParam('to'), DEFAULT_NOEL_TO, 28),
      msg: sanitizeText(getParam('msg'), DEFAULT_NOEL_MSG, 48),
      theme: normalizeTheme(getParam('theme')),
    },
  };
}

export function parseCurrentRoute(): ParsedRoute {
  return parseUrlToRoute(window.location.pathname, window.location.search, window.location.hash);
}

export function buildNoelPath(params?: Partial<NoelRouteParams>): string {
  const query = new URLSearchParams();
  const to = params?.to?.trim().replace(/\s+/g, ' ').slice(0, 28);
  const msg = params?.msg?.trim().replace(/\s+/g, ' ').slice(0, 48);
  const theme = params?.theme;

  if (to && to !== DEFAULT_NOEL_TO) {
    query.set('to', to);
  }
  if (msg && msg !== DEFAULT_NOEL_MSG) {
    query.set('msg', msg);
  }
  if (theme === 'gold') {
    query.set('theme', 'gold');
  }

  const qs = query.toString();
  return qs ? `/noel?${qs}` : '/noel';
}

function normalizeBaseUrl(raw?: string): string {
  const src = raw ?? getBaseUrl();
  if (!src || src === '/' || src === './') return '/';
  const withLead = src.startsWith('/') ? src : `/${src}`;
  return withLead.endsWith('/') ? withLead : `${withLead}/`;
}

export function buildNoelAbsoluteUrl(
  params?: Partial<NoelRouteParams>,
  origin?: string,
  baseUrl?: string,
): string {
  const path = buildNoelPath(params);
  const resolvedBase = normalizeBaseUrl(baseUrl);
  const resolvedOrigin =
    origin !== undefined
      ? origin
      : typeof window !== 'undefined'
        ? window.location.origin
        : '';

  if (!resolvedOrigin || resolvedOrigin === 'null') {
    return `#${path}`;
  }
  // On GitHub Pages subpath (e.g. /qr-noel/), emit hash route so smartphone QR scans never 404
  if (resolvedBase !== '/') {
    return `${resolvedOrigin}${resolvedBase}#${path}`;
  }
  return `${resolvedOrigin}${path}`;
}

export function navigateTo(route: RouteName, params?: Partial<NoelRouteParams>): void {
  const targetPath =
    route === 'noel' ? buildNoelPath(params) : route === 'admin' ? '/admin' : '/';
  const base = getBaseUrl();

  if (window.location.protocol === 'file:' || base !== '/') {
    const nextHash = `#${targetPath}`;
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    } else {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
    return;
  }

  const currentFull = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (currentFull !== targetPath) {
    window.history.pushState(null, '', targetPath);
  }
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function onRouteChange(listener: (route: ParsedRoute) => void): () => void {
  const notify = (): void => {
    listener(parseCurrentRoute());
  };
  window.addEventListener('popstate', notify);
  window.addEventListener('hashchange', notify);
  return () => {
    window.removeEventListener('popstate', notify);
    window.removeEventListener('hashchange', notify);
  };
}
