const $ = id => document.getElementById(id);
let profiles = [];
let toastTimer;
function toast(message) {
  const el = $('toast'); el.textContent = message; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function showPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav').forEach(b => b.classList.toggle('active', b.dataset.page === name));
  $('page-' + name).classList.add('active');
  $('page-title').textContent = ({home:'Beranda',versions:'Versi Minecraft',mods:'Mod Center',profiles:'Profil & Instance'})[name];
}
document.querySelectorAll('.nav').forEach(button => button.addEventListener('click', () => showPage(button.dataset.page)));
async function refreshProfiles() {
  profiles = await window.greery.listProfiles();
  $('profile-count').textContent = profiles.length;
  $('profile-list').innerHTML = profiles.length ? profiles.map(p => `<div class="list-row"><div><b>${escapeHtml(p.name)}</b><br><small>${escapeHtml(p.gameDir || 'Folder game belum dipilih')}</small></div><div class="row-actions"><button class="tiny" data-folder="${p.id}">Pilih folder</button><button class="tiny" data-remove="${p.id}">Hapus</button></div></div>`).join('') : '<div class="empty">Belum ada profil. Buat profil untuk menyimpan folder mod.</div>';
  document.querySelectorAll('[data-folder]').forEach(b => b.addEventListener('click', async () => { try { await window.greery.chooseFolder(b.dataset.folder); await refreshProfiles(); toast('Folder profil diperbarui.'); } catch(e) { toast(e.message); } }));
  document.querySelectorAll('[data-remove]').forEach(b => b.addEventListener('click', async () => { await window.greery.removeProfile(b.dataset.remove); await refreshProfiles(); toast('Profil dihapus.'); }));
}
$('profile-form').addEventListener('submit', async e => {
  e.preventDefault();
  try { await window.greery.addProfile($('profile-name').value); $('profile-name').value=''; await refreshProfiles(); toast('Profil berhasil dibuat.'); }
  catch(err) { toast(err.message); }
});
$('load-versions').addEventListener('click', async () => {
  const box = $('version-list'); box.innerHTML = '<div class="empty">Mengambil manifest resmi...</div>';
  try {
    const versions = await window.greery.getManifest();
    box.innerHTML = versions.map(v => `<div class="list-row"><div><b>${escapeHtml(v.id)}</b><br><small>${escapeHtml(v.type)} • ${new Date(v.releaseTime).toLocaleDateString('id-ID')}</small></div><span class="card-arrow">MOJANG</span></div>`).join('');
    toast(`Berhasil memuat ${versions.length} versi.`);
  } catch(err) { box.innerHTML = '<div class="empty">Gagal memuat versi. Periksa koneksi internet.</div>'; toast(err.message); }
});
$('mod-search').addEventListener('submit', async e => {
  e.preventDefault();
  const box = $('mod-results'); box.innerHTML = '<div class="empty">Mencari di Modrinth...</div>';
  try {
    const mods = await window.greery.searchMods($('mod-query').value);
    if (!mods.length) { box.innerHTML = '<div class="empty">Mod tidak ditemukan.</div>'; return; }
    box.innerHTML = mods.map(m => `<article class="mod-card"><img src="${escapeHtml(m.icon || '')}" alt=""><div style="min-width:0"><h4>${escapeHtml(m.title)}</h4><p>${escapeHtml(m.description)}</p><div class="mod-meta">${Number(m.downloads).toLocaleString('id-ID')} downloads</div><button class="tiny" data-mod="${escapeHtml(m.id)}">Lihat versi</button></div></article>`).join('');
    document.querySelectorAll('[data-mod]').forEach(b => b.addEventListener('click', async () => {
      try {
        const versions = await window.greery.getModVersions(b.dataset.mod);
        const compatible = versions.find(v => v.files?.length);
        if (!compatible) { toast('Belum ada file unduhan untuk mod ini.'); return; }
        const profile = profiles.find(p => p.gameDir);
        if (!profile) { showPage('profiles'); toast('Buat profil dan pilih folder game terlebih dahulu.'); return; }
        const file = compatible.files.find(f => f.primary) || compatible.files[0];
        if (!confirm(`Install ${file.filename} ke profil ${profile.name}? Pastikan mod cocok dengan versi Minecraft dan loader kamu.`)) return;
        const result = await window.greery.installMod({ profileId: profile.id, url: file.url, filename: file.filename });
        toast('Mod terpasang: ' + result.filename);
      } catch(err) { toast(err.message); }
    }));
  } catch(err) { box.innerHTML = '<div class="empty">Tidak dapat mengakses Modrinth.</div>'; toast(err.message); }
});
$('play-java').addEventListener('click', async () => { const r = await window.greery.openJava(); toast(r.opened ? 'Minecraft Launcher resmi dibuka.' : 'Minecraft Launcher belum ditemukan. Halaman unduhan resmi dibuka.'); });
$('play-bedrock').addEventListener('click', async () => { const r = await window.greery.openBedrock(); toast(r.opened ? 'Meminta Windows membuka Minecraft Bedrock.' : 'Buka atau instal Minecraft Bedrock resmi dari halaman Minecraft.'); });
$('refresh-btn').addEventListener('click', async () => { await refreshProfiles(); toast('Data lokal diperbarui.'); });
(async () => {
  try {
    const info = await window.greery.info();
    $('app-version').textContent = info.version;
    $('app-arch').textContent = info.platform + ' ' + info.arch;
    await refreshProfiles();
  } catch(err) { toast('Aplikasi gagal memuat data: ' + err.message); }
})();
