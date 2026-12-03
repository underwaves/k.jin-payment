/**
 * ============================================================================
 * sweetiecherry 🍒 - Payment Hub Script
 * ============================================================================
 * ไฟล์นี้จะดึงข้อมูลทั้งหมดจาก payments.json มาแสดงบนหน้าเว็บโดยอัตโนมัติ
 * หากต้องการแก้เลขบัญชี ชื่อร้าน เปิด/ปิดช่องทาง หรือแก้ลิงก์ LINE/FB
 * สามารถแก้ได้ที่ไฟล์ payments.json เพียงไฟล์เดียวโดยไม่ต้องแตะโค้ดนี้ค่ะ
 * ============================================================================
 */

(function () {
  'use strict';

  let shopConfig = null;
  let toastTimer = null;

  const prefersReducedMotion = () =>
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /**
   * 1. โหลดข้อมูลล่าสุดจากหลังบ้าน (/api/config -> KV) หรือ fallback ไป payments.json
   */
  async function loadConfig() {
    const endpoints = ['/api/config', 'payments.json'];
    for (const url of endpoints) {
      try {
        const response = await fetch(url, { cache: 'no-store' });
        if (!response.ok) continue;
        const data = await response.json();
        if (data && data.shop) {
          shopConfig = data;
          renderAllFromConfig(data);
          return;
        }
      } catch (err) {
        console.info(`[sweetiecherry] ไม่สามารถโหลด ${url}:`, err.message);
      }
    }
  }

  /**
   * 2. นำข้อมูลจาก config มาเรนเดอร์ทุกส่วนของหน้าเว็บ (แก้ได้ทุกจุดจากหลังบ้าน /admin)
   */
  function renderAllFromConfig(cfg) {
    if (!cfg) return;

    // 2.0 ธีมสี สไตล์ปุ่ม และเปิด/ปิดของตกแต่ง
    if (cfg.theme) {
      const root = document.documentElement;
      const t = cfg.theme;
      if (t.primaryColor) root.style.setProperty('--cherry-primary', t.primaryColor);
      if (t.deepColor) root.style.setProperty('--cherry-deep', t.deepColor);
      if (t.pastelColor) root.style.setProperty('--pink-pastel', t.pastelColor);
      if (t.midColor) root.style.setProperty('--pink-mid', t.midColor);
      if (t.bgColor) root.style.setProperty('--bg-blush', t.bgColor);
      if (t.textColor) root.style.setProperty('--text-main', t.textColor);

      document.body.dataset.buttonStyle = t.buttonStyle || 'biscuit';
      document.body.classList.toggle('hide-floating-decor', t.showFloatingDecor === false);
      document.body.classList.toggle('hide-stickers', t.showStickers === false);
      document.body.classList.toggle('hide-gingham-bg', t.showGinghamBg === false);
    }

    // 2.0b เปิด/ปิดการแสดงผลแต่ละ Section
    if (cfg.sections) {
      const s = cfg.sections;
      toggleSection('section-warnings', s.warnings !== false);
      toggleSection('section-memo', s.memo !== false);
      toggleSection('section-channels', s.channels !== false);
      toggleSection('section-steps', s.steps !== false);
      toggleSection('section-receipt', s.receipt !== false);
      toggleSection('section-conditions', s.conditions !== false);
      toggleSection('section-faq', s.faq !== false);
    }

    // 2.1 ข้อมูลร้าน, Header, Hero, กล่องโน้ตสลิป & Footer
    if (cfg.shop) {
      const sh = cfg.shop;
      if (sh.pageTitle) document.title = sh.pageTitle;
      setText('header-shop-name', sh.name);
      setText('header-brand-tag', sh.brandTag);
      setText('hero-title', sh.heroTitle);
      setText('hero-floating-badge', sh.heroBadge);
      setText('hero-welcome', sh.welcomeMessage);
      setText('hero-account-prefix', sh.accountNamePrefix);
      setText('hero-account-name', sh.accountName);
      setText('hero-verified-badge', sh.verifiedBadge);
      setText('memo-heading', sh.memoHeading);
      setText('memo-required-badge', sh.memoRequiredBadge);
      setText('memo-prefix', sh.memoPrefix);
      setText('slip-memo-text', sh.slipMemo);
      setText('memo-copy-btn-text', sh.memoCopyBtnText);
      setText('footer-logo-text', sh.footerLogo);
      setText('footer-tagline', sh.footerTagline);
      if (sh.footerCopyright) setText('footer-copyright', sh.footerCopyright);

      const logoImg = document.getElementById('header-logo-img');
      if (logoImg && sh.logoImage) logoImg.src = sh.logoImage;

      const copyMemoBtn = document.getElementById('copy-memo-btn');
      if (copyMemoBtn && sh.slipMemo) {
        copyMemoBtn.dataset.copy = sh.slipMemo;
      }

      const webpEl = document.getElementById('hero-banner-webp');
      const imgEl = document.getElementById('hero-banner-img');
      if (webpEl) {
        if (sh.bannerWebp && sh.bannerWebp.endsWith('.webp')) {
          webpEl.srcset = sh.bannerWebp;
        } else {
          webpEl.remove();
        }
      }
      if (imgEl && sh.bannerFallback) {
        imgEl.src = sh.bannerFallback;
      }
    }

    // 2.1b หัวข้อและคำอธิบายของแต่ละส่วน
    if (cfg.texts) {
      setText('channels-heading', cfg.texts.channelsTitle);
      setText('channels-subtitle', cfg.texts.channelsSubtitle);
      setText('steps-heading', cfg.texts.stepsTitle);
      setText('steps-subtitle', cfg.texts.stepsSubtitle);
      setText('conditions-heading', cfg.texts.conditionsTitle);
      setText('conditions-subtitle', cfg.texts.conditionsSubtitle);
      setText('faq-heading', cfg.texts.faqTitle);
      setText('faq-subtitle', cfg.texts.faqSubtitle);
    }

    // 2.1c ตั้งค่าใบเสร็จเอกลักษณ์ร้าน
    if (cfg.receipt) {
      const r = cfg.receipt;
      setText('send-slip-heading', r.sectionTitle);
      setText('receipt-section-subtitle', r.sectionSubtitle);
      setText('receipt-preview-title', r.previewTitle);
      setText('receipt-preview-hint', r.previewHint);
      setText('receipt-brand-sub', r.brandSubtitle);
      setText('receipt-stamp-top', r.stampTop);
      setText('receipt-stamp-mid', r.stampMid);
      setText('receipt-stamp-bot', r.stampBot);
      setText('receipt-thankyou', r.thankYouText);

      const mascotImg = document.getElementById('receipt-mascot-img');
      if (mascotImg && r.mascotImage) mascotImg.src = r.mascotImage;

      const nameIn = document.getElementById('input-customer-name');
      const orderIn = document.getElementById('input-order-detail');
      const amtIn = document.getElementById('input-amount');
      if (nameIn && r.placeholderName) nameIn.placeholder = r.placeholderName;
      if (orderIn && r.placeholderOrder) orderIn.placeholder = r.placeholderOrder;
      if (amtIn && r.placeholderAmount) amtIn.placeholder = r.placeholderAmount;
    }

    // 2.2 คำเตือนก้อนเมฆ
    if (Array.isArray(cfg.warnings)) {
      const container = document.getElementById('warnings-container');
      if (container) {
        const pins = ['🎀', '🍒', '👻', '🎃'];
        container.innerHTML = cfg.warnings
          .map((w, idx) => `
            <div class="cloud-badge ${idx === 0 ? 'cloud-alert-primary' : 'cloud-alert-secondary'}">
              <div class="cloud-pin" aria-hidden="true">${pins[idx % pins.length]}</div>
              <div class="cloud-icon-wrap" aria-hidden="true">${escapeHtml(w.icon || '❗')}</div>
              <div class="cloud-content">
                <span class="cloud-mini-tag">${escapeHtml(w.badge || 'สำคัญ')}</span>
                <h2 class="cloud-title">${escapeHtml(w.title || '')}</h2>
                <p class="cloud-desc">${escapeHtml(w.subtitle || '')}</p>
              </div>
            </div>
          `)
          .join('');
      }
    }

    // 2.3 ช่องทางการชำระเงิน (รองรับสถานะ enabled: true / false)
    if (Array.isArray(cfg.channels)) {
      renderChannels(cfg.channels, cfg.shop?.slipMemo || 'ใช้บริการร้านคุณจิน');
      updateChannelSelectOptions(cfg.channels, cfg.slipTemplate?.defaultChannel);
    }

    // 2.4 ขั้นตอนการชำระเงิน
    if (Array.isArray(cfg.steps)) {
      const stepsGrid = document.getElementById('steps-grid');
      if (stepsGrid) {
        stepsGrid.innerHTML = cfg.steps
          .map((step, idx) => `
            <div class="step-card">
              <div class="step-num-badge">${escapeHtml(String(idx + 1))}</div>
              ${
                step.sticker
                  ? `<div class="step-sticker-wrap" aria-hidden="true"><img src="${escapeHtml(step.sticker)}" alt="" class="step-sticker-img" loading="lazy" /></div>`
                  : `<div class="step-emoji" aria-hidden="true">${escapeHtml(step.icon || '🍒')}</div>`
              }
              <h3 class="step-title">${escapeHtml(step.title || '')}</h3>
              <p class="step-desc">${escapeHtml(step.desc || '')}</p>
            </div>
          `)
          .join('');
      }
    }

    // 2.5 ช่องทางติดต่อ (Header, ส่วนส่งสลิป, Footer พร้อมเปิด/ปิดแต่ละช่องทาง)
    if (cfg.contacts) {
      const c = cfg.contacts;
      const showLine = c.showLine !== false && Boolean(c.lineUrl);
      const showFb = c.showFacebook !== false && Boolean(c.facebookUrl);
      const showIg = c.showInstagram !== false && Boolean(c.instagramUrl);
      const showX = c.showX !== false && Boolean(c.xUrl);
      const showTiktok = c.showTiktok === true && Boolean(c.tiktokUrl);

      toggleSection('header-line-btn', showLine);
      toggleSection('header-fb-btn', showFb);
      toggleSection('send-line-slip-btn', showLine);

      setHref('header-line-btn', c.lineUrl);
      setHref('header-fb-btn', c.facebookUrl);
      setHref('send-line-slip-btn', c.lineUrl);
      setText('line-id-label', c.lineId);

      toggleSection('footer-line-link', showLine);
      setHref('footer-line-link', c.lineUrl);
      setText('footer-line-id', c.lineId);

      toggleSection('footer-fb-link', showFb);
      setHref('footer-fb-link', c.facebookUrl);
      setText('footer-fb-name', c.facebookName);

      toggleSection('footer-ig-link', showIg);
      setHref('footer-ig-link', c.instagramUrl);
      setText('footer-ig-name', c.instagramName);

      toggleSection('footer-x-link', showX);
      setHref('footer-x-link', c.xUrl);
      setText('footer-x-name', c.xName);

      toggleSection('footer-tiktok-link', showTiktok);
      setHref('footer-tiktok-link', c.tiktokUrl);
      setText('footer-tiktok-name', c.tiktokName);
    }

    // 2.6 เงื่อนไขการชำระเงิน
    if (Array.isArray(cfg.conditions)) {
      const condList = document.getElementById('conditions-list');
      if (condList) {
        condList.innerHTML = cfg.conditions
          .map((item) => `
            <li class="condition-item">
              <span class="condition-icon" aria-hidden="true">${escapeHtml(item.icon || '📌')}</span>
              <div>
                <strong>${escapeHtml(item.title || '')}:</strong>
                <span>${escapeHtml(item.text || '')}</span>
              </div>
            </li>
          `)
          .join('');
      }
    }

    // 2.7 คำถามที่พบบ่อย (FAQ)
    if (Array.isArray(cfg.faqs)) {
      const faqList = document.getElementById('faq-list');
      if (faqList) {
        faqList.innerHTML = cfg.faqs
          .map((faq, idx) => `
            <details class="faq-item" ${idx === 0 ? 'open' : ''}>
              <summary class="faq-question">
                <span>${escapeHtml(faq.question || '')}</span>
                <span class="faq-toggle-icon" aria-hidden="true">🍒</span>
              </summary>
              <div class="faq-answer">${escapeHtml(faq.answer || '')}</div>
            </details>
          `)
          .join('');
      }
    }

    // อัปเดตใบเสร็จและตัวอย่างข้อความส่งสลิปให้ตรงกับ config ล่าสุด
    updateSlipMessagePreview();
  }

  /**
   * เรนเดอร์การ์ดช่องทางการชำระเงินทั้งหมด
   */
  function renderChannels(channels, slipMemo) {
    const grid = document.getElementById('payment-cards-grid');
    if (!grid) return;

    grid.innerHTML = channels
      .map((ch) => {
        const isEnabled = ch.enabled !== false;
        const statusHtml = isEnabled
          ? `<span class="channel-status status-online"><span class="status-dot"></span> พร้อมใช้งาน</span>`
          : `<span class="channel-status status-offline"><span class="status-dot"></span> ปิดชั่วคราว</span>`;

        const pillClass =
          ch.category === 'qr'
            ? 'pill-qr'
            : ch.category === 'bank'
            ? 'pill-kplus'
            : 'pill-wallet';

        const iconEmoji = ch.category === 'bank' ? '🏦' : ch.category === 'wallet' ? '👛' : '📷';
        const iconBadgeClass = ch.category === 'bank' ? 'badge-kbank' : 'badge-wallet';

        const disabledBanner = !isEnabled
          ? `<div class="disabled-notice">⚠️ ${escapeHtml(ch.disabledReason || 'ช่องทางนี้ปิดรับโอนชั่วคราว กรุณาเลือกช่องทางอื่นแทนนะคะ')}</div>`
          : '';

        if (ch.category === 'qr') {
          return `
            <article class="payment-card card-qr ${isEnabled ? '' : 'is-closed'}" data-category="qr" data-channel-id="${escapeHtml(ch.id)}">
              <div class="card-top-bar">
                <span class="channel-pill ${pillClass}">${escapeHtml(ch.badgeText || 'Scan')}</span>
                ${statusHtml}
              </div>

              <div class="card-header-info">
                <div>
                  <h3 class="channel-title">${escapeHtml(ch.name)}</h3>
                  <p class="channel-sub">${escapeHtml(ch.subName || '')}</p>
                </div>
              </div>

              ${disabledBanner}

              <div class="qr-showcase-box">
                <div class="qr-script-badge" aria-hidden="true">${escapeHtml(ch.badgeText || 'Scan')}</div>
                <div class="qr-frame">
                  <picture>
                    ${ch.qrImageWebp && ch.qrImageWebp.endsWith('.webp') ? `<source srcset="${escapeHtml(ch.qrImageWebp)}" type="image/webp" />` : ''}
                    <img
                      src="${escapeHtml(ch.qrImagePng || 'assets/qr-code.png')}"
                      alt="QR Code ${escapeHtml(ch.name)} ชื่อบัญชี ${escapeHtml(ch.accountName)}"
                      width="260"
                      height="260"
                      loading="lazy"
                      class="qr-image"
                    />
                  </picture>
                </div>
                <div class="qr-sticker-buddy" aria-hidden="true">
                  <img src="assets/stickers/earmuff-cat.webp" alt="" class="sticker-img qr-buddy-img" loading="lazy" />
                </div>
              </div>

              <div class="account-detail-box">
                <div class="detail-row">
                  <span class="detail-label">ชื่อบัญชี:</span>
                  <strong class="detail-value">${escapeHtml(ch.accountName)}</strong>
                </div>
                <div class="detail-row">
                  <span class="detail-label">โน้ตสลิป:</span>
                  <strong class="detail-value text-cherry">${escapeHtml(slipMemo)}</strong>
                </div>
              </div>

              <div class="card-actions">
                ${
                  isEnabled
                    ? `
                      <a
                        href="${escapeHtml(ch.qrImagePng || 'assets/qr-code.png')}"
                        download="${escapeHtml(ch.qrDownloadName || 'sweetiecherry-qr-payment.png')}"
                        class="btn-glossy btn-primary-action js-download-qr"
                      >
                        <span class="btn-icon" aria-hidden="true">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                        </span>
                        <span>ดาวน์โหลด QR</span>
                      </a>
                      <button
                        type="button"
                        class="btn-glossy btn-secondary-action js-copy-btn"
                        data-copy="${escapeHtml(ch.copyValue || ch.accountNumber)}"
                        data-label="${escapeHtml(ch.name + ' ' + ch.accountNumber)}"
                      >
                        <span class="btn-icon" aria-hidden="true">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="3"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                        </span>
                        <span>${escapeHtml(ch.copyButtonText || 'คัดลอกเลขบัญชี')}</span>
                      </button>
                    `
                    : `<button type="button" class="btn-glossy" disabled>ปิดรับโอนชั่วคราว</button>`
                }
              </div>
            </article>
          `;
        }

        // การ์ดประเภทธนาคาร (bank) หรือ วอลเล็ต (wallet)
        const numberLabel = ch.category === 'wallet' ? 'เบอร์วอลเล็ต' : 'เลขที่บัญชี';
        return `
          <article class="payment-card card-${escapeHtml(ch.category)} ${isEnabled ? '' : 'is-closed'}" data-category="${escapeHtml(ch.category)}" data-channel-id="${escapeHtml(ch.id)}">
            <div class="card-top-bar">
              <span class="channel-pill ${pillClass}">${escapeHtml(ch.badgeText || ch.categoryLabel)}</span>
              ${statusHtml}
            </div>

            <div class="card-header-info">
              <div class="channel-icon-badge ${iconBadgeClass}" aria-hidden="true">${iconEmoji}</div>
              <div>
                <h3 class="channel-title">${escapeHtml(ch.name)}</h3>
                <p class="channel-sub">${escapeHtml(ch.subName || '')}</p>
              </div>
            </div>

            ${disabledBanner}

            <div class="number-highlight-box">
              <span class="number-caption">${numberLabel}</span>
              <div class="account-number-display">${escapeHtml(ch.accountNumber)}</div>
            </div>

            <div class="account-detail-box">
              <div class="detail-row">
                <span class="detail-label">ชื่อบัญชี:</span>
                <strong class="detail-value">${escapeHtml(ch.accountName)}</strong>
              </div>
              <div class="detail-row">
                <span class="detail-label">โน้ตสลิป:</span>
                <strong class="detail-value text-cherry">${escapeHtml(slipMemo)}</strong>
              </div>
            </div>

            <div class="card-actions">
              ${
                isEnabled
                  ? `
                    <button
                      type="button"
                      class="btn-glossy btn-primary-action js-copy-btn"
                      data-copy="${escapeHtml(ch.copyValue || ch.accountNumber)}"
                      data-label="${escapeHtml(ch.name + ' ' + ch.accountNumber)}"
                    >
                      <span class="btn-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="3"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                      </span>
                      <span>${escapeHtml(ch.copyButtonText || 'คัดลอกเลขบัญชี')}</span>
                    </button>
                  `
                  : `<button type="button" class="btn-glossy" disabled>ปิดรับโอนชั่วคราว</button>`
              }
            </div>
          </article>
        `;
      })
      .join('');
  }

  /**
   * อัปเดตตัวเลือกช่องทางในฟอร์มส่งสลิปตาม payments.json
   */
  function updateChannelSelectOptions(channels, defaultChannel) {
    const select = document.getElementById('input-channel');
    if (!select) return;
    const enabledChannels = channels.filter((c) => c.enabled !== false);
    if (enabledChannels.length === 0) return;

    select.innerHTML = enabledChannels
      .map((c) => {
        const isSelected = defaultChannel && c.name === defaultChannel ? ' selected' : '';
        return `<option value="${escapeHtml(c.name)}"${isSelected}>${escapeHtml(c.name)}</option>`;
      })
      .join('');
  }

  /**
   * 3. ระบบคัดลอกลงคลิปบอร์ด (Clipboard API + Fallback สำหรับเบราว์เซอร์เก่า / WebView)
   */
  async function copyTextToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {
        // ใช้วิธี fallback ด้านล่างต่อ
      }
    }

    // Fallback สำหรับเบราว์เซอร์เก่า หรือ WebView ในแอป LINE/Facebook
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);

    const selection = document.getSelection();
    const selectedRange = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;

    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);

    let success = false;
    try {
      success = document.execCommand('copy');
    } catch (_) {
      success = false;
    }

    document.body.removeChild(textarea);
    if (selectedRange && selection) {
      selection.removeAllRanges();
      selection.addRange(selectedRange);
    }
    return success;
  }

  /**
   * แสดง Toast "คัดลอกแล้ว 🍒"
   */
  function showToast(title, detail) {
    const toast = document.getElementById('toast-notification');
    const titleEl = document.getElementById('toast-title');
    const detailEl = document.getElementById('toast-detail');
    if (!toast) return;

    if (titleEl) titleEl.textContent = title || 'คัดลอกแล้ว 🍒';
    if (detailEl) detailEl.textContent = detail || 'นำไปวางในแอปธนาคารได้เลยค่ะ';

    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
    }, 2600);
  }

  /**
   * เอฟเฟกต์ประกายวิ้งเบาๆ ตอนกดคัดลอก (เคารพ prefers-reduced-motion)
   */
  function spawnCopySparkles(sourceEl, clickEvent) {
    if (prefersReducedMotion()) return;

    const emojis = ['✨', '🍒', '🎀', '💖', '⭐'];
    let originX = window.innerWidth / 2;
    let originY = window.innerHeight / 2;

    if (clickEvent && clickEvent.clientX && clickEvent.clientY) {
      originX = clickEvent.clientX;
      originY = clickEvent.clientY;
    } else if (sourceEl) {
      const rect = sourceEl.getBoundingClientRect();
      originX = rect.left + rect.width / 2;
      originY = rect.top + rect.height / 2;
    }

    for (let i = 0; i < 7; i++) {
      const particle = document.createElement('span');
      particle.className = 'copy-sparkle';
      particle.textContent = emojis[i % emojis.length];
      particle.style.left = originX + 'px';
      particle.style.top = originY + 'px';

      const angle = (Math.PI * 2 * i) / 7 + (Math.random() - 0.5) * 0.4;
      const dist = 36 + Math.random() * 44;
      particle.style.setProperty('--tx', `${Math.cos(angle) * dist}px`);
      particle.style.setProperty('--ty', `${Math.sin(angle) * dist - 18}px`);

      document.body.appendChild(particle);
      setTimeout(() => particle.remove(), 780);
    }
  }

  /**
   * 4. จัดการแท็บแยกประเภทช่องทางการชำระเงิน (ทั้งหมด / QR / ธนาคาร / วอลเล็ต)
   */
  function initCategoryTabs() {
    const tabBtns = document.querySelectorAll('.tab-btn');
    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const filter = btn.dataset.filter || 'all';

        tabBtns.forEach((b) => {
          const isActive = b === btn;
          b.classList.toggle('active', isActive);
          b.setAttribute('aria-selected', String(isActive));
        });

        const cards = document.querySelectorAll('#payment-cards-grid .payment-card');
        cards.forEach((card) => {
          const cat = card.dataset.category;
          const shouldShow = filter === 'all' || cat === filter;
          card.classList.toggle('is-hidden', !shouldShow);
        });
      });
    });
  }

  /**
   * 5. ใบเสร็จเอกลักษณ์ร้าน sweetiecherry + ข้อความแจ้งโอนแบบเรียลไทม์ + บันทึกรูปใบเสร็จ PNG
   */
  const receiptSerialSuffix = (() => {
    const now = new Date();
    const yy = String(now.getFullYear()).slice(-2);
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const rand = String(Math.floor(100 + Math.random() * 900));
    return `${yy}${mm}${dd}-${rand}`;
  })();

  function formatThaiDateTime(date) {
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yyyy = date.getFullYear() + 543;
    const hh = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    return `${dd}/${mm}/${yyyy} • ${hh}:${min} น.`;
  }

  function formatBahtAmount(raw) {
    const cleaned = String(raw || '').replace(/,/g, '').trim();
    if (!cleaned) return '฿ 0.00';
    const num = Number(cleaned);
    if (Number.isFinite(num) && num >= 0) {
      return (
        '฿ ' +
        num.toLocaleString('th-TH', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        })
      );
    }
    return `฿ ${raw.trim()}`;
  }

  function getReceiptData() {
    const nameInput = document.getElementById('input-customer-name');
    const orderInput = document.getElementById('input-order-detail');
    const amountInput = document.getElementById('input-amount');
    const channelSelect = document.getElementById('input-channel');

    const shopName = shopConfig?.shop?.name || 'sweetiecherry';
    const accountName = shopConfig?.shop?.accountName || 'Pimpisa N.';
    const memoText = shopConfig?.shop?.slipMemo || 'ใช้บริการร้านคุณจิน';
    const r = shopConfig?.receipt || {};
    const prefix = (r.serialPrefix || 'SC').trim() || 'SC';

    const rawName = nameInput?.value.trim() || '';
    const rawOrder = orderInput?.value.trim() || '';
    const rawAmount = amountInput?.value.trim() || '';
    const channelVal = channelSelect?.value || 'K Plus (กสิกรไทย)';

    return {
      serial: `${prefix}-${receiptSerialSuffix}`,
      dateTime: formatThaiDateTime(new Date()),
      shopName,
      accountName,
      memoText,
      mascotImage: r.mascotImage || 'assets/stickers/cookie-tin-cat.webp',
      brandSubtitle: r.brandSubtitle || 'SWEET & SPOOKY PATISSERIE • K.JIN SHOP',
      stampTop: r.stampTop || '🍒 SWEETIE 🍒',
      stampMid: r.stampMid || 'CUTIE PAY',
      stampBot: r.stampBot || '★ VERIFIED ★',
      thankYouText: r.thankYouText || 'THANK YOU CUTIE ♡ ขอบคุณที่อุดหนุนร้านคุณจินนะคะ 👻🧁',
      rawName,
      rawOrder,
      rawAmount,
      customerDisplay: rawName || 'คุณลูกค้าคนน่ารัก',
      orderDisplay: rawOrder || 'รายการที่สั่ง / บริการ',
      amountDisplay: formatBahtAmount(rawAmount),
      channelVal
    };
  }

  function updateSlipMessagePreview() {
    const d = getReceiptData();

    // อัปเดตใบเสร็จบนหน้าจอแบบเรียลไทม์
    setText('receipt-shop-name', d.shopName);
    setText('receipt-no', `NO. #${d.serial}`);
    setText('receipt-datetime', d.dateTime);
    setText('receipt-channel', d.channelVal);
    setText('receipt-account-name', d.accountName);
    setText('receipt-memo-value', `★ ${d.memoText} ★`);
    setText('receipt-amount', d.amountDisplay);

    const custEl = document.getElementById('receipt-customer');
    if (custEl) {
      custEl.textContent = d.customerDisplay;
      custEl.classList.toggle('is-placeholder', !d.rawName);
    }

    const orderEl = document.getElementById('receipt-order');
    if (orderEl) {
      orderEl.textContent = d.orderDisplay;
      orderEl.classList.toggle('is-placeholder', !d.rawOrder);
    }

    // อัปเดตข้อความสำหรับปุ่มคัดลอก
    const textarea = document.getElementById('slip-message-textarea');
    if (textarea) {
      textarea.value = [
        `🧾 ใบเสร็จแจ้งชำระเงินร้าน ${d.shopName}`,
        `เลขที่: #${d.serial} (${d.dateTime})`,
        `• ชื่อลูกค้า: ${d.rawName || '[ระบุชื่อของคุณ]'}`,
        `• รายการ/ออเดอร์: ${d.rawOrder || '[ระบุรายการที่สั่ง]'}`,
        `• ยอดโอน: ${d.rawAmount ? d.amountDisplay : '[ระบุยอดเงิน] บาท'}`,
        `• ช่องทางที่โอน: ${d.channelVal}`,
        `• โน้ตสลิป: ${d.memoText}`,
        `(แนบรูปสลิปด้านล่างนี้ได้เลยค่ะ 👇)`
      ].join('\n');
    }
  }

  /**
   * วาดใบเสร็จเอกลักษณ์ร้าน sweetiecherry เป็นภาพ PNG ความละเอียดสูง (2x)
   */
  async function downloadSignatureReceiptPng(btn, clickEvent) {
    const d = getReceiptData();
    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }

      const scale = 2;
      const W = 440;
      const H = 680;
      const canvas = document.createElement('canvas');
      canvas.width = W * scale;
      canvas.height = H * scale;
      const ctx = canvas.getContext('2d');
      ctx.scale(scale, scale);

      // พื้นหลังชมพูอ่อนลายตารางจางๆ รอบใบเสร็จ
      ctx.fillStyle = '#FFEBF3';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255, 184, 208, 0.28)';
      for (let x = 0; x < W; x += 28) ctx.fillRect(x, 0, 14, H);
      for (let y = 0; y < H; y += 28) ctx.fillRect(0, y, W, 14);

      const px = 28;
      const py = 28;
      const pw = W - 56;
      const ph = H - 56;

      // เงานุ่มใต้กระดาษใบเสร็จ
      ctx.save();
      ctx.shadowColor = 'rgba(190, 42, 82, 0.18)';
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 10;

      // ตัวกระดาษใบเสร็จพร้อมขอบหยักฉีกด้านบน-ล่าง
      ctx.beginPath();
      const teeth = 24;
      const step = pw / teeth;
      ctx.moveTo(px, py + 7);
      for (let i = 0; i < teeth; i++) {
        const cx = px + i * step + step / 2;
        ctx.quadraticCurveTo(cx, py - 4, px + (i + 1) * step, py + 7);
      }
      ctx.lineTo(px + pw, py + ph - 7);
      for (let i = teeth - 1; i >= 0; i--) {
        const cx = px + i * step + step / 2;
        ctx.quadraticCurveTo(cx, py + ph + 4, px + i * step, py + ph - 7);
      }
      ctx.closePath();

      const paperGrad = ctx.createLinearGradient(0, py, 0, py + ph);
      paperGrad.addColorStop(0, '#FFFDFB');
      paperGrad.addColorStop(0.7, '#FFF9FC');
      paperGrad.addColorStop(1, '#FFF3F8');
      ctx.fillStyle = paperGrad;
      ctx.fill();
      ctx.restore();

      // Clip ให้อยู่ในรูปทรงกระดาษ
      ctx.save();
      ctx.beginPath();
      ctx.rect(px, py + 5, pw, ph - 10);
      ctx.clip();

      // แถบผ้าลายตาราง gingham ด้านบน
      const stripH = 22;
      ctx.fillStyle = '#FF679A';
      ctx.fillRect(px, py + 5, pw, stripH);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      for (let x = px; x < px + pw; x += 14) ctx.fillRect(x, py + 5, 7, stripH);
      for (let y = py + 5; y < py + 5 + stripH; y += 14) ctx.fillRect(px, y, pw, 7);

      ctx.restore();

      // วาดสติกเกอร์มาสคอตหัวใบเสร็จ (ปรับเปลี่ยนได้จากหลังบ้าน)
      try {
        const mascot = await loadImage(d.mascotImage);
        const mw = Math.min(96, mascot.width);
        const mh = Math.min(60, (mascot.height / mascot.width) * mw);
        const drawW = (mascot.width / mascot.height) * mh;
        ctx.drawImage(mascot, W / 2 - drawW / 2, py + 36, drawW, mh);
      } catch (_) {
        // ข้ามหากโหลดรูปไม่ทัน
      }

      // หัวโลโก้ร้าน
      ctx.textAlign = 'center';
      ctx.fillStyle = '#C8274F';
      ctx.font = '700 24px "Mali", "Prompt", sans-serif';
      ctx.fillText(`🍒 ${d.shopName} 🎀`, W / 2, py + 118);

      ctx.fillStyle = '#9E566C';
      ctx.font = '600 10px "Prompt", sans-serif';
      ctx.fillText(d.brandSubtitle, W / 2, py + 136);

      // เลขที่ใบเสร็จ + วันที่เวลา
      ctx.fillStyle = '#FFF0F6';
      drawRoundRect(ctx, W / 2 - 135, py + 148, 270, 24, 12);
      ctx.fill();
      ctx.strokeStyle = '#FFB8D0';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#C8274F';
      ctx.font = '600 11px "Prompt", sans-serif';
      ctx.fillText(`#${d.serial}  |  ${d.dateTime}`, W / 2, py + 164);

      // เส้นประคั่น + รอยบากตั๋วซ้ายขวา
      const divY = py + 194;
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#FFB8D0';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px + 14, divY);
      ctx.lineTo(px + pw - 14, divY);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#FFEBF3';
      ctx.beginPath();
      ctx.arc(px, divY, 10, 0, Math.PI * 2);
      ctx.arc(px + pw, divY, 10, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFBFD';
      ctx.fillRect(W / 2 - 34, divY - 8, 68, 16);
      ctx.fillStyle = '#D6336C';
      ctx.font = '600 12px "Prompt", sans-serif';
      ctx.fillText('♡ 🍒 ♡', W / 2, divY + 4);

      // แถวรายละเอียดลูกค้า / ออเดอร์ / ช่องทาง / ชื่อบัญชี
      const rows = [
        ['ลูกค้า / Customer', d.customerDisplay],
        ['รายการ / Order', d.orderDisplay],
        ['ช่องทาง / Paid via', d.channelVal],
        ['บัญชีร้าน / Pay to', d.accountName]
      ];

      let curY = divY + 34;
      const leftX = px + 22;
      const rightX = px + pw - 22;

      rows.forEach(([label, val]) => {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#9E566C';
        ctx.font = '500 12px "Prompt", sans-serif';
        ctx.fillText(label, leftX, curY);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#7A2E45';
        ctx.font = '600 13px "Prompt", sans-serif';
        const truncated = val.length > 26 ? val.slice(0, 25) + '…' : val;
        ctx.fillText(truncated, rightX, curY);

        ctx.save();
        ctx.setLineDash([2, 3]);
        ctx.strokeStyle = 'rgba(214, 51, 108, 0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(leftX, curY + 10);
        ctx.lineTo(rightX, curY + 10);
        ctx.stroke();
        ctx.restore();

        curY += 34;
      });

      // กล่องโน้ตสลิปสไตล์ตั๋ว gingham
      const ticketY = curY + 6;
      ctx.fillStyle = '#FFF0F6';
      drawRoundRect(ctx, leftX, ticketY, pw - 44, 56, 14);
      ctx.fill();
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#D6336C';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#9E566C';
      ctx.font = '600 10px "Prompt", sans-serif';
      ctx.fillText('SLIP MEMO • กำกับสลิป', W / 2, ticketY + 20);

      ctx.fillStyle = '#C8274F';
      ctx.font = '700 16px "Mali", "Prompt", sans-serif';
      ctx.fillText(`★ ${d.memoText} ★`, W / 2, ticketY + 44);

      // ยอดรวม + ตราปั๊มเชอร์รี่
      const totalY = ticketY + 92;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#9E566C';
      ctx.font = '700 11px "Prompt", sans-serif';
      ctx.fillText('TOTAL • ยอดชำระ', leftX, totalY);

      ctx.fillStyle = '#C8274F';
      ctx.font = '700 28px "Mali", "Prompt", sans-serif';
      ctx.fillText(d.amountDisplay, leftX, totalY + 34);

      // วาดตราปั๊มเชอร์รี่มุมขวาล่าง
      const sx = rightX - 42;
      const sy = totalY + 14;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate((-12 * Math.PI) / 180);
      ctx.fillStyle = 'rgba(255, 240, 246, 0.72)';
      ctx.beginPath();
      ctx.arc(0, 0, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(214, 51, 108, 0.8)';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 31, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#C8274F';
      ctx.font = '700 8px "Prompt", sans-serif';
      ctx.fillText(d.stampTop, 0, -10);
      ctx.font = '700 11px "Mali", sans-serif';
      ctx.fillText(d.stampMid, 0, 4);
      ctx.font = '700 7.5px "Prompt", sans-serif';
      ctx.fillText(d.stampBot, 0, 16);
      ctx.restore();

      // บาร์โค้ด & ข้อความขอบคุณ
      const bcY = py + ph - 68;
      const pattern = [2, 2, 3, 2, 1, 3, 3, 2, 1, 3, 2, 1, 4, 2, 2, 2, 3, 1, 2, 3, 2, 2, 1, 2, 3, 2];
      let bx = W / 2 - 110;
      for (let i = 0; i < pattern.length * 2; i++) {
        const bw = pattern[i % pattern.length];
        if (i % 2 === 0) {
          ctx.fillStyle = i % 6 === 0 ? '#C8274F' : '#7A2E45';
          ctx.fillRect(bx, bcY, bw, 24);
        }
        bx += bw + 1.5;
        if (bx > W / 2 + 110) break;
      }

      ctx.textAlign = 'center';
      ctx.fillStyle = '#9E566C';
      ctx.font = '500 11.5px "Prompt", sans-serif';
      ctx.fillText(d.thankYouText, W / 2, bcY + 42);

      // ดาวน์โหลดเป็น PNG
      const link = document.createElement('a');
      link.download = `sweetiecherry-receipt-${d.serial}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();

      spawnCopySparkles(btn, clickEvent);
      showToast('บันทึกรูปใบเสร็จแล้ว 🍒', 'ส่งใบเสร็จคู่กับสลิปโอนเงินทาง LINE ได้เลยค่ะ');
    } catch (err) {
      console.error('[sweetiecherry] Receipt PNG error:', err);
      showToast('บันทึกภาพไม่สำเร็จ', 'สามารถแคปหน้าจอใบเสร็จหรือกดคัดลอกข้อความแทนได้ค่ะ');
    }
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  function drawRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function initSlipBuilder() {
    ['input-customer-name', 'input-order-detail', 'input-amount', 'input-channel'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', updateSlipMessagePreview);
        el.addEventListener('change', updateSlipMessagePreview);
      }
    });

    // อัปเดตใบเสร็จทันทีตอนโหลดหน้าเว็บ
    updateSlipMessagePreview();

    const downloadReceiptBtn = document.getElementById('download-receipt-btn');
    if (downloadReceiptBtn) {
      downloadReceiptBtn.addEventListener('click', (e) => {
        downloadSignatureReceiptPng(downloadReceiptBtn, e);
      });
    }

    const copyTemplateBtn = document.getElementById('copy-slip-template-btn');
    if (copyTemplateBtn) {
      copyTemplateBtn.addEventListener('click', async (e) => {
        const textarea = document.getElementById('slip-message-textarea');
        if (!textarea) return;
        const ok = await copyTextToClipboard(textarea.value);
        if (ok) {
          spawnCopySparkles(copyTemplateBtn, e);
          showToast('คัดลอกแล้ว 🍒', 'คัดลอกข้อความแจ้งโอนเรียบร้อย กดส่งทาง LINE ได้เลย!');
        } else {
          showToast('คัดลอกไม่สำเร็จ', 'กรุณาลองกดอีกครั้งนะคะ');
        }
      });
    }
  }

  /**
   * 6. Event Delegation สำหรับปุ่มคัดลอกทั้งหมด (การ์ดช่องทาง + ปุ่มโน้ตสลิป) และปุ่มดาวน์โหลด QR
   */
  function initGlobalCopyAndDownload() {
    document.addEventListener('click', async (e) => {
      const copyBtn = e.target.closest('.js-copy-btn, #copy-memo-btn');
      if (copyBtn && !copyBtn.disabled) {
        const textToCopy = copyBtn.dataset.copy;
        const label = copyBtn.dataset.label || textToCopy;
        if (!textToCopy) return;

        const ok = await copyTextToClipboard(textToCopy);
        if (ok) {
          spawnCopySparkles(copyBtn, e);
          const toastHead = shopConfig?.shop?.toastCopiedTitle || 'คัดลอกแล้ว 🍒';
          showToast(toastHead, `คัดลอก ${label} เรียบร้อยค่ะ`);
        } else {
          showToast('คัดลอกไม่สำเร็จ', 'กรุณาคัดลอกเลขบัญชีด้วยตนเองค่ะ');
        }
        return;
      }

      const downloadBtn = e.target.closest('#download-qr-btn, .js-download-qr');
      if (downloadBtn) {
        showToast('กำลังดาวน์โหลด QR 🍒', 'บันทึกรูปลงเครื่องแล้วเปิดแอปธนาคารสแกนได้เลยค่ะ');
      }
    });
  }

  /**
   * Utility helpers
   */
  function toggleSection(id, visible) {
    const el = document.getElementById(id);
    if (el) {
      el.hidden = !visible;
    }
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el && value !== undefined && value !== null) {
      el.textContent = value;
    }
  }

  function setHref(id, url) {
    const el = document.getElementById(id);
    if (el && url) {
      el.setAttribute('href', url);
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * เริ่มต้นทำงานเมื่อโหลดหน้าเว็บเสร็จ
   */
  document.addEventListener('DOMContentLoaded', () => {
    const yearEl = document.getElementById('current-year');
    if (yearEl) {
      yearEl.textContent = String(new Date().getFullYear());
    }

    initCategoryTabs();
    initSlipBuilder();
    initGlobalCopyAndDownload();
    loadConfig();
  });
})();
