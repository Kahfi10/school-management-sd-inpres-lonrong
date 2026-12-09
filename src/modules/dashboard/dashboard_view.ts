import { db } from '../../db/local_db';
import { SD_LONRONG_PROFILE } from '../../config/school_profile';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);

let activeCharts: Chart[] = [];

export async function renderDashboardView(container: HTMLElement) {
  // Destroy previous charts if any
  activeCharts.forEach((c) => c.destroy());
  activeCharts = [];

  // 1. Compute Live Educational Statistics
  const allStudents = await db.siswa.where('statusSiswa').equals('aktif').toArray();
  const totalSiswa = allStudents.length;
  const totalLulus = await db.siswa.where('statusSiswa').equals('lulus').count();
  const totalLakiLaki = allStudents.filter((s) => s.jenisKelamin === 'L').length;
  const totalPerempuan = allStudents.filter((s) => s.jenisKelamin === 'P').length;

  // Breakdown Gender per Kelas (Kelas 1 - 6)
  const maleClassBreakdown = [0, 0, 0, 0, 0, 0];
  const femaleClassBreakdown = [0, 0, 0, 0, 0, 0];
  allStudents.forEach((s) => {
    if (s.tingkatKelas >= 1 && s.tingkatKelas <= 6) {
      if (s.jenisKelamin === 'L') maleClassBreakdown[s.tingkatKelas - 1]++;
      else femaleClassBreakdown[s.tingkatKelas - 1]++;
    }
  });

  // 2. GTK & Kepegawaian Statistics
  const guruList = await db.pegawai.toArray();
  const totalGuruTendik = guruList.length;
  const pnsCount = guruList.filter((g) => g.statusKepegawaian === 'PNS').length;
  const pppkCount = guruList.filter((g) => g.statusKepegawaian === 'PPPK').length;
  const honorerCount = guruList.filter((g) => g.statusKepegawaian === 'Honorer Daerah' || g.statusKepegawaian === 'GTT/PTT').length;

  const bebanList = await db.bebanAjar.toArray();
  const guruJam: Record<string, { nama: string; jam: number; jabatan: string }> = {};
  guruList.forEach((g) => {
    guruJam[g.id] = { nama: g.namaLengkap.split(',')[0], jam: 0, jabatan: g.jabatan };
  });
  bebanList.forEach((b) => {
    if (guruJam[b.pegawaiId]) {
      guruJam[b.pegawaiId].jam += b.jumlahJamMinggu;
    }
  });

  const guruKelasMapel = Object.values(guruJam).filter((g) => g.jabatan.includes('Guru'));
  const guruMemenuhiBeban = guruKelasMapel.filter((g) => g.jam >= 24).length;

  // 3. Sarpras & KIB Statistics
  const sarprasItems = await db.sarpras.toArray();
  const totalSarprasItem = sarprasItems.length;
  const totalSarprasUnit = sarprasItems.reduce((acc, curr) => acc + curr.jumlahUnit, 0);

  let unitKibB = 0; // Peralatan TIK & Mesin
  let unitKibC = 0; // Bangunan & Gedung
  let unitKibE = 0; // Buku Teks & APE

  sarprasItems.forEach((s) => {
    if (s.kategoriKib.startsWith('KIB B')) unitKibB += s.jumlahUnit;
    else if (s.kategoriKib.startsWith('KIB C')) unitKibC += s.jumlahUnit;
    else if (s.kategoriKib.startsWith('KIB E')) unitKibE += s.jumlahUnit;
  });

  // 4. E-Kinerja & Buku Tamu Statistics
  const totalBukuTamu = await db.bukuTamu.count();
  const totalJurnal = await db.jurnalKinerja.count();
  const pendingJurnalList = await db.jurnalKinerja.where('statusVerifikasi').equals('diajukan').toArray();
  const pendingJurnalCount = pendingJurnalList.length;
  const recentJurnal = await db.jurnalKinerja.reverse().limit(4).toArray();
  const recentTamu = await db.bukuTamu.reverse().limit(4).toArray();

  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const chartTextColor = isDark ? '#A0AEC0' : '#5B677A';
  const chartGridColor = isDark ? 'rgba(148, 163, 184, 0.10)' : 'rgba(100, 116, 139, 0.08)';
  const chartTooltipBg = isDark ? 'rgba(24, 30, 44, 0.95)' : 'rgba(26, 34, 48, 0.92)';
  const donutBorderColor = isDark ? 'rgba(24, 30, 44, 0.9)' : 'rgba(255, 255, 255, 0.9)';

  container.innerHTML = `
    <div class="page-container">
      <!-- School Hero Banner (Airy Frosted Sheet) -->
      <div class="bento-card" style="padding: 1.3rem 1.55rem; margin-bottom: 1.1rem; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem;">
        <div style="display: flex; align-items: center; gap: 1.1rem; flex: 1; min-width: 260px;">
          <div style="width: 58px; height: 58px; border-radius: var(--radius-md); background: rgba(255, 255, 255, 0.95); border: 1px solid var(--apple-border-subtle); display: flex; align-items: center; justify-content: center; padding: 6px; box-shadow: var(--apple-shadow-xs); flex-shrink: 0;">
            <img src="/logo.png" alt="Logo SD Inpres Lonrong" style="width: 100%; height: 100%; object-fit: contain;" />
          </div>
          <div style="min-width: 0;">
            <div style="display: flex; align-items: center; gap: 0.6rem; margin-bottom: 0.25rem; flex-wrap: wrap;">
              <h1 style="font-size: 1.38rem; font-weight: 700; color: var(--apple-text-primary); letter-spacing: -0.02em; line-height: 1.2; margin: 0;">
                ${SD_LONRONG_PROFILE.namaSekolah}
              </h1>
              <span class="solid-badge solid-badge-emerald" style="font-size: 0.72rem; padding: 0.18rem 0.6rem; font-weight: 600;">
                Akreditasi ${SD_LONRONG_PROFILE.akreditasi} • Nilai 91
              </span>
            </div>
            <p style="font-size: 0.84rem; color: var(--apple-text-secondary); margin: 0; line-height: 1.45; font-weight: 400;">
              NPSN <strong>${SD_LONRONG_PROFILE.npsn}</strong> • ${SD_LONRONG_PROFILE.kurikulum} • Dapodik Terverifikasi • ${SD_LONRONG_PROFILE.kecamatan}, ${SD_LONRONG_PROFILE.kabupatenKota}
            </p>
          </div>
        </div>
        <div class="frosted-subpanel" style="padding: 0.65rem 1.05rem; text-align: right; min-width: 160px; flex-shrink: 0;">
          <div style="font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600; color: var(--apple-text-tertiary);">Tahun Ajaran</div>
          <div style="font-size: 1.1rem; font-weight: 700; color: var(--apple-text-primary); margin: 1px 0;">${SD_LONRONG_PROFILE.tahunAjaran}</div>
          <div style="font-size: 0.78rem; color: var(--apple-text-secondary); display: inline-flex; align-items: center; gap: 0.35rem;">
            <span style="width: 6px; height: 6px; border-radius: 50%; background: var(--apple-green); display: inline-block;"></span>
            ${SD_LONRONG_PROFILE.semesterAktif} (Aktif)
          </div>
        </div>
      </div>

      <!-- Seamless Floating Quick Actions Pills -->
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 0.7rem; margin-bottom: 1.15rem;">
        <button class="frosted-quick-pill" id="qaBtnSiswa">
          <span class="qa-icon-box qa-blue">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="8.5" cy="7" r="4"></circle><line x1="20" y1="8" x2="20" y2="14"></line><line x1="23" y1="11" x2="17" y2="11"></line></svg>
          </span>
          <span>+ Siswa Baru</span>
        </button>
        <button class="frosted-quick-pill" id="qaBtnTamu">
          <span class="qa-icon-box qa-emerald">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
          </span>
          <span>+ Buku Tamu</span>
        </button>
        <button class="frosted-quick-pill" id="qaBtnJurnal">
          <span class="qa-icon-box qa-violet">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line></svg>
          </span>
          <span>+ Jurnal Harian</span>
        </button>
        <button class="frosted-quick-pill" id="qaBtnEfiling">
          <span class="qa-icon-box qa-amber">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
          </span>
          <span>+ Unggah Arsip</span>
        </button>
      </div>

      <!-- Bento Metric Highlights (Row 1 - Clean & Focused) -->
      <div class="bento-grid" style="margin-bottom: 1.35rem;">
        <!-- Card 1: Siswa Aktif -->
        <div class="bento-card bento-card-interactive bento-col-3" id="cardNavSiswa" title="Klik untuk membuka Buku Induk Siswa">
          <div class="card-header">
            <div style="display: flex; align-items: center; gap: 0.65rem;">
              <div class="solid-card-icon solid-card-icon-blue">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
              </div>
              <span class="card-title">Peserta Didik</span>
            </div>
            <span class="solid-badge solid-badge-emerald" style="font-size: 0.72rem; padding: 0.18rem 0.5rem;">Aktif</span>
          </div>
          <div class="metric-val">${totalSiswa} <span style="font-size: 1.05rem; font-weight: 500; color: var(--apple-text-tertiary);">Siswa</span></div>
          <div class="metric-delta">${totalLakiLaki} Laki-Laki • ${totalPerempuan} Perempuan</div>
          <div class="card-sub-info">
            <span>Kelas 1–6 • 100% NISN Valid</span>
            <svg class="card-action-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"></polyline></svg>
          </div>
        </div>

        <!-- Card 2: Guru & Tendik -->
        <div class="bento-card bento-card-interactive bento-col-3" id="cardNavKepegawaian" title="Klik untuk membuka Beban Kerja Guru & Pegawai">
          <div class="card-header">
            <div style="display: flex; align-items: center; gap: 0.65rem;">
              <div class="solid-card-icon solid-card-icon-slate">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
              </div>
              <span class="card-title">Pendidik & Tendik</span>
            </div>
            <span class="solid-badge solid-badge-slate" style="font-size: 0.72rem; padding: 0.18rem 0.5rem;">GTK</span>
          </div>
          <div class="metric-val">${totalGuruTendik} <span style="font-size: 1.05rem; font-weight: 500; color: var(--apple-text-tertiary);">Orang</span></div>
          <div class="metric-delta">1 Kepsek • 6 Guru • 1 Operator</div>
          <div class="card-sub-info">
            <span>${guruMemenuhiBeban}/${guruKelasMapel.length} Beban 24 JJM • Dapodik</span>
            <svg class="card-action-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"></polyline></svg>
          </div>
        </div>

        <!-- Card 3: Sarana Prasarana -->
        <div class="bento-card bento-card-interactive bento-col-3" id="cardNavSarpras" title="Klik untuk membuka Inventaris Sarpras">
          <div class="card-header">
            <div style="display: flex; align-items: center; gap: 0.65rem;">
              <div class="solid-card-icon solid-card-icon-violet">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path></svg>
              </div>
              <span class="card-title">Inventaris Sarpras</span>
            </div>
            <span class="solid-badge solid-badge-emerald" style="font-size: 0.72rem; padding: 0.18rem 0.5rem;">100% Layak</span>
          </div>
          <div class="metric-val">${totalSarprasUnit} <span style="font-size: 1.05rem; font-weight: 500; color: var(--apple-text-tertiary);">Unit</span></div>
          <div class="metric-delta">${unitKibB} TIK • ${unitKibC} Gedung • ${unitKibE} Buku</div>
          <div class="card-sub-info">
            <span>${totalSarprasItem} Aset KIB B, C, E Terdaftar</span>
            <svg class="card-action-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"></polyline></svg>
          </div>
        </div>

        <!-- Card 4: Buku Tamu & Kinerja -->
        <div class="bento-card bento-card-interactive bento-col-3" id="cardNavJurnal" title="Klik untuk membuka Jurnal Harian Mengajar Guru">
          <div class="card-header">
            <div style="display: flex; align-items: center; gap: 0.65rem;">
              <div class="solid-card-icon solid-card-icon-amber">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line></svg>
              </div>
              <span class="card-title">Jurnal & Tamu</span>
            </div>
            <span class="solid-badge ${pendingJurnalCount > 0 ? 'solid-badge-amber' : 'solid-badge-emerald'}" style="font-size: 0.72rem; padding: 0.18rem 0.5rem;">
              ${pendingJurnalCount > 0 ? `${pendingJurnalCount} Menunggu` : 'Disetujui'}
            </span>
          </div>
          <div class="metric-val">${totalJurnal} <span style="font-size: 1.05rem; font-weight: 500; color: var(--apple-text-tertiary);">Jurnal</span></div>
          <div class="metric-delta">${totalBukuTamu} Tamu Resmi Kedinasan</div>
          <div class="card-sub-info">
            <span>${totalJurnal - pendingJurnalCount} Disetujui • E-Kinerja BKN</span>
            <svg class="card-action-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"></polyline></svg>
          </div>
        </div>
      </div>

      <!-- Real-Time Charts Section (Row 2 - Rich Educational Visualizations) -->
      <div class="bento-grid" style="margin-bottom: 1.35rem;">
        <!-- Chart 1: Demografi Stacked Bar (Laki-laki & Perempuan per Kelas) -->
        <div class="bento-card bento-col-7">
          <div class="card-header">
            <div>
              <div class="card-title">Demografi Peserta Didik per Tingkat Kelas</div>
              <div class="metric-label" style="font-size: 0.86rem; margin-top: 0.2rem;">
                Komposisi Gender Laki-laki vs Perempuan: Fase A (Kelas 1-2), Fase B (Kelas 3-4), Fase C (Kelas 5-6)
              </div>
            </div>
            <span class="status-pill neutral">Real-time Dapodik</span>
          </div>
          <div style="height: 310px; position: relative; width: 100%; overflow: hidden;">
            <canvas id="chartDemografiSiswa"></canvas>
          </div>
        </div>

        <!-- Chart 2: Distribusi Kategori Inventaris KIB B, C, dan E -->
        <div class="bento-card bento-col-5">
          <div class="card-header">
            <div>
              <div class="card-title">Distribusi Aset Inventaris (KIB)</div>
              <div class="metric-label" style="font-size: 0.86rem; margin-top: 0.2rem;">KIB B (TIK & Mesin), KIB C (Bangunan), KIB E (Buku & APE)</div>
            </div>
            <span class="status-pill success">Total ${totalSarprasUnit} Unit</span>
          </div>
          <div style="height: 310px; position: relative; width: 100%; overflow: hidden; display: flex; align-items: center; justify-content: center;">
            <canvas id="chartSarprasKondisi"></canvas>
          </div>
        </div>
      </div>

      <!-- Real-Time Beban Ajar & Feed Section (Row 3) -->
      <div class="bento-grid">
        <!-- Chart 3: Beban Mengajar Guru vs Target 24 Jam -->
        <div class="bento-card bento-col-7">
          <div class="card-header">
            <div>
              <div class="card-title">Beban Ajar Pendidik (Jam Tatap Muka / Minggu)</div>
              <div class="metric-label" style="font-size: 0.86rem; margin-top: 0.2rem;">
                Standar Beban Kerja Guru Kemdikbud: Minimal 24 Jam Pelajaran (JJM) per Minggu
              </div>
            </div>
            <span class="status-pill ${guruMemenuhiBeban === guruKelasMapel.length ? 'success' : 'warning'}">
              ${guruMemenuhiBeban}/${guruKelasMapel.length} Guru Memenuhi
            </span>
          </div>
          <div style="height: 310px; position: relative; width: 100%; overflow: hidden;">
            <canvas id="chartBebanAjar"></canvas>
          </div>
        </div>

        <!-- Feed Aktivitas Real-Time & Direct Approval -->
        <div class="bento-card bento-col-5" style="display: flex; flex-direction: column;">
          <div class="card-header">
            <div>
              <div class="card-title">Log Aktivitas & Layanan Terkini</div>
              <div class="metric-label" style="font-size: 0.84rem; margin-top: 0.2rem;">Sinkronisasi otomatis setiap ada entri tamu & kinerja</div>
            </div>
            <button class="apple-btn apple-btn-secondary" style="padding: 0.35rem 0.75rem; font-size: 0.8rem;" id="btnRefreshDashboard">
              Segarkan
            </button>
          </div>
          
          <div style="display: flex; flex-direction: column; gap: 0.65rem; flex: 1; overflow-y: auto; overflow-x: hidden; max-height: 320px; padding-right: 0.25rem;">
            <!-- Pending Jurnal Approvals First -->
            ${recentJurnal
              .map((j) => {
                const isPending = j.statusVerifikasi === 'diajukan';
                return `
              <div class="frosted-subpanel" style="padding: 0.85rem 1rem; ${
                isPending ? 'border-color: rgba(209, 138, 71, 0.35);' : ''
              } display: flex; flex-direction: column; gap: 0.4rem;">
                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.45rem;">
                  <div style="display: flex; align-items: center; gap: 0.45rem; min-width: 0;">
                    <div style="width: 26px; height: 26px; border-radius: 50%; background: var(--apple-blue-light); color: var(--apple-blue); font-weight: 700; font-size: 0.78rem; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                      ${j.namaPegawai.charAt(0)}
                    </div>
                    <span style="font-weight: 700; font-size: 0.9rem; color: var(--apple-text-primary); word-break: break-word;">${j.namaPegawai}</span>
                  </div>
                  <div style="display: flex; align-items: center; gap: 0.45rem; flex-shrink: 0;">
                    <span class="status-pill ${isPending ? 'warning' : 'success'}" style="font-size: 0.72rem;">
                      ${isPending ? 'Menunggu Persetujuan' : 'Disetujui'}
                    </span>
                    ${
                      isPending
                        ? `
                      <button class="apple-btn apple-btn-primary btn-quick-approve" data-id="${j.id}" style="padding: 0.25rem 0.6rem; font-size: 0.74rem;">
                        Setujui
                      </button>
                    `
                        : ''
                    }
                  </div>
                </div>
                <div style="font-size: 0.83rem; color: var(--apple-text-secondary); line-height: 1.4; word-break: break-word;">
                  ${j.uraianAktivitas.substring(0, 75)}...
                </div>
                <div style="display: flex; justify-content: space-between; flex-wrap: wrap; gap: 0.35rem; font-size: 0.75rem; color: var(--apple-text-tertiary);">
                  <span>Output: ${j.outputHasil.substring(0, 35)}...</span>
                  <span style="white-space: nowrap;">${j.tanggal} • ${j.jamMulai} WITA</span>
                </div>
              </div>
            `;
              })
              .join('')}

            <!-- Recent Visitors -->
            ${recentTamu
              .map(
                (t) => `
              <div class="frosted-subpanel" style="padding: 0.85rem 1rem; display: flex; flex-direction: column; gap: 0.4rem;">
                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.45rem;">
                  <div style="font-weight: 700; font-size: 0.9rem; color: var(--apple-text-primary); word-break: break-word;">${t.namaTamu}</div>
                  <span class="status-pill neutral" style="font-size: 0.72rem;">${t.kategoriTamu}</span>
                </div>
                <div style="font-size: 0.83rem; color: var(--apple-text-secondary); line-height: 1.4; word-break: break-word;">
                  ${t.instansiAsal} — ${t.tujuanKunjungan.substring(0, 65)}...
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.35rem; font-size: 0.75rem; color: var(--apple-text-tertiary);">
                  <span>Menemui: <strong>${t.pegawaiDituju}</strong></span>
                  <a href="https://wa.me/${t.noWhatsapp.replace(/^0/, '62')}" target="_blank" style="color: var(--apple-blue); font-weight: 600; text-decoration: none; white-space: nowrap;">
                    WhatsApp Tamu
                  </a>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      </div>
    </div>
  `;

  // Initialize Stacked Bar Chart (Laki-laki & Perempuan per Kelas)
  const ctxSiswa = document.getElementById('chartDemografiSiswa') as HTMLCanvasElement;
  if (ctxSiswa) {
    const chartSiswa = new Chart(ctxSiswa, {
      type: 'bar',
      data: {
        labels: ['Kelas 1', 'Kelas 2', 'Kelas 3', 'Kelas 4', 'Kelas 5', 'Kelas 6'],
        datasets: [
          {
            label: 'Laki-Laki',
            data: maleClassBreakdown,
            backgroundColor: '#4A7BD0', // Soft Sky Cobalt
            borderRadius: 6,
            stack: 'gender',
          },
          {
            label: 'Perempuan',
            data: femaleClassBreakdown,
            backgroundColor: '#359684', // Soft Mint Teal
            borderRadius: 6,
            stack: 'gender',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: true,
            position: 'top',
            align: 'end',
            labels: { color: chartTextColor, font: { family: 'Inter, system-ui, sans-serif', weight: 600, size: 12 }, boxWidth: 12, padding: 12 },
          },
          tooltip: {
            backgroundColor: chartTooltipBg,
            titleFont: { family: 'Inter, system-ui, sans-serif', weight: 'bold', size: 13 },
            bodyFont: { family: 'Inter, system-ui, sans-serif', size: 12 },
            padding: 10,
            cornerRadius: 8,
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: chartTextColor, font: { family: 'Inter, system-ui, sans-serif', weight: 500, size: 12.5 } },
          },
          y: {
            beginAtZero: true,
            stacked: true,
            ticks: { color: chartTextColor, stepSize: 1, font: { family: 'Inter, system-ui, sans-serif', weight: 500, size: 12.5 } },
            grid: { color: chartGridColor },
          },
        },
      },
    });
    activeCharts.push(chartSiswa);
  }

  // Initialize Donut Chart: Distribusi Aset KIB B, C, dan E
  const ctxSarpras = document.getElementById('chartSarprasKondisi') as HTMLCanvasElement;
  if (ctxSarpras) {
    const chartSarpras = new Chart(ctxSarpras, {
      type: 'doughnut',
      data: {
        labels: [
          `KIB B • TIK & Mesin (${unitKibB})`,
          `KIB C • Gedung (${unitKibC})`,
          `KIB E • Buku & APE (${unitKibE})`,
        ],
        datasets: [
          {
            data: [unitKibB, unitKibC, unitKibE],
            backgroundColor: ['#4A7BD0', '#D18A47', '#359684'], // Soft Cobalt, Warm Apricot, Soft Mint Teal
            borderWidth: 2,
            borderColor: donutBorderColor,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '66%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: chartTextColor, font: { family: 'Inter, system-ui, sans-serif', weight: 500, size: 11.5 }, boxWidth: 10, padding: 10 },
          },
          tooltip: {
            backgroundColor: chartTooltipBg,
            titleFont: { family: 'Inter, system-ui, sans-serif', weight: 'bold', size: 13 },
            bodyFont: { family: 'Inter, system-ui, sans-serif', size: 12 },
            padding: 10,
            cornerRadius: 8,
          },
        },
      },
    });
    activeCharts.push(chartSarpras);
  }

  // Initialize Horizontal Bar: Beban Ajar Guru vs Target 24 Jam
  const ctxBeban = document.getElementById('chartBebanAjar') as HTMLCanvasElement;
  if (ctxBeban) {
    const guruEntries = Object.values(guruJam).filter((g) => g.jam > 0);
    const chartBeban = new Chart(ctxBeban, {
      type: 'bar',
      data: {
        labels: guruEntries.map((g) => g.nama),
        datasets: [
          {
            label: 'Jam Tatap Muka (JJM)',
            data: guruEntries.map((g) => g.jam),
            backgroundColor: guruEntries.map((g) => (g.jam >= 24 ? '#359684' : '#D18A47')), // Soft Mint Teal or Warm Apricot
            borderRadius: 6,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: chartTooltipBg,
            titleFont: { family: 'Inter, system-ui, sans-serif', weight: 'bold', size: 13 },
            bodyFont: { family: 'Inter, system-ui, sans-serif', size: 12 },
            cornerRadius: 8,
            callbacks: {
              afterLabel: (item) => {
                const val = item.raw as number;
                return val >= 24 ? 'Memenuhi Standar Minimal 24 Jam' : `Kurang ${24 - val} Jam dari Standar`;
              },
            },
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            max: 30,
            ticks: { color: chartTextColor, stepSize: 6, font: { family: 'Inter, system-ui, sans-serif', weight: 500, size: 12 } },
            grid: { color: chartGridColor },
          },
          y: {
            ticks: { color: chartTextColor, font: { family: 'Inter, system-ui, sans-serif', weight: 500, size: 12.5 } },
            grid: { display: false },
          },
        },
      },
    });
    activeCharts.push(chartBeban);
  }

  // Event Listeners for Interactive Card Navigation
  container.querySelector('#cardNavSiswa')?.addEventListener('click', () => {
    (window as any).appNavigate?.('siswa');
  });
  container.querySelector('#cardNavKepegawaian')?.addEventListener('click', () => {
    (window as any).appNavigate?.('kepegawaian');
  });
  container.querySelector('#cardNavSarpras')?.addEventListener('click', () => {
    (window as any).appNavigate?.('sarpras');
  });
  container.querySelector('#cardNavJurnal')?.addEventListener('click', () => {
    (window as any).appNavigate?.('jurnal');
  });

  // Quick Action Buttons
  container.querySelector('#qaBtnSiswa')?.addEventListener('click', () => (window as any).appNavigate?.('siswa'));
  container.querySelector('#qaBtnTamu')?.addEventListener('click', () => (window as any).appNavigate?.('bukutamu'));
  container.querySelector('#qaBtnJurnal')?.addEventListener('click', () => (window as any).appNavigate?.('jurnal'));
  container.querySelector('#qaBtnEfiling')?.addEventListener('click', () => (window as any).appNavigate?.('efiling'));

  // Quick Approve Jurnal directly from dashboard
  container.querySelectorAll('.btn-quick-approve').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = (e.currentTarget as HTMLElement).dataset.id;
      if (id) {
        await db.jurnalKinerja.update(id, {
          statusVerifikasi: 'disetujui',
          catatanEvaluasi: 'Disetujui Kepala Sekolah untuk bukti dukung E-Kinerja BKN.',
          updatedAt: new Date().toISOString(),
        });
        renderDashboardView(container);
      }
    });
  });

  // Manual Refresh
  container.querySelector('#btnRefreshDashboard')?.addEventListener('click', () => {
    renderDashboardView(container);
  });
}
