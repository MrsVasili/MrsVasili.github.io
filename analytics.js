(function () {
  'use strict';

  if (window.siteAnalytics) return;

  const counterId = 114859655;
  const disableCounter = 'disableYaCounter' + counterId;
  const consentKey = 'mrsvasili.analyticsConsent';
  const consentVersion = 1;
  const consentDuration = 180 * 24 * 60 * 60 * 1000;
  const utmKeys = new Set(['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']);
  const placements = new Set(['homepage', 'game_card', 'game_page', 'header', 'footer', 'other']);
  const sitePages = new Set(['/', '/index.html', '/privacy-policy.html', '/terms.html', '/delete-data.html']);
  const goalIdentifier = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;
  const metrikaCookies = new Set([
    '_ym_metrika_enabled', '_ym_uid', '_ym_d', '_ym_isad', '_ym_fa', '_ym_ucs',
    '_ym_visorc', '_ym_visorc_' + counterId, '_ym_hostIndex', '_ym_debug', '_ym_sup_debug', 'gdpr'
  ]);
  const metrikaStorage = new Set([
    '_ym_uid', '_ym_retryReqs', '_ym_hide_phones', '_ym_debugger_state', '_ym_turbo_uid', 'zz'
  ]);

  let choice = readConsent();
  let localChoiceOnly = false;
  let analyticsReady = false;
  let tag;
  let expiryTimer;
  let consentPanel;
  let settingsLink;
  let focusOnClose;

  window[disableCounter] = true;

  function readConsent() {
    try {
      const saved = JSON.parse(localStorage.getItem(consentKey));
      if (saved && saved.version === consentVersion
          && (saved.decision === 'accepted' || saved.decision === 'declined')
          && Number.isFinite(saved.expiresAt) && saved.expiresAt > Date.now()) return saved;
    } catch (error) {
      // Storage can be unavailable in private or restricted browser contexts.
    }
    return null;
  }

  function hasAnalyticsConsent() {
    return choice?.decision === 'accepted' && choice.expiresAt > Date.now();
  }

  function publicCampaignValue(value) {
    // Campaign labels are public text. Reject URL/email characters and phone-like sequences.
    return /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._-]{0,119}$/u.test(value)
      && !/(?:\d[ ._-]*){7}/.test(value);
  }

  function isPublicParameter(key, value) {
    if (utmKeys.has(key)) return publicCampaignValue(value);
    if (key === 'lang') return /^[a-z]{2,3}(?:[-_][a-z0-9]{2,8}){0,3}$/i.test(value);
    if (key === 'from') return /^(?:[a-z][a-z0-9_]*\.){2,}[a-z][a-z0-9_]*$/.test(value);
    if (key === 'store') return goalIdentifier.test(value) && value.length < 40;
    if (key === '_ym_debug') return /^[012]$/.test(value);
    return key === 'v' && /^\d{1,5}$/.test(value);
  }

  function publicPageAddress(url) {
    if (!sitePages.has(url.pathname) || url.username || url.password) return null;
    const publicUrl = new URL(url.pathname, url.origin);
    const parts = [url.searchParams, new URLSearchParams(url.hash.slice(1))];
    for (const params of parts) {
      for (const [key, value] of params) {
        if (!isPublicParameter(key, value)) return null;
        if (utmKeys.has(key) && !publicUrl.searchParams.has(key)) publicUrl.searchParams.set(key, value);
      }
    }
    return publicUrl.href;
  }

  function publicReferrer() {
    if (!document.referrer) return '';
    const url = new URL(document.referrer);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.origin === location.origin) return publicPageAddress(url) ? url.origin + url.pathname : null;
    // Normally the browser exposes only the origin of a cross-site referrer.
    return !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash
      ? url.origin : null;
  }

  function initializeAnalytics() {
    if (tag || !hasAnalyticsConsent() || !publicPageAddress(new URL(location.href))
        || publicReferrer() === null) return;

    window[disableCounter] = false;
    if (!window.ym) {
      window.ym = function () {
        (window.ym.a ||= []).push(arguments);
      };
      window.ym.l = Date.now();
    }

    tag = document.createElement('script');
    tag.async = true;
    tag.referrerPolicy = 'no-referrer';
    tag.onload = function () {
      const url = publicPageAddress(new URL(location.href));
      const referrer = publicReferrer();
      if (!hasAnalyticsConsent() || !url || referrer === null) return;
      try {
        window.ym(counterId, 'init', {
          ssr: true,
          defer: true,
          accurateTrackBounce: true,
          clickmap: false,
          webvisor: false,
          ecommerce: false,
          trackLinks: false,
          trackHash: false,
          disableYtm: true,
          url: url,
          referrer: referrer
        });
        window.ym(counterId, 'hit', url, { referer: referrer });
        analyticsReady = true;
      } catch (error) {
        window[disableCounter] = true;
      }
    };
    tag.src = 'https://mc.yandex.ru/metrika/tag.js?id=' + counterId;
    document.head.appendChild(tag);
  }

  function send(method, target, params) {
    if (!analyticsReady || !hasAnalyticsConsent() || !publicPageAddress(new URL(location.href))) return;
    try {
      window.ym(counterId, method, target, params);
    } catch (error) {
      // A blocked or failed counter must never interrupt a link or other site interaction.
    }
  }

  function gameParameters(gameId, names) {
    const language = document.documentElement.lang === 'en' ? 'en' : 'ru';
    return { game_id: gameId, game_name: names?.[language] || names?.en || gameId, language: language };
  }

  function trackGameEvent(event, gameId, names) {
    if (!goalIdentifier.test(gameId || '')) return;
    const params = gameParameters(gameId, names);
    send('reachGoal', event, params);
    send('reachGoal', event + '_' + gameId, params);
  }

  function trackGameView(gameId, names) {
    trackGameEvent('game_view', gameId, names);
  }

  function trackGameDetailsClick(gameId, names) {
    trackGameEvent('game_details_click', gameId, names);
  }

  function trackTrailerClick(gameId, names) {
    trackGameEvent('trailer_click', gameId, names);
  }

  function trackStoreClick(gameId, storeId, names, placement) {
    if (!goalIdentifier.test(gameId || '') || !goalIdentifier.test(storeId || '')) return;
    const params = {
      ...gameParameters(gameId, names),
      store_id: storeId,
      placement: placements.has(placement) ? placement : 'other'
    };
    send('reachGoal', 'store_click', {
      ...params, store_click: { [gameId]: { [storeId]: params.placement } }
    });
    send('reachGoal', 'store_click_' + storeId, params);
    send('reachGoal', 'store_click_' + gameId + '_' + storeId, params);
  }

  function handleLink(event) {
    if (!analyticsReady || !hasAnalyticsConsent() || event.defaultPrevented) return;
    if (event.type === 'auxclick' ? event.button !== 1 : event.button !== 0) return;
    const link = event.target.closest?.('a[href]');
    if (!link) return;
    const { analyticsEvent, gameId, storeId, gameNameRu, gameNameEn, placement } = link.dataset;
    const names = { ru: gameNameRu, en: gameNameEn };

    if (analyticsEvent === 'store_click') trackStoreClick(gameId, storeId, names, placement);
    if (analyticsEvent === 'game_details_click') trackGameDetailsClick(gameId, names);
    if (analyticsEvent === 'trailer_click') trackTrailerClick(gameId, names);

    const destination = new URL(link.href, location.href);
    if (!['https:', 'http:'].includes(destination.protocol) || destination.origin === location.origin) return;
    // Use the public destination path. Store attribution is carried in the goal parameters.
    send('extLink', destination.origin + destination.pathname);
  }

  function clearAnalyticsData() {
    try {
      for (const name of document.cookie.split(';').map(cookie => cookie.split('=')[0].trim())) {
        if (!metrikaCookies.has(name)) continue;
        document.cookie = name + '=; Max-Age=0; Path=/';
        document.cookie = name + '=; Max-Age=0; Path=/; Domain=' + location.hostname;
      }
    } catch (error) {
      // Cookie access can be disabled independently of web storage.
    }
    for (const storageName of ['localStorage', 'sessionStorage']) {
      try {
        const storage = window[storageName];
        for (const key of Object.keys(storage)) {
          if (metrikaStorage.has(key) || key.startsWith('_ym' + counterId + '_')) storage.removeItem(key);
        }
      } catch (error) {
        // The browser may deny access to storage.
      }
    }
  }

  function stopAnalytics(reload) {
    window[disableCounter] = true;
    analyticsReady = false;
    clearAnalyticsData();
    if (!tag) return;
    tag.onload = null;
    tag.remove();
    if (window.ym?.a) window.ym.a.length = 0;
    if (reload) location.reload();
  }

  function applyConsent(reload) {
    clearTimeout(expiryTimer);
    if (choice && choice.expiresAt <= Date.now()) choice = null;
    if (hasAnalyticsConsent()) {
      initializeAnalytics();
    } else {
      stopAnalytics(reload);
    }
    if (choice) {
      expiryTimer = setTimeout(() => applyConsent(true), Math.min(choice.expiresAt - Date.now(), 2147483647));
    }
    if (!consentPanel) return;
    consentPanel.querySelectorAll('[data-consent-status]').forEach(status => {
      status.hidden = status.dataset.consentStatus !== (choice?.decision || 'undecided');
    });
    if (!choice) showConsentPanel();
  }

  function updateAnalyticsConsent(decision) {
    if (decision !== 'accepted' && decision !== 'declined') return;
    const hadPersistentAcceptance = !localChoiceOnly && hasAnalyticsConsent();
    choice = { decision: decision, version: consentVersion, expiresAt: Date.now() + consentDuration };
    try {
      localStorage.setItem(consentKey, JSON.stringify(choice));
      localChoiceOnly = false;
    } catch (error) {
      localChoiceOnly = true;
    }
    applyConsent(!localChoiceOnly || !hadPersistentAcceptance);
    closeConsentPanel();
  }

  function revokeAnalyticsConsent() {
    updateAnalyticsConsent('declined');
  }

  function showConsentPanel(trigger) {
    focusOnClose = trigger || null;
    consentPanel.hidden = false;
    settingsLink.setAttribute('aria-expanded', 'true');
    if (trigger) consentPanel.querySelector('h2').focus();
  }

  function closeConsentPanel() {
    if (!consentPanel) return;
    consentPanel.hidden = true;
    settingsLink.setAttribute('aria-expanded', 'false');
    if (focusOnClose || consentPanel.contains(document.activeElement)) {
      (focusOnClose || settingsLink).focus({ preventScroll: true });
    }
    focusOnClose = null;
  }

  function installConsentControls() {
    settingsLink = document.createElement('a');
    settingsLink.className = 'privacy-settings';
    settingsLink.href = '#privacy-settings';
    settingsLink.setAttribute('aria-controls', 'privacy-settings');
    settingsLink.setAttribute('aria-expanded', 'false');
    settingsLink.innerHTML = '<span class="l10n" lang="ru">Настройки конфиденциальности</span><span class="l10n" lang="en">Privacy settings</span>';
    document.querySelector('footer').appendChild(settingsLink);

    consentPanel = document.createElement('section');
    consentPanel.id = 'privacy-settings';
    consentPanel.className = 'analytics-consent';
    consentPanel.hidden = true;
    consentPanel.setAttribute('aria-labelledby', 'analytics-consent-title');
    consentPanel.innerHTML = `
      <h2 id="analytics-consent-title" tabindex="-1">
        <span class="l10n" lang="ru">Аналитические файлы cookie</span>
        <span class="l10n" lang="en">Analytics cookies</span>
      </h2>
      <p class="l10n" lang="ru">Мы используем Яндекс Метрику для анализа посещаемости сайта и улучшения наших игр. Вы можете разрешить или отклонить использование аналитических файлов cookie. Подробнее — в Политике конфиденциальности.</p>
      <p class="l10n" lang="en">We use Yandex Metrica to analyze website traffic and improve our games. You can accept or decline analytics cookies. Learn more in our Privacy Policy.</p>
      <div class="analytics-consent-status" role="status">
        <div data-consent-status="undecided"><span class="l10n" lang="ru">Аналитика выключена. Выбор ещё не сделан.</span><span class="l10n" lang="en">Analytics is off. No choice has been made yet.</span></div>
        <div data-consent-status="accepted" hidden><span class="l10n" lang="ru">Аналитика разрешена.</span><span class="l10n" lang="en">Analytics is allowed.</span></div>
        <div data-consent-status="declined" hidden><span class="l10n" lang="ru">Аналитика отклонена.</span><span class="l10n" lang="en">Analytics is declined.</span></div>
      </div>
      <div class="analytics-consent-actions">
        <button type="button" data-consent-choice="accepted"><span class="l10n" lang="ru">Принять</span><span class="l10n" lang="en">Accept</span></button>
        <button type="button" data-consent-choice="declined"><span class="l10n" lang="ru">Отклонить</span><span class="l10n" lang="en">Decline</span></button>
        <a href="privacy-policy.html"><span class="l10n" lang="ru">Подробнее</span><span class="l10n" lang="en">Learn more</span></a>
        <button type="button" class="analytics-consent-close"><span class="l10n" lang="ru">Закрыть</span><span class="l10n" lang="en">Close</span></button>
      </div>`;
    document.body.appendChild(consentPanel);

    settingsLink.addEventListener('click', event => {
      event.preventDefault();
      showConsentPanel(settingsLink);
    });
    consentPanel.querySelector('[data-consent-choice="accepted"]').addEventListener('click', () => updateAnalyticsConsent('accepted'));
    consentPanel.querySelector('[data-consent-choice="declined"]').addEventListener('click', revokeAnalyticsConsent);
    consentPanel.querySelector('.analytics-consent-close').addEventListener('click', closeConsentPanel);
    consentPanel.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeConsentPanel();
    });
  }

  window.siteAnalytics = {
    initializeAnalytics, hasAnalyticsConsent, trackGameView, trackStoreClick,
    trackGameDetailsClick, trackTrailerClick, updateAnalyticsConsent, revokeAnalyticsConsent
  };
  document.addEventListener('DOMContentLoaded', () => {
    installConsentControls();
    applyConsent(true);
    document.addEventListener('click', handleLink);
    document.addEventListener('auxclick', handleLink);
  });
  window.addEventListener('storage', event => {
    if (event.storageArea !== localStorage || (event.key !== consentKey && event.key !== null)) return;
    localChoiceOnly = false;
    choice = readConsent();
    applyConsent(true);
  });
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    if (!localChoiceOnly) choice = readConsent();
    applyConsent(true);
  });
  window.addEventListener('hashchange', () => {
    if (tag && !publicPageAddress(new URL(location.href))) stopAnalytics(true);
    else initializeAnalytics();
  });
})();
