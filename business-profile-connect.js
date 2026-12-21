
/* Zunovex Individual Business Profile */
(function () {
  'use strict';

  const BUCKET = 'business-images';

  const $ = id => document.getElementById(id);

  const statusBox = $('profile-status');
  const profileCard = $('business-profile');

  if (
    !window.supabase ||
    !window.ZUNOVEX_SUPABASE_URL ||
    !window.ZUNOVEX_SUPABASE_PUBLISHABLE_KEY
  ) {
    statusBox.textContent =
      'The business profile could not connect. Supabase configuration is missing.';
    return;
  }

  const client = window.supabase.createClient(
    window.ZUNOVEX_SUPABASE_URL,
    window.ZUNOVEX_SUPABASE_PUBLISHABLE_KEY
  );

  function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value || '';
  }

  function showDetail(wrapperId, valueId, value) {
    const wrapper = $(wrapperId);
    const element = $(valueId);

    if (!wrapper || !element || !value) return;

    element.textContent = value;
    wrapper.hidden = false;
  }

  function validHttpsUrl(value) {
    if (!value) return '';

    try {
      const url = new URL(value);

      if (url.protocol !== 'https:') return '';

      return url.href;
    } catch (_) {
      return '';
    }
  }

  async function getImageUrl(path) {
    if (!path) return '';

    const externalUrl = validHttpsUrl(path);

    if (externalUrl) return externalUrl;

    const { data, error } = await client.storage
      .from(BUCKET)
      .createSignedUrl(path, 3600);

    if (error) {
      console.error('Business image loading failed:', error);
      return '';
    }

    return data?.signedUrl || '';
  }

  function setImage(id, url, alt) {
    const image = $(id);

    if (!image || !url) return;

    image.src = url;
    image.alt = alt || 'Business image';
    image.hidden = false;

    image.onerror = function () {
      image.hidden = true;
    };
  }

  function setLink(id, url) {
    const link = $(id);

    if (!link || !url) return;

    link.href = url;
    link.hidden = false;
  }

  // Record an analytics event in Supabase.
  async function recordAnalyticsEvent(businessId, eventType) {
    try {
      const { error } = await client
        .from('business_analytics_events')
        .insert({
          business_id: businessId,
          event_type: eventType
        });

      if (error) {
        console.error('Business analytics recording failed:', error);
      }

      return !error;
    } catch (error) {
      console.error('Business analytics error:', error);
      return false;
    }
  }

  // Count only one profile view per business per browsing session.
  async function recordProfileView(businessId) {
    const storageKey = 'zunovex_profile_view_' + businessId;

    try {
      if (sessionStorage.getItem(storageKey)) {
        return;
      }

      const recorded = await recordAnalyticsEvent(
        businessId,
        'profile_view'
      );

      if (recorded) {
        sessionStorage.setItem(storageKey, '1');
      }
    } catch (error) {
      console.error('Profile view tracking error:', error);
    }
  }

  // Track clicks on the business contact links.
  function setupClickTracking(businessId) {
    const trackingLinks = [
      ['website-link', 'website_click'],
      ['phone-link', 'phone_click'],
      ['email-link', 'email_click']
    ];

    trackingLinks.forEach(([elementId, eventType]) => {
      const link = $(elementId);

      if (!link) return;

      link.addEventListener('click', function () {
        recordAnalyticsEvent(businessId, eventType);
      });
    });
  }

  async function loadBusinessProfile() {
    const params = new URLSearchParams(window.location.search);
    const businessId = params.get('id');

    if (!businessId) {
      statusBox.textContent =
        'No business was selected. Please return to the Business Directory and select a business.';
      return;
    }

    statusBox.textContent = 'Loading business profile…';

    try {
      const { data: business, error } = await client
        .from('approved_businesses')
        .select('*')
        .eq('id', businessId)
        .maybeSingle();

      if (error) throw error;

      if (!business) {
        statusBox.textContent =
          'This business profile could not be found. It may no longer be available in the approved directory.';
        return;
      }

      setText('business-name', business.business_name);
      setText('business-category', business.category);

      const location = [
        business.country,
        business.region,
        business.service_area
      ].filter(Boolean).join(' · ');

      setText('business-location', location);
      setText('business-description', business.description);

      showDetail(
        'hours-wrap',
        'business-hours',
        business.hours
      );

      showDetail(
        'service-area-wrap',
        'business-service-area',
        business.service_area
      );

      showDetail(
        'phone-wrap',
        'business-phone',
        business.phone
      );

      showDetail(
        'email-wrap',
        'business-email',
        business.business_email
      );

      const [logoUrl, photoUrl] = await Promise.all([
        getImageUrl(business.logo_path),
        getImageUrl(business.photo_path)
      ]);

      setImage(
        'business-logo',
        logoUrl,
        (business.business_name || 'Business') + ' logo'
      );

      setImage(
        'business-photo',
        photoUrl,
        (business.business_name || 'Business') + ' photo'
      );

      const website = validHttpsUrl(business.website);
      const email = business.business_email || '';
      const phone = business.phone || '';

      setLink('website-link', website);

      if (email) {
        setLink(
          'email-link',
          'mailto:' + email
        );
      }

      if (phone) {
        setLink(
          'phone-link',
          'tel:' + phone.replace(/[^\d+]/g, '')
        );
      }

      const actions = $('profile-actions');

      if (actions) {
        const hasAction = Boolean(website || email || phone);
        actions.hidden = !hasAction;
      }

      // Start analytics tracking after the approved profile loads.
      setupClickTracking(business.id);
      recordProfileView(business.id);

      statusBox.hidden = true;
      profileCard.hidden = false;

    } catch (error) {
      console.error('Zunovex business profile error:', error);

      statusBox.textContent =
        'We could not load this business profile. Please refresh the page and try again.';
    }
  }

  const year = $('year');

  if (year) {
    year.textContent = new Date().getFullYear();
  }

  loadBusinessProfile();

})();

