import './style.css';
import './noel/noel.css';
import './admin/admin.css';
import { mountAdminPage } from './admin/AdminPage.ts';
import { mountHomePage, type MountedPage } from './home/HomePage.ts';
import { mountNoelPage } from './noel/NoelPage.ts';
import { onRouteChange, parseCurrentRoute, type ParsedRoute } from './router.ts';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Missing #root mount element');
}

let activePage: MountedPage | null = null;
let activeKey = '';

function renderRoute(route: ParsedRoute): void {
  const nextKey = `${route.name}|${route.params.u}|${route.params.to}|${route.params.msg}|${route.params.theme}`;
  if (nextKey === activeKey && activePage) {
    return;
  }
  activeKey = nextKey;

  if (activePage) {
    activePage.dispose();
    activePage = null;
  }

  if (route.name === 'noel') {
    document.title = route.params.u
      ? `Merry Christmas ✦ @${route.params.u}`
      : 'Merry Christmas ✦ noel.js';
    activePage = mountNoelPage(rootEl!, route.params);
  } else if (route.name === 'admin') {
    document.title = 'Quản Lý Tài Khoản & 20 Ảnh Giáng Sinh';
    activePage = mountAdminPage(rootEl!);
  } else {
    document.title = route.params.u
      ? `Cây Voxel QR 4 Mùa — @${route.params.u}`
      : 'Cây Voxel QR 4 Mùa — 3D Orthographic Illusion';
    activePage = mountHomePage(rootEl!, route.params);
  }
}

renderRoute(parseCurrentRoute());
onRouteChange(renderRoute);
