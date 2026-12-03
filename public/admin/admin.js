/**
 * ============================================================================
 * sweetiecherry 🍒 - Full-Control Admin Dashboard Controller (/admin)
 * แก้ไขได้ทุกส่วนของเว็บไซต์: ร้าน, สีธีม, สไตล์ปุ่ม, เปิด/ปิดโซน, ช่องทางชำระเงิน,
 * ใบเสร็จเอกลักษณ์, คำเตือน, ขั้นตอน, ช่องทางติดต่อ, เงื่อนไข, FAQ และ Backup JSON
 * ============================================================================
 */

(function () {
  'use strict';

  let config = null;
  let isDirty = false;
  let toastTimer = null;

  const $ = (id) => document.getElementById(id);

  // คลังสติกเกอร์น้องแมวเบเกอรี่ในตัวร้าน
  const BUILTIN_STICKERS = [
    { label: '🍞 น้องแมวขนมปัง (Bread Cat)', value: 'assets/stickers/bread-cat.webp' },
    { label: '🍪 กล่องคุกกี้น้องแมว (Cookie Tin Cat)', value: 'assets/stickers/cookie-tin-cat.webp' },
    { label: '☕ น้องแมวแก้วโกโก้ (Cocoa Cat)', value: 'assets/stickers/cocoa-cat.webp' },
    { label: '🎧 น้องแมวที่ครอบหูคุกกี้ (Earmuff Cat)', value: 'assets/stickers/earmuff-cat.webp' },
    { label: '🏠 บ้านขนมปังน้องแมว (Cat House)', value: 'assets/stickers/cat-house.webp' },
    { label: '🥨 น้องแมวเพรทเซล (Pretzel Cat)', value: 'assets/stickers/pretzel-cat.webp' },
    { label: '🎁 กล่องคุกกี้ (Cookie Tin)', value: 'assets/stickers/cookie-tin.webp' },
    { label: '🕯️ เทียนเชอร์รี่ (Cherry Candle)', value: 'assets/stickers/cherry-candle.webp' },
    { label: '🎀 เครื่องประดับ Kawaii Charms', value: 'assets/stickers/kawaii-charms.webp' },
    { label: '✨ ไม่ใช้สติกเกอร์ (ใช้อีโมจิแทน)', value: '' }
  ];

  // ชุดธีมสีสำเร็จรูป 4 โทนหวาน
  const COLOR_PRESETS = {
    cherry: {
      primaryColor: '#D6336C',
      deepColor: '#C8274F',
      pastelColor: '#FFD6E5',
      midColor: '#FFB8D0',
      bgColor: '#FFF5FA',
      textColor: '#7A2E45'
    },
    strawberry: {
      primaryColor: '#F06292',
      deepColor: '#D84374',
      pastelColor: '#FFE0EB',
      midColor: '#FFC1D6',
      bgColor: '#FFF8FB',
      textColor: '#7D3B50'
    },
    lavender: {
      primaryColor: '#A855C7',
      deepColor: '#8B3AA8',
      pastelColor: '#F0D9FA',
      midColor: '#DEB5F2',
      bgColor: '#FBF5FF',
      textColor: '#5B326B'
    },
    peach: {
      primaryColor: '#EA6A6A',
      deepColor: '#D14B4B',
      pastelColor: '#FFE0D6',
      midColor: '#FFC2B0',
      bgColor: '#FFF8F4',
      textColor: '#7A3D36'
    }
  };

  /* ==========================================================================
   * 1. Init & Authentication
   * ========================================================================== */
  async function init() {
    populateStickerSelect($('logo-sticker-select'));
    populateStickerSelect($('receipt-mascot-select'));
    bindTabs();
    bindAuthEvents();
    bindStaticFormInputs();
    bindThemeInputs();
    bindActionButtons();

    try {
      const res = await fetch('/api/admin/me', { cache: 'no-store' });
      const data = await res.json();
      if (data.authenticated) {
        await openDashboard();
      } else {
        showLoginView();
        if (data.configured === false) {
          showLoginError('ยังไม่ได้ตั้งค่ารหัสผ่าน ADMIN_PASSWORD บน Cloudflare Workers');
        }
      }
    } catch {
      showLoginView();
      showLoginError('ไม่สามารถเชื่อมต่อระบบหลังบ้านได้ กรุณาลองใหม่อีกครั้งค่ะ');
    }
  }

  function populateStickerSelect(selectEl) {
    if (!selectEl) return;
    selectEl.innerHTML = BUILTIN_STICKERS.filter((s) => s.value)
      .map((s) => `<option value="${escapeAttr(s.value)}">${escapeHtml(s.label)}</option>`)
      .join('');
  }

  function showLoginView() {
    $('login-view').hidden = false;
    $('dashboard-view').hidden = true;
  }

  async function openDashboard() {
    $('login-view').hidden = true;
    $('dashboard-view').hidden = false;
    await loadConfigIntoForm();
  }

  function showLoginError(msg) {
    const el = $('login-error');
    if (!el) return;
    el.textContent = msg;
    el.hidden = !msg;
  }

  function bindAuthEvents() {
    const form = $('login-form');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        showLoginError('');
        const password = $('admin-password-input').value;
        const btn = $('login-submit-btn');
        btn.disabled = true;
        btn.textContent = 'กำลังตรวจสอบ...';

        try {
          const res = await fetch('/api/admin/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password })
          });
          const data = await res.json();
          if (!res.ok || !data.ok) {
            showLoginError(data.error || 'รหัสผ่านไม่ถูกต้องค่ะ');
            return;
          }
          $('admin-password-input').value = '';
          showToast('เข้าสู่ระบบสำเร็จ 🍒');
          await openDashboard();
        } catch {
          showLoginError('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองใหม่ค่ะ');
        } finally {
          btn.disabled = false;
          btn.innerHTML = '<span>✨ เข้าสู่ระบบหลังบ้าน</span>';
        }
      });
    }

    const logoutBtn = $('logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        await fetch('/api/admin/logout', { method: 'POST' });
        setDirty(false);
        showLoginView();
        showToast('ออกจากระบบเรียบร้อยแล้วค่ะ');
      });
    }
  }

  /* ==========================================================================
   * 2. Load & Populate All 7 Tabs
   * ========================================================================== */
  async function loadConfigIntoForm() {
    const res = await fetch('/api/config', { cache: 'no-store' });
    if (!res.ok) {
      showToast('โหลดข้อมูลร้านไม่สำเร็จ กรุณารีเฟรชหน้าค่ะ');
      return;
    }
    config = await res.json();
    ensureConfigShape();
    populateAllForms();
    setDirty(false);
    updateLastUpdatedLabel();
  }

  function ensureConfigShape() {
    config.theme = Object.assign(
      {
        buttonStyle: 'biscuit',
        primaryColor: '#D6336C',
        deepColor: '#C8274F',
        pastelColor: '#FFD6E5',
        midColor: '#FFB8D0',
        bgColor: '#FFF5FA',
        textColor: '#7A2E45',
        showFloatingDecor: true,
        showStickers: true,
        showGinghamBg: true
      },
      config.theme || {}
    );

    config.sections = Object.assign(
      {
        warnings: true,
        memo: true,
        channels: true,
        steps: true,
        receipt: true,
        conditions: true,
        faq: true
      },
      config.sections || {}
    );

    config.shop = Object.assign(
      {
        name: 'sweetiecherry',
        brandTag: 'How to pay cutie 🍒',
        pageTitle: 'sweetiecherry 🍒 | รวมช่องทางการชำระเงิน (How to pay cutie)',
        logoImage: 'assets/stickers/bread-cat.webp',
        heroTitle: 'How to pay cutie',
        heroBadge: '👻 Sweet & Spooky Pay 🎃',
        welcomeMessage: '',
        bannerFallback: 'assets/banner.jpg',
        accountNamePrefix: 'Name Account :',
        accountName: 'Pimpisa N.',
        verifiedBadge: '✓ บัญชีร้านแท้',
        memoHeading: '📝 บันทึกช่วยจำ (โน้ตสลิปก่อนโอน)',
        memoRequiredBadge: 'บังคับระบุทุกยอดโอน ✨',
        memoPrefix: 'กำกับสลิป :',
        slipMemo: 'ใช้บริการร้านคุณจิน',
        memoCopyBtnText: 'คัดลอกข้อความโน้ตสลิป',
        toastCopiedTitle: 'คัดลอกแล้ว 🍒',
        footerLogo: '🍒 sweetiecherry 🎀',
        footerTagline: 'Thank you for your support ~ ขอบคุณที่อุดหนุนร้านคุณจินนะคะ',
        footerCopyright: '© 2026 sweetiecherry (Pimpisa N.) All rights reserved. 👻🎃🧁'
      },
      config.shop || {}
    );

    config.texts = Object.assign(
      {
        channelsTitle: '🎀 ช่องทางการชำระเงิน 🍒',
        channelsSubtitle: 'เลือกช่องทางที่สะดวก กดคัดลอกเลขบัญชีหรือดาวน์โหลด QR ได้เลยค่ะ',
        stepsTitle: '🎃 ขั้นตอนการชำระเงิน 4 ขั้นตอน 👻',
        stepsSubtitle: 'ทำตามขั้นตอนนี้เพื่อให้แอดมินตรวจสอบยอดได้ไวที่สุดนะคะ',
        conditionsTitle: '📌 เงื่อนไขการชำระเงิน',
        conditionsSubtitle: 'ข้อตกลงและเวลาทำการของร้าน sweetiecherry',
        faqTitle: '🐰 คำถามที่พบบ่อย (FAQ) 💭',
        faqSubtitle: 'กดที่หัวข้อคำถามเพื่อเปิดอ่านคำตอบได้เลยค่ะ'
      },
      config.texts || {}
    );

    config.receipt = Object.assign(
      {
        sectionTitle: '💌 แจ้งโอนเงิน & ส่งสลิป',
        sectionSubtitle: 'กรอกข้อมูลด้านล่างเพื่อสร้างใบเสร็จร้าน sweetiecherry แล้วกดส่งสลิปทาง LINE ได้เลยค่ะ',
        previewTitle: '🧾 ใบเสร็จร้าน sweetiecherry',
        previewHint: 'อัปเดตอัตโนมัติ • บันทึกเป็นรูปได้',
        mascotImage: 'assets/stickers/cookie-tin-cat.webp',
        brandSubtitle: 'SWEET & SPOOKY PATISSERIE • K.JIN SHOP',
        serialPrefix: 'SC',
        stampTop: '🍒 SWEETIE 🍒',
        stampMid: 'CUTIE PAY',
        stampBot: '★ VERIFIED ★',
        thankYouText: 'THANK YOU CUTIE ♡ ขอบคุณที่อุดหนุนร้านคุณจินนะคะ 👻🧁',
        placeholderName: 'เช่น คุณเชอร์รี่ (@cherry_cute)',
        placeholderOrder: 'เช่น คอมมิชชันรูปโปรไฟล์ / ออเดอร์ #01',
        placeholderAmount: 'เช่น 350'
      },
      config.receipt || {}
    );

    config.contacts = Object.assign(
      {
        showLine: true,
        lineId: '@sweetiecherry',
        lineUrl: 'https://line.me/R/ti/p/@sweetiecherry',
        showFacebook: true,
        facebookName: 'sweetiecherry',
        facebookUrl: 'https://facebook.com/',
        showInstagram: true,
        instagramName: 'sweetiecherry',
        instagramUrl: 'https://instagram.com/',
        showX: true,
        xName: '@sweetiecherry',
        xUrl: 'https://x.com/',
        showTiktok: false,
        tiktokName: '@sweetiecherry',
        tiktokUrl: 'https://tiktok.com/'
      },
      config.contacts || {}
    );

    config.warnings = Array.isArray(config.warnings) ? config.warnings : [];
    config.channels = Array.isArray(config.channels) ? config.channels : [];
    config.steps = Array.isArray(config.steps) ? config.steps : [];
    config.conditions = Array.isArray(config.conditions) ? config.conditions : [];
    config.faqs = Array.isArray(config.faqs) ? config.faqs : [];
  }

  function populateAllForms() {
    // TAB 1: Shop
    const sh = config.shop;
    setVal('shop-name', sh.name);
    setVal('shop-brand-tag', sh.brandTag);
    setVal('shop-page-title', sh.pageTitle);
    setVal('shop-hero-title', sh.heroTitle);
    setVal('shop-welcome', sh.welcomeMessage);
    setVal('shop-hero-badge', sh.heroBadge);
    setVal('shop-account-prefix', sh.accountNamePrefix);
    setVal('shop-account-name', sh.accountName);
    setVal('shop-verified-badge', sh.verifiedBadge);
    setVal('shop-memo-heading', sh.memoHeading);
    setVal('shop-memo-required', sh.memoRequiredBadge);
    setVal('shop-memo-prefix', sh.memoPrefix);
    setVal('shop-slip-memo', sh.slipMemo);
    setVal('shop-memo-btn', sh.memoCopyBtnText);
    setVal('shop-toast-title', sh.toastCopiedTitle);
    setVal('shop-footer-logo', sh.footerLogo);
    setVal('shop-footer-tagline', sh.footerTagline);
    setVal('shop-footer-copyright', sh.footerCopyright);

    $('logo-preview').src = resolveAssetUrl(sh.logoImage || 'assets/stickers/bread-cat.webp');
    if (BUILTIN_STICKERS.some((s) => s.value === sh.logoImage)) {
      $('logo-sticker-select').value = sh.logoImage;
    }
    $('banner-preview').src = resolveAssetUrl(sh.bannerFallback || 'assets/banner.jpg');

    // TAB 2: Theme & Sections
    const t = config.theme;
    const radio = document.querySelector(`input[name="buttonStyle"][value="${t.buttonStyle || 'biscuit'}"]`);
    if (radio) radio.checked = true;
    syncColorInputsFromTheme();

    $('toggle-floating-decor').checked = t.showFloatingDecor !== false;
    $('toggle-stickers').checked = t.showStickers !== false;
    $('toggle-gingham-bg').checked = t.showGinghamBg !== false;

    const s = config.sections;
    $('sec-warnings').checked = s.warnings !== false;
    $('sec-memo').checked = s.memo !== false;
    $('sec-channels').checked = s.channels !== false;
    $('sec-steps').checked = s.steps !== false;
    $('sec-receipt').checked = s.receipt !== false;
    $('sec-conditions').checked = s.conditions !== false;
    $('sec-faq').checked = s.faq !== false;

    // TAB 3: Channels & Texts
    setVal('text-channels-title', config.texts.channelsTitle);
    setVal('text-channels-sub', config.texts.channelsSubtitle);
    renderChannelsEditor();

    // TAB 4: Receipt
    const r = config.receipt;
    setVal('receipt-section-title', r.sectionTitle);
    setVal('receipt-section-sub', r.sectionSubtitle);
    setVal('receipt-preview-title', r.previewTitle);
    setVal('receipt-preview-hint', r.previewHint);
    setVal('receipt-brand-sub', r.brandSubtitle);
    setVal('receipt-serial-prefix', r.serialPrefix);
    setVal('receipt-stamp-top', r.stampTop);
    setVal('receipt-stamp-mid', r.stampMid);
    setVal('receipt-stamp-bot', r.stampBot);
    setVal('receipt-thankyou', r.thankYouText);
    setVal('receipt-ph-name', r.placeholderName);
    setVal('receipt-ph-order', r.placeholderOrder);
    setVal('receipt-ph-amount', r.placeholderAmount);
    $('receipt-mascot-preview').src = resolveAssetUrl(r.mascotImage || 'assets/stickers/cookie-tin-cat.webp');
    if (BUILTIN_STICKERS.some((st) => st.value === r.mascotImage)) {
      $('receipt-mascot-select').value = r.mascotImage;
    }

    // TAB 5: Warnings & Steps
    setVal('text-steps-title', config.texts.stepsTitle);
    setVal('text-steps-sub', config.texts.stepsSubtitle);
    renderWarningsEditor();
    renderStepsEditor();

    // TAB 6: Contacts
    const c = config.contacts;
    $('contact-show-line').checked = c.showLine !== false;
    setVal('contact-line-id', c.lineId);
    setVal('contact-line-url', c.lineUrl);

    $('contact-show-fb').checked = c.showFacebook !== false;
    setVal('contact-fb-name', c.facebookName);
    setVal('contact-fb-url', c.facebookUrl);

    $('contact-show-ig').checked = c.showInstagram !== false;
    setVal('contact-ig-name', c.instagramName);
    setVal('contact-ig-url', c.instagramUrl);

    $('contact-show-x').checked = c.showX !== false;
    setVal('contact-x-name', c.xName);
    setVal('contact-x-url', c.xUrl);

    $('contact-show-tiktok').checked = c.showTiktok === true;
    setVal('contact-tiktok-name', c.tiktokName);
    setVal('contact-tiktok-url', c.tiktokUrl);

    // TAB 7: Conditions & FAQs
    setVal('text-conditions-title', config.texts.conditionsTitle);
    setVal('text-conditions-sub', config.texts.conditionsSubtitle);
    setVal('text-faq-title', config.texts.faqTitle);
    setVal('text-faq-sub', config.texts.faqSubtitle);
    renderConditionsEditor();
    renderFaqsEditor();
  }

  function syncColorInputsFromTheme() {
    const t = config.theme;
    const pairs = [
      ['theme-primary', 'theme-primary-hex', t.primaryColor],
      ['theme-deep', 'theme-deep-hex', t.deepColor],
      ['theme-pastel', 'theme-pastel-hex', t.pastelColor],
      ['theme-mid', 'theme-mid-hex', t.midColor],
      ['theme-bg', 'theme-bg-hex', t.bgColor],
      ['theme-text', 'theme-text-hex', t.textColor]
    ];
    pairs.forEach(([inputId, hexId, val]) => {
      const v = val || '#D6336C';
      $(inputId).value = v;
      $(hexId).textContent = v.toUpperCase();
    });
  }

  function updateLastUpdatedLabel() {
    const label = $('last-updated-label');
    if (!label) return;
    if (config?._updatedAt) {
      const dt = new Date(config._updatedAt);
      label.textContent = `อัปเดตล่าสุด: ${dt.toLocaleString('th-TH')}`;
    } else {
      label.textContent = 'แก้ไขได้ทุกส่วน • บันทึกแล้วอัปเดตหน้าเว็บทันที';
    }
  }

  /* ==========================================================================
   * 3. Dynamic List Editors (with Reorder ⬆️⬇️ + Per-Channel QR Upload)
   * ========================================================================== */
  function moveItem(arr, fromIdx, delta) {
    const toIdx = fromIdx + delta;
    if (toIdx < 0 || toIdx >= arr.length) return;
    const [item] = arr.splice(fromIdx, 1);
    arr.splice(toIdx, 0, item);
    setDirty(true);
  }

  function renderChannelsEditor() {
    const container = $('channels-editor-list');
    container.innerHTML = '';

    config.channels.forEach((ch, idx) => {
      const isEnabled = ch.enabled !== false;
      const box = document.createElement('div');
      box.className = `item-box ${isEnabled ? '' : 'channel-disabled'}`;
      const qrPreviewUrl = resolveAssetUrl(ch.qrImagePng || '/assets/qr-code.png');

      box.innerHTML = `
        <div class="item-box-header">
          <span class="item-box-title">${idx + 1}. ${escapeHtml(ch.name || 'ช่องทางใหม่')}</span>
          <div class="item-box-controls">
            <button type="button" class="btn-move js-ch-up" ${idx === 0 ? 'disabled' : ''} title="เลื่อนขึ้น">⬆️</button>
            <button type="button" class="btn-move js-ch-down" ${idx === config.channels.length - 1 ? 'disabled' : ''} title="เลื่อนลง">⬇️</button>
            <label class="toggle-switch">
              <input type="checkbox" class="js-ch-enabled" ${isEnabled ? 'checked' : ''} />
              <span class="${isEnabled ? 'toggle-label-on' : 'toggle-label-off'}">
                ${isEnabled ? 'เปิดใช้งาน' : 'ปิดชั่วคราว'}
              </span>
            </label>
            <button type="button" class="btn-remove js-ch-delete">🗑️ ลบ</button>
          </div>
        </div>

        <div class="form-grid-2">
          <label class="field-group">
            <span class="field-label">ประเภทช่องทาง</span>
            <select class="admin-select js-ch-field" data-key="category">
              <option value="qr" ${ch.category === 'qr' ? 'selected' : ''}>📷 สแกน QR (PromptPay)</option>
              <option value="bank" ${ch.category === 'bank' ? 'selected' : ''}>🏦 ธนาคาร</option>
              <option value="wallet" ${ch.category === 'wallet' ? 'selected' : ''}>👛 วอลเล็ต</option>
            </select>
          </label>
          <label class="field-group">
            <span class="field-label">ป้ายสั้นมุมซ้ายบน (เช่น Scan, K Plus, WALLET)</span>
            <input type="text" class="admin-input js-ch-field" data-key="badgeText" value="${escapeAttr(ch.badgeText || '')}" />
          </label>
          <label class="field-group">
            <span class="field-label">ชื่อช่องทางหลัก</span>
            <input type="text" class="admin-input js-ch-field" data-key="name" value="${escapeAttr(ch.name || '')}" />
          </label>
          <label class="field-group">
            <span class="field-label">คำอธิบายย่อย</span>
            <input type="text" class="admin-input js-ch-field" data-key="subName" value="${escapeAttr(ch.subName || '')}" />
          </label>
          <label class="field-group">
            <span class="field-label">ชื่อบัญชี</span>
            <input type="text" class="admin-input js-ch-field" data-key="accountName" value="${escapeAttr(ch.accountName || '')}" />
          </label>
          <label class="field-group">
            <span class="field-label">เลขบัญชี / เบอร์ที่แสดงบนการ์ด</span>
            <input type="text" class="admin-input js-ch-field" data-key="accountNumber" value="${escapeAttr(ch.accountNumber || '')}" />
          </label>
          <label class="field-group">
            <span class="field-label">เลขที่จะถูกคัดลอกเมื่อลูกค้ากดปุ่ม</span>
            <input type="text" class="admin-input js-ch-field" data-key="copyValue" value="${escapeAttr(ch.copyValue || '')}" />
          </label>
          <label class="field-group">
            <span class="field-label">ข้อความบนปุ่มคัดลอก</span>
            <input type="text" class="admin-input js-ch-field" data-key="copyButtonText" value="${escapeAttr(ch.copyButtonText || 'คัดลอกเลขบัญชี')}" />
          </label>
        </div>

        <label class="field-group">
          <span class="field-label">ข้อความแจ้งลูกค้าเมื่อปิดช่องทางนี้ชั่วคราว</span>
          <input type="text" class="admin-input js-ch-field" data-key="disabledReason" value="${escapeAttr(ch.disabledReason || '')}" placeholder="เช่น ปิดปรับปรุงชั่วคราว" />
        </label>

        ${
          ch.category === 'qr'
            ? `
              <div class="media-upload-row">
                <img src="${escapeAttr(qrPreviewUrl)}" alt="ตัวอย่าง QR" class="qr-preview-img js-qr-preview" />
                <div class="media-upload-controls">
                  <span class="field-label">🖼️ รูป QR Code ประจำช่องทางนี้</span>
                  <label class="btn-soft upload-label">
                    <span>📤 อัปโหลดรูป QR ใหม่</span>
                    <input type="file" class="js-qr-file-input" accept="image/png,image/jpeg,image/webp" hidden />
                  </label>
                  <span class="upload-status js-qr-upload-status"></span>
                </div>
              </div>
            `
            : ''
        }
      `;

      box.querySelector('.js-ch-up').addEventListener('click', () => {
        moveItem(config.channels, idx, -1);
        renderChannelsEditor();
      });
      box.querySelector('.js-ch-down').addEventListener('click', () => {
        moveItem(config.channels, idx, 1);
        renderChannelsEditor();
      });
      box.querySelector('.js-ch-enabled').addEventListener('change', (e) => {
        ch.enabled = e.target.checked;
        setDirty(true);
        renderChannelsEditor();
      });
      box.querySelector('.js-ch-delete').addEventListener('click', () => {
        if (!confirm(`ต้องการลบช่องทาง "${ch.name || 'นี้'}" ใช่ไหมคะ?`)) return;
        config.channels.splice(idx, 1);
        setDirty(true);
        renderChannelsEditor();
      });

      box.querySelectorAll('.js-ch-field').forEach((input) => {
        input.addEventListener('input', (e) => {
          const key = input.dataset.key;
          ch[key] = e.target.value;
          if (key === 'category') {
            ch.categoryLabel = e.target.value === 'qr' ? 'สแกน QR' : e.target.value === 'bank' ? 'ธนาคาร' : 'วอลเล็ต';
            renderChannelsEditor();
          }
          if (key === 'name') {
            box.querySelector('.item-box-title').textContent = `${idx + 1}. ${e.target.value || 'ช่องทางใหม่'}`;
          }
          if (key === 'accountNumber') {
            const digitsOnly = e.target.value.replace(/[^0-9]/g, '');
            if (digitsOnly) {
              ch.copyValue = digitsOnly;
              const copyInput = box.querySelector('[data-key="copyValue"]');
              if (copyInput) copyInput.value = digitsOnly;
            }
          }
          setDirty(true);
        });
      });

      const qrFileInput = box.querySelector('.js-qr-file-input');
      if (qrFileInput) {
        qrFileInput.addEventListener('change', async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const statusEl = box.querySelector('.js-qr-upload-status');
          statusEl.textContent = 'กำลังอัปโหลด...';

          const safeSlot = ('qr-' + String(ch.id || idx).replace(/[^a-z0-9_-]/gi, '')).slice(0, 40);
          const result = await uploadMediaFile(safeSlot, file);
          if (result.ok) {
            ch.qrImagePng = result.url;
            ch.qrImageWebp = '';
            box.querySelector('.js-qr-preview').src = result.url;
            statusEl.textContent = '✓ อัปโหลดแล้ว (อย่าลืมกดปุ่มบันทึกด้านล่างนะคะ)';
            setDirty(true);
            showToast('อัปโหลดรูป QR เรียบร้อย 🍒 กดบันทึกเพื่อเผยแพร่');
          } else {
            statusEl.textContent = `❌ ${result.error}`;
          }
          e.target.value = '';
        });
      }

      container.appendChild(box);
    });
  }

  function renderWarningsEditor() {
    const container = $('warnings-editor-list');
    container.innerHTML = '';

    config.warnings.forEach((w, idx) => {
      const box = document.createElement('div');
      box.className = 'item-box';
      box.innerHTML = `
        <div class="item-box-header">
          <span class="item-box-title">ป้ายคำเตือน #${idx + 1}</span>
          <div class="item-box-controls">
            <button type="button" class="btn-move js-w-up" ${idx === 0 ? 'disabled' : ''}>⬆️</button>
            <button type="button" class="btn-move js-w-down" ${idx === config.warnings.length - 1 ? 'disabled' : ''}>⬇️</button>
            <button type="button" class="btn-remove js-del-warning">🗑️ ลบ</button>
          </div>
        </div>
        <div class="form-grid-2">
          <label class="field-group">
            <span class="field-label">ไอคอนอีโมจิ</span>
            <input type="text" class="admin-input js-w-field" data-key="icon" value="${escapeAttr(w.icon || '❗')}" />
          </label>
          <label class="field-group">
            <span class="field-label">ป้ายแท็กสั้น (เช่น สำคัญมาก!)</span>
            <input type="text" class="admin-input js-w-field" data-key="badge" value="${escapeAttr(w.badge || '')}" />
          </label>
          <label class="field-group">
            <span class="field-label">หัวข้อคำเตือน</span>
            <input type="text" class="admin-input js-w-field" data-key="title" value="${escapeAttr(w.title || '')}" />
          </label>
          <label class="field-group">
            <span class="field-label">รายละเอียดใต้หัวข้อ</span>
            <input type="text" class="admin-input js-w-field" data-key="subtitle" value="${escapeAttr(w.subtitle || '')}" />
          </label>
        </div>
      `;

      box.querySelector('.js-w-up').addEventListener('click', () => {
        moveItem(config.warnings, idx, -1);
        renderWarningsEditor();
      });
      box.querySelector('.js-w-down').addEventListener('click', () => {
        moveItem(config.warnings, idx, 1);
        renderWarningsEditor();
      });
      box.querySelector('.js-del-warning').addEventListener('click', () => {
        config.warnings.splice(idx, 1);
        setDirty(true);
        renderWarningsEditor();
      });
      box.querySelectorAll('.js-w-field').forEach((el) => {
        el.addEventListener('input', (e) => {
          w[el.dataset.key] = e.target.value;
          setDirty(true);
        });
      });

      container.appendChild(box);
    });
  }

  function renderStepsEditor() {
    const container = $('steps-editor-list');
    container.innerHTML = '';

    config.steps.forEach((step, idx) => {
      const box = document.createElement('div');
      box.className = 'item-box';
      const stickerOptions = BUILTIN_STICKERS.map(
        (st) => `<option value="${escapeAttr(st.value)}" ${(step.sticker || '') === st.value ? 'selected' : ''}>${escapeHtml(st.label)}</option>`
      ).join('');

      box.innerHTML = `
        <div class="item-box-header">
          <div style="display:flex;align-items:center;gap:10px;">
            ${step.sticker ? `<img src="${escapeAttr(resolveAssetUrl(step.sticker))}" alt="" class="step-sticker-thumb" />` : ''}
            <span class="item-box-title">ขั้นตอนที่ ${idx + 1}</span>
          </div>
          <div class="item-box-controls">
            <button type="button" class="btn-move js-s-up" ${idx === 0 ? 'disabled' : ''}>⬆️</button>
            <button type="button" class="btn-move js-s-down" ${idx === config.steps.length - 1 ? 'disabled' : ''}>⬇️</button>
            <button type="button" class="btn-remove js-del-step">🗑️ ลบ</button>
          </div>
        </div>
        <div class="form-grid-2">
          <label class="field-group">
            <span class="field-label">หัวข้อขั้นตอน</span>
            <input type="text" class="admin-input js-s-field" data-key="title" value="${escapeAttr(step.title || '')}" />
          </label>
          <label class="field-group">
            <span class="field-label">สติกเกอร์ประกอบขั้นตอนนี้</span>
            <select class="admin-select js-s-sticker">${stickerOptions}</select>
          </label>
        </div>
        <div class="form-grid-2">
          <label class="field-group">
            <span class="field-label">คำอธิบาย</span>
            <input type="text" class="admin-input js-s-field" data-key="desc" value="${escapeAttr(step.desc || '')}" />
          </label>
          <label class="field-group">
            <span class="field-label">อีโมจิสำรอง (ใช้เมื่อเลือกไม่ใช้สติกเกอร์)</span>
            <input type="text" class="admin-input js-s-field" data-key="icon" value="${escapeAttr(step.icon || '🍒')}" />
          </label>
        </div>
      `;

      box.querySelector('.js-s-up').addEventListener('click', () => {
        moveItem(config.steps, idx, -1);
        renderStepsEditor();
      });
      box.querySelector('.js-s-down').addEventListener('click', () => {
        moveItem(config.steps, idx, 1);
        renderStepsEditor();
      });
      box.querySelector('.js-del-step').addEventListener('click', () => {
        config.steps.splice(idx, 1);
        setDirty(true);
        renderStepsEditor();
      });
      box.querySelector('.js-s-sticker').addEventListener('change', (e) => {
        step.sticker = e.target.value;
        setDirty(true);
        renderStepsEditor();
      });
      box.querySelectorAll('.js-s-field').forEach((el) => {
        el.addEventListener('input', (e) => {
          step[el.dataset.key] = e.target.value;
          setDirty(true);
        });
      });

      container.appendChild(box);
    });
  }

  function renderConditionsEditor() {
    const container = $('conditions-editor-list');
    container.innerHTML = '';

    config.conditions.forEach((cond, idx) => {
      const box = document.createElement('div');
      box.className = 'item-box';
      box.innerHTML = `
        <div class="item-box-header">
          <span class="item-box-title">เงื่อนไข #${idx + 1}</span>
          <div class="item-box-controls">
            <button type="button" class="btn-move js-c-up" ${idx === 0 ? 'disabled' : ''}>⬆️</button>
            <button type="button" class="btn-move js-c-down" ${idx === config.conditions.length - 1 ? 'disabled' : ''}>⬇️</button>
            <button type="button" class="btn-remove js-del-cond">🗑️ ลบ</button>
          </div>
        </div>
        <div class="form-grid-2">
          <label class="field-group">
            <span class="field-label">ไอคอนอีโมจิ</span>
            <input type="text" class="admin-input js-c-field" data-key="icon" value="${escapeAttr(cond.icon || '📌')}" />
          </label>
          <label class="field-group">
            <span class="field-label">หัวข้อเงื่อนไข</span>
            <input type="text" class="admin-input js-c-field" data-key="title" value="${escapeAttr(cond.title || '')}" />
          </label>
        </div>
        <label class="field-group">
          <span class="field-label">รายละเอียดเงื่อนไข</span>
          <textarea class="admin-textarea js-c-field" data-key="text" rows="2">${escapeHtml(cond.text || '')}</textarea>
        </label>
      `;

      box.querySelector('.js-c-up').addEventListener('click', () => {
        moveItem(config.conditions, idx, -1);
        renderConditionsEditor();
      });
      box.querySelector('.js-c-down').addEventListener('click', () => {
        moveItem(config.conditions, idx, 1);
        renderConditionsEditor();
      });
      box.querySelector('.js-del-cond').addEventListener('click', () => {
        config.conditions.splice(idx, 1);
        setDirty(true);
        renderConditionsEditor();
      });
      box.querySelectorAll('.js-c-field').forEach((el) => {
        el.addEventListener('input', (e) => {
          cond[el.dataset.key] = e.target.value;
          setDirty(true);
        });
      });

      container.appendChild(box);
    });
  }

  function renderFaqsEditor() {
    const container = $('faqs-editor-list');
    container.innerHTML = '';

    config.faqs.forEach((faq, idx) => {
      const box = document.createElement('div');
      box.className = 'item-box';
      box.innerHTML = `
        <div class="item-box-header">
          <span class="item-box-title">คำถาม #${idx + 1}</span>
          <div class="item-box-controls">
            <button type="button" class="btn-move js-f-up" ${idx === 0 ? 'disabled' : ''}>⬆️</button>
            <button type="button" class="btn-move js-f-down" ${idx === config.faqs.length - 1 ? 'disabled' : ''}>⬇️</button>
            <button type="button" class="btn-remove js-del-faq">🗑️ ลบ</button>
          </div>
        </div>
        <label class="field-group">
          <span class="field-label">คำถาม</span>
          <input type="text" class="admin-input js-f-field" data-key="question" value="${escapeAttr(faq.question || '')}" />
        </label>
        <label class="field-group">
          <span class="field-label">คำตอบ</span>
          <textarea class="admin-textarea js-f-field" data-key="answer" rows="2">${escapeHtml(faq.answer || '')}</textarea>
        </label>
      `;

      box.querySelector('.js-f-up').addEventListener('click', () => {
        moveItem(config.faqs, idx, -1);
        renderFaqsEditor();
      });
      box.querySelector('.js-f-down').addEventListener('click', () => {
        moveItem(config.faqs, idx, 1);
        renderFaqsEditor();
      });
      box.querySelector('.js-del-faq').addEventListener('click', () => {
        config.faqs.splice(idx, 1);
        setDirty(true);
        renderFaqsEditor();
      });
      box.querySelectorAll('.js-f-field').forEach((el) => {
        el.addEventListener('input', (e) => {
          faq[el.dataset.key] = e.target.value;
          setDirty(true);
        });
      });

      container.appendChild(box);
    });
  }

  /* ==========================================================================
   * 4. Static Inputs, Theme Pickers, Uploads & Backup Actions
   * ========================================================================== */
  function bindStaticFormInputs() {
    const bindField = (id, getter, key) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('input', (e) => {
        if (!config) return;
        getter()[key] = e.target.value;
        setDirty(true);
      });
    };

    const bindCheck = (id, getter, key) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('change', (e) => {
        if (!config) return;
        getter()[key] = e.target.checked;
        setDirty(true);
      });
    };

    // Shop fields
    bindField('shop-name', () => config.shop, 'name');
    bindField('shop-brand-tag', () => config.shop, 'brandTag');
    bindField('shop-page-title', () => config.shop, 'pageTitle');
    bindField('shop-hero-title', () => config.shop, 'heroTitle');
    bindField('shop-welcome', () => config.shop, 'welcomeMessage');
    bindField('shop-hero-badge', () => config.shop, 'heroBadge');
    bindField('shop-account-prefix', () => config.shop, 'accountNamePrefix');
    bindField('shop-account-name', () => config.shop, 'accountName');
    bindField('shop-verified-badge', () => config.shop, 'verifiedBadge');
    bindField('shop-memo-heading', () => config.shop, 'memoHeading');
    bindField('shop-memo-required', () => config.shop, 'memoRequiredBadge');
    bindField('shop-memo-prefix', () => config.shop, 'memoPrefix');
    bindField('shop-slip-memo', () => config.shop, 'slipMemo');
    bindField('shop-memo-btn', () => config.shop, 'memoCopyBtnText');
    bindField('shop-toast-title', () => config.shop, 'toastCopiedTitle');
    bindField('shop-footer-logo', () => config.shop, 'footerLogo');
    bindField('shop-footer-tagline', () => config.shop, 'footerTagline');
    bindField('shop-footer-copyright', () => config.shop, 'footerCopyright');

    // Section titles/subtitles
    bindField('text-channels-title', () => config.texts, 'channelsTitle');
    bindField('text-channels-sub', () => config.texts, 'channelsSubtitle');
    bindField('text-steps-title', () => config.texts, 'stepsTitle');
    bindField('text-steps-sub', () => config.texts, 'stepsSubtitle');
    bindField('text-conditions-title', () => config.texts, 'conditionsTitle');
    bindField('text-conditions-sub', () => config.texts, 'conditionsSubtitle');
    bindField('text-faq-title', () => config.texts, 'faqTitle');
    bindField('text-faq-sub', () => config.texts, 'faqSubtitle');

    // Receipt fields
    bindField('receipt-section-title', () => config.receipt, 'sectionTitle');
    bindField('receipt-section-sub', () => config.receipt, 'sectionSubtitle');
    bindField('receipt-preview-title', () => config.receipt, 'previewTitle');
    bindField('receipt-preview-hint', () => config.receipt, 'previewHint');
    bindField('receipt-brand-sub', () => config.receipt, 'brandSubtitle');
    bindField('receipt-serial-prefix', () => config.receipt, 'serialPrefix');
    bindField('receipt-stamp-top', () => config.receipt, 'stampTop');
    bindField('receipt-stamp-mid', () => config.receipt, 'stampMid');
    bindField('receipt-stamp-bot', () => config.receipt, 'stampBot');
    bindField('receipt-thankyou', () => config.receipt, 'thankYouText');
    bindField('receipt-ph-name', () => config.receipt, 'placeholderName');
    bindField('receipt-ph-order', () => config.receipt, 'placeholderOrder');
    bindField('receipt-ph-amount', () => config.receipt, 'placeholderAmount');

    // Contacts fields + toggles
    bindCheck('contact-show-line', () => config.contacts, 'showLine');
    bindField('contact-line-id', () => config.contacts, 'lineId');
    bindField('contact-line-url', () => config.contacts, 'lineUrl');

    bindCheck('contact-show-fb', () => config.contacts, 'showFacebook');
    bindField('contact-fb-name', () => config.contacts, 'facebookName');
    bindField('contact-fb-url', () => config.contacts, 'facebookUrl');

    bindCheck('contact-show-ig', () => config.contacts, 'showInstagram');
    bindField('contact-ig-name', () => config.contacts, 'instagramName');
    bindField('contact-ig-url', () => config.contacts, 'instagramUrl');

    bindCheck('contact-show-x', () => config.contacts, 'showX');
    bindField('contact-x-name', () => config.contacts, 'xName');
    bindField('contact-x-url', () => config.contacts, 'xUrl');

    bindCheck('contact-show-tiktok', () => config.contacts, 'showTiktok');
    bindField('contact-tiktok-name', () => config.contacts, 'tiktokName');
    bindField('contact-tiktok-url', () => config.contacts, 'tiktokUrl');

    // Logo sticker select & upload
    $('logo-sticker-select').addEventListener('change', (e) => {
      if (!config) return;
      config.shop.logoImage = e.target.value;
      $('logo-preview').src = resolveAssetUrl(e.target.value);
      setDirty(true);
    });

    $('logo-file-input').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      $('logo-upload-status').textContent = 'กำลังอัปโหลด...';
      const result = await uploadMediaFile('logo', file);
      if (result.ok) {
        config.shop.logoImage = result.url;
        $('logo-preview').src = result.url;
        $('logo-upload-status').textContent = '✓ อัปโหลดแล้ว (อย่าลืมกดบันทึกนะคะ)';
        setDirty(true);
        showToast('อัปโหลดโลโก้ใหม่แล้ว 🍒');
      } else {
        $('logo-upload-status').textContent = `❌ ${result.error}`;
      }
      e.target.value = '';
    });

    // Banner upload
    $('banner-file-input').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      $('banner-upload-status').textContent = 'กำลังอัปโหลด...';
      const result = await uploadMediaFile('banner', file);
      if (result.ok) {
        config.shop.bannerFallback = result.url;
        config.shop.bannerWebp = '';
        $('banner-preview').src = result.url;
        $('banner-upload-status').textContent = '✓ อัปโหลดแล้ว (อย่าลืมกดบันทึกนะคะ)';
        setDirty(true);
        showToast('อัปโหลดแบนเนอร์ใหม่แล้ว 🍒 กดบันทึกเพื่อเผยแพร่');
      } else {
        $('banner-upload-status').textContent = `❌ ${result.error}`;
      }
      e.target.value = '';
    });

    // Receipt mascot select & upload
    $('receipt-mascot-select').addEventListener('change', (e) => {
      if (!config) return;
      config.receipt.mascotImage = e.target.value;
      $('receipt-mascot-preview').src = resolveAssetUrl(e.target.value);
      setDirty(true);
    });

    $('receipt-mascot-file').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      $('receipt-mascot-status').textContent = 'กำลังอัปโหลด...';
      const result = await uploadMediaFile('receipt-mascot', file);
      if (result.ok) {
        config.receipt.mascotImage = result.url;
        $('receipt-mascot-preview').src = result.url;
        $('receipt-mascot-status').textContent = '✓ อัปโหลดแล้ว (อย่าลืมกดบันทึกนะคะ)';
        setDirty(true);
        showToast('อัปโหลดมาสคอตใบเสร็จใหม่แล้ว 🍒');
      } else {
        $('receipt-mascot-status').textContent = `❌ ${result.error}`;
      }
      e.target.value = '';
    });
  }

  function bindThemeInputs() {
    // Button style radio
    document.querySelectorAll('input[name="buttonStyle"]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        if (!config) return;
        config.theme.buttonStyle = e.target.value;
        setDirty(true);
      });
    });

    // Color presets
    document.querySelectorAll('.preset-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!config) return;
        const preset = COLOR_PRESETS[btn.dataset.preset];
        if (!preset) return;
        Object.assign(config.theme, preset);
        syncColorInputsFromTheme();
        setDirty(true);
        showToast('เปลี่ยนโทนสีแล้ว 🎨 กดบันทึกเพื่อใช้งานบนหน้าเว็บ');
      });
    });

    // Individual color pickers
    const colorMap = [
      ['theme-primary', 'theme-primary-hex', 'primaryColor'],
      ['theme-deep', 'theme-deep-hex', 'deepColor'],
      ['theme-pastel', 'theme-pastel-hex', 'pastelColor'],
      ['theme-mid', 'theme-mid-hex', 'midColor'],
      ['theme-bg', 'theme-bg-hex', 'bgColor'],
      ['theme-text', 'theme-text-hex', 'textColor']
    ];
    colorMap.forEach(([inputId, hexId, key]) => {
      $(inputId).addEventListener('input', (e) => {
        if (!config) return;
        config.theme[key] = e.target.value;
        $(hexId).textContent = e.target.value.toUpperCase();
        setDirty(true);
      });
    });

    // Theme & Section visibility toggles
    const toggleBindings = [
      ['toggle-floating-decor', () => config.theme, 'showFloatingDecor'],
      ['toggle-stickers', () => config.theme, 'showStickers'],
      ['toggle-gingham-bg', () => config.theme, 'showGinghamBg'],
      ['sec-warnings', () => config.sections, 'warnings'],
      ['sec-memo', () => config.sections, 'memo'],
      ['sec-channels', () => config.sections, 'channels'],
      ['sec-steps', () => config.sections, 'steps'],
      ['sec-receipt', () => config.sections, 'receipt'],
      ['sec-conditions', () => config.sections, 'conditions'],
      ['sec-faq', () => config.sections, 'faq']
    ];
    toggleBindings.forEach(([id, getter, key]) => {
      $(id).addEventListener('change', (e) => {
        if (!config) return;
        getter()[key] = e.target.checked;
        setDirty(true);
      });
    });
  }

  function bindActionButtons() {
    $('add-channel-btn').addEventListener('click', () => {
      config.channels.push({
        id: 'channel-' + Date.now(),
        category: 'bank',
        categoryLabel: 'ธนาคาร',
        name: 'ธนาคารใหม่',
        subName: 'ชื่อธนาคารย่อย',
        badgeText: 'BANK',
        accountName: config.shop.accountName || 'Pimpisa N.',
        accountNumber: '000-0-00000-0',
        copyValue: '0000000000',
        copyButtonText: 'คัดลอกเลขบัญชี',
        enabled: true,
        disabledReason: 'ปิดรับโอนชั่วคราว'
      });
      setDirty(true);
      renderChannelsEditor();
    });

    $('add-warning-btn').addEventListener('click', () => {
      config.warnings.push({
        icon: '🎀',
        badge: 'แจ้งเตือน',
        title: 'หัวข้อคำเตือนใหม่',
        subtitle: 'รายละเอียดข้อความแจ้งเตือน'
      });
      setDirty(true);
      renderWarningsEditor();
    });

    $('add-step-btn').addEventListener('click', () => {
      config.steps.push({
        number: config.steps.length + 1,
        icon: '🍒',
        sticker: 'assets/stickers/cookie-tin-cat.webp',
        title: 'ขั้นตอนใหม่',
        desc: 'รายละเอียดขั้นตอนการชำระเงิน'
      });
      setDirty(true);
      renderStepsEditor();
    });

    $('add-condition-btn').addEventListener('click', () => {
      config.conditions.push({
        icon: '🌸',
        title: 'หัวข้อเงื่อนไขใหม่',
        text: 'รายละเอียดเงื่อนไขการชำระเงิน'
      });
      setDirty(true);
      renderConditionsEditor();
    });

    $('add-faq-btn').addEventListener('click', () => {
      config.faqs.push({
        question: 'คำถามที่พบบ่อยข้อใหม่?',
        answer: 'คำตอบสำหรับลูกค้าค่ะ'
      });
      setDirty(true);
      renderFaqsEditor();
    });

    // Backup JSON Export
    $('export-json-btn').addEventListener('click', () => {
      if (!config) return;
      const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sweetiecherry-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('ดาวน์โหลดไฟล์สำรองข้อมูลแล้ว 📦');
    });

    // Backup JSON Import
    $('import-json-input').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!parsed || !parsed.shop || !Array.isArray(parsed.channels)) {
          showToast('❌ ไฟล์สำรองไม่ถูกต้องค่ะ');
          return;
        }
        config = parsed;
        ensureConfigShape();
        populateAllForms();
        setDirty(true);
        showToast('นำเข้าข้อมูลเรียบร้อย 🍒 กดปุ่มบันทึกเพื่อเผยแพร่');
      } catch {
        showToast('❌ อ่านไฟล์ JSON ไม่สำเร็จค่ะ');
      }
      e.target.value = '';
    });

    // Save All
    $('save-all-btn').addEventListener('click', async () => {
      if (!config) return;
      const btn = $('save-all-btn');
      btn.disabled = true;
      btn.innerHTML = '<span>⏳ กำลังบันทึก...</span>';

      try {
        const res = await fetch('/api/admin/config', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(config)
        });
        const data = await res.json();
        if (res.status === 401) {
          showLoginView();
          showLoginError('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้งค่ะ');
          return;
        }
        if (!res.ok || !data.ok) {
          showToast('❌ ' + (data.error || 'บันทึกไม่สำเร็จ'));
          return;
        }
        config._updatedAt = data.updatedAt;
        setDirty(false);
        updateLastUpdatedLabel();
        showToast('บันทึกขึ้นเว็บจริงเรียบร้อยแล้ว 🍒✨');
      } catch {
        showToast('❌ ไม่สามารถบันทึกได้ กรุณาตรวจสอบอินเทอร์เน็ตค่ะ');
      } finally {
        btn.disabled = false;
        btn.innerHTML = '<span>💾 บันทึกการเปลี่ยนแปลงขึ้นเว็บ</span>';
      }
    });

    // Reset Default
    $('reset-config-btn').addEventListener('click', async () => {
      if (!confirm('ยืนยันการคืนค่าข้อมูลทั้งหมด (รวมรูป QR/แบนเนอร์/ธีมสี) กลับเป็นค่าเริ่มต้นใช่ไหมคะ?')) return;
      try {
        const res = await fetch('/api/admin/reset', { method: 'POST' });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          showToast('❌ ' + (data.error || 'คืนค่าไม่สำเร็จ'));
          return;
        }
        if (data.config) {
          config = data.config;
          ensureConfigShape();
          populateAllForms();
        } else {
          await loadConfigIntoForm();
        }
        setDirty(false);
        updateLastUpdatedLabel();
        showToast('คืนค่าเริ่มต้นเรียบร้อยแล้วค่ะ 🍒');
      } catch {
        showToast('❌ คืนค่าเริ่มต้นไม่สำเร็จ');
      }
    });
  }

  async function uploadMediaFile(type, file) {
    const fd = new FormData();
    fd.append('type', type);
    fd.append('file', file);
    try {
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        body: fd
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || 'อัปโหลดไม่สำเร็จ' };
      }
      return { ok: true, url: data.url };
    } catch {
      return { ok: false, error: 'เชื่อมต่อไม่สำเร็จ' };
    }
  }

  /* ==========================================================================
   * 5. Tabs, Dirty State & Helpers
   * ========================================================================== */
  function bindTabs() {
    const tabs = document.querySelectorAll('.admin-tab');
    const panels = document.querySelectorAll('.tab-panel');
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.tab;
        tabs.forEach((t) => t.classList.toggle('active', t === tab));
        panels.forEach((p) => p.classList.toggle('active', p.dataset.panel === target));
      });
    });
  }

  function setDirty(dirty) {
    isDirty = dirty;
    const badge = $('dirty-status-badge');
    if (!badge) return;
    if (dirty) {
      badge.textContent = '● มีการแก้ไขที่ยังไม่บันทึก';
      badge.classList.add('is-dirty');
    } else {
      badge.textContent = '✓ ข้อมูลเป็นปัจจุบันแล้ว';
      badge.classList.remove('is-dirty');
    }
  }

  window.addEventListener('beforeunload', (e) => {
    if (isDirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  function showToast(message) {
    const toast = $('admin-toast');
    const text = $('admin-toast-text');
    if (!toast || !text) return;
    text.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
  }

  function setVal(id, value) {
    const el = $(id);
    if (el) el.value = value ?? '';
  }

  function resolveAssetUrl(path) {
    if (!path) return '';
    if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('/')) {
      return path;
    }
    return '/' + path;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escapeAttr(str) {
    return escapeHtml(str).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
