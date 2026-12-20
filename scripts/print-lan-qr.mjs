import os from 'node:os';

const args = process.argv.slice(2);
const preferTailscale = args.includes('--tailscale');
const port = args.find((arg) => !arg.startsWith('-')) ?? '5173';

const EXCLUDED_IFACE = /loopback|vethernet|wsl|bluetooth|hyper-v|vmware|virtualbox|vbox|docker|npcap/i;
const WIFI_IFACE = /wi-?fi|wlan|wireless/i;
const ETHERNET_IFACE = /ethernet|lan/i;

function isTailscaleIPv4(address) {
  const parts = address.split('.').map(Number);
  return parts.length === 4 && parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127;
}

function collectInterfaces() {
  const nets = os.networkInterfaces();
  const entries = [];

  for (const [name, addrs] of Object.entries(nets)) {
    if (!addrs || EXCLUDED_IFACE.test(name)) continue;

    for (const info of addrs) {
      if (info.family !== 'IPv4' || info.internal || info.address.startsWith('169.254.')) {
        continue;
      }

      const isTailscale = /tailscale/i.test(name) || isTailscaleIPv4(info.address);
      const isWifi = !isTailscale && WIFI_IFACE.test(name);
      const isEthernet = !isTailscale && !isWifi && ETHERNET_IFACE.test(name);

      entries.push({
        name,
        address: info.address,
        url: `http://${info.address}:${port}/`,
        isTailscale,
        isWifi,
        isEthernet,
      });
    }
  }

  const rank = (entry) => {
    if (entry.isWifi) return 0;
    if (!entry.isTailscale && entry.isEthernet) return 1;
    if (!entry.isTailscale) return 2;
    return 3;
  };

  entries.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  return entries;
}

function pickPrimary(entries) {
  if (entries.length === 0) return null;

  if (preferTailscale) {
    return (
      entries.find((e) => e.isTailscale) ??
      entries.find((e) => e.isWifi) ??
      entries.find((e) => !e.isTailscale) ??
      entries[0]
    );
  }

  return (
    entries.find((e) => e.isWifi) ??
    entries.find((e) => !e.isTailscale) ??
    entries.find((e) => e.isTailscale) ??
    entries[0]
  );
}

function renderHalfBlockQr(qr, margin = 2) {
  const count = qr.getModuleCount();
  const total = count + margin * 2;
  const isDark = (r, c) => {
    if (r < margin || r >= margin + count || c < margin || c >= margin + count) {
      return false;
    }
    return qr.isDark(r - margin, c - margin);
  };

  const lines = [];
  for (let r = 0; r < total; r += 2) {
    let row = '';
    for (let c = 0; c < total; c += 1) {
      const top = isDark(r, c);
      const bottom = r + 1 < total ? isDark(r + 1, c) : false;
      if (top && bottom) row += '█';
      else if (top && !bottom) row += '▀';
      else if (!top && bottom) row += '▄';
      else row += ' ';
    }
    lines.push(`    \x1b[30;107m${row}\x1b[0m`);
  }
  return lines;
}

async function main() {
  const entries = collectInterfaces();
  const primary = pickPrimary(entries);

  console.log('================================================================');
  console.log('  CAY VOXEL QR 4 MUA - QUET QR MO NHANH TREN iPHONE / iPAD');
  console.log('================================================================');
  console.log(`  Laptop:      http://localhost:${port}/`);

  for (const entry of entries) {
    const label = `${entry.name}:`.padEnd(12, ' ');
    const notes = [];
    if (primary && entry.url === primary.url && entry.name === primary.name) {
      notes.push('<-- Ma QR ben duoi');
    }
    if (entry.isTailscale) {
      notes.push('(IP co dinh - ghim Home Screen)');
    }
    const suffix = notes.length > 0 ? `  ${notes.join(' ')}` : '';
    console.log(`  ${label} ${entry.url}${suffix}`);
  }

  console.log('================================================================');

  if (!primary) {
    console.log('  [CANH BAO] Khong tim thay IP mang LAN/Wi-Fi/Tailscale.');
    console.log('  Hay ket noi Wi-Fi hoac bat Tailscale roi chay lai file .bat.');
    console.log('');
    return;
  }

  let qrcode;
  try {
    const mod = await import('qrcode-generator');
    qrcode = mod.default ?? mod;
  } catch {
    console.log('  [CANH BAO] Chua nap duoc thu vien qrcode-generator.');
    console.log(`  Mo tam tren iPhone/iPad bang link: ${primary.url}`);
    console.log('');
    return;
  }

  try {
    const qr = qrcode(0, 'L');
    qr.addData(primary.url);
    qr.make();

    console.log('');
    for (const line of renderHalfBlockQr(qr, 2)) {
      console.log(line);
    }
    console.log('');
    if (primary.isTailscale) {
      console.log('  Mo Camera iPhone/iPad quet ma QR tren (bat Tailscale la vao ngay).');
    } else {
      console.log('  Mo Camera iPhone/iPad quet ma QR tren (chung Wi-Fi la vao ngay).');
    }
    console.log('');
  } catch {
    console.log('  [CANH BAO] Khong the tao ma QR cho dia chi mang hien tai.');
    console.log(`  Mo tam tren iPhone/iPad bang link: ${primary.url}`);
    console.log('');
  }
}

main().catch(() => {
  console.log('  [CANH BAO] Khong the doc danh sach mang de tao ma QR.');
  process.exit(0);
});
